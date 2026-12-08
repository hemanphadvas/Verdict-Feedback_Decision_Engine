import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EngineDeps } from '../api/_lib/engine';
import type { ConsumeResult, QuotaStore } from '../api/_lib/quota';
import { handleScore, type ScoreDeps } from '../api/_lib/score-handler';
import { DB_URL, freshDatabase } from './db/harness';

/** In-memory QuotaStore with the same semantics as consume_scoring_quota(). */
class MemoryQuota implements QuotaStore {
  rows: { subject: string; at: number; counted: boolean; input: string; outcome: string; result?: unknown }[] = [];
  consumeCalls = 0;
  async consume(a: Parameters<QuotaStore['consume']>[0]): Promise<ConsumeResult> {
    this.consumeCalls++;
    const now = Date.now();
    const subjectUsed = this.rows.filter((r) => r.counted && r.subject === a.subjectHash && r.at > now - 3600_000).length;
    const dailyUsed = this.rows.filter((r) => r.counted).length;
    if (dailyUsed >= a.dailyCap) return { allowed: false, reason: 'daily_cap', logId: null, subjectUsed, dailyUsed };
    if (subjectUsed >= a.perSubjectPerHour) return { allowed: false, reason: 'rate_limited', logId: null, subjectUsed, dailyUsed };
    this.rows.push({ subject: a.subjectHash, at: now, counted: true, input: a.inputHash, outcome: 'pending' });
    return { allowed: true, reason: 'ok', logId: this.rows.length - 1, subjectUsed: subjectUsed + 1, dailyUsed: dailyUsed + 1 };
  }
  async finish(a: Parameters<QuotaStore['finish']>[0]) {
    Object.assign(this.rows[a.logId]!, { outcome: a.outcome, result: a.result });
  }
  async cached(inputHash: string) {
    const r = [...this.rows].reverse().find((x) => x.input === inputHash && (x.outcome === 'scored' || x.outcome === 'kb_covered'));
    return r ? { result: r.result, created_at: new Date().toISOString() } : null;
  }
}

let modelCalls = 0;
const engine: EngineDeps = {
  embed: async () => [0, 1],
  kbIndex: async () => [{ id: 'kb', title: 'KB', embedding: [1, 0] }],
  generate: async () => (modelCalls++, JSON.stringify({ value: 6, effort: 3, risk_score: 2, owner: 'backend', reasoning: 'ok' })),
};

function req(body: unknown, ip = '203.0.113.7') {
  return new Request('http://x/api/score', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });
}
const body = (n: number) => ({ subject: `Request ${n}`, text: `Details ${n}`, type: 'feature_request', customer_id: 'cust_05' });
function deps(over: Partial<ScoreDeps> = {}): ScoreDeps {
  return { enabled: () => true, dailyCap: () => 100, perSubjectPerHour: 5, quota: new MemoryQuota(), engine, ...over };
}

describe('/api/score limits (handler)', () => {
  it('kill switch: SCORING_ENABLED=false refuses before touching quota or the model', async () => {
    const quota = new MemoryQuota();
    modelCalls = 0;
    const res = await handleScore(req(body(1)), deps({ enabled: () => false, quota }));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe('disabled');
    expect(quota.consumeCalls).toBe(0);
    expect(modelCalls).toBe(0);
  });

  it('per-IP limit: the 6th request in an hour from one IP gets 429, another IP still works', async () => {
    const d = deps();
    for (let i = 1; i <= 5; i++) expect((await handleScore(req(body(i)), d)).status).toBe(200);
    const sixth = await handleScore(req(body(6)), d);
    expect(sixth.status).toBe(429);
    expect(((await sixth.json()) as { code: string }).code).toBe('rate_limited');
    expect((await handleScore(req(body(7), '198.51.100.9'), d)).status).toBe(200);
  });

  it('daily cap: refuses everyone once the global cap is used', async () => {
    const d = deps({ dailyCap: () => 3 });
    for (let i = 1; i <= 3; i++) expect((await handleScore(req(body(i), `10.0.0.${i}`), d)).status).toBe(200);
    const res = await handleScore(req(body(9), '10.0.0.99'), d);
    expect(res.status).toBe(429);
    expect(((await res.json()) as { code: string }).code).toBe('daily_cap');
  });

  it('identical input returns the earlier real result as cached, without spending quota', async () => {
    const d = deps();
    modelCalls = 0;
    const first = (await (await handleScore(req(body(1)), d)).json()) as { cached: boolean };
    const second = (await (await handleScore(req(body(1)), d)).json()) as { cached: boolean; scoring: unknown };
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(modelCalls).toBe(1);
    expect((d.quota as MemoryQuota).rows.filter((r) => r.counted).length).toBe(1);
  });

  it('fails closed when the quota store or model key is missing', async () => {
    const a = await handleScore(req(body(1)), deps({ quota: null }));
    expect(a.status).toBe(503);
    expect(((await a.json()) as { code: string }).code).toBe('not_configured');
    const b = await handleScore(req(body(1)), deps({ engine: null }));
    expect(((await b.json()) as { code: string }).code).toBe('not_configured');
  });

  it('validates the body: 500-character cap, unknown customer, bad tier, wrong method', async () => {
    const d = deps();
    expect((await handleScore(req({ ...body(1), text: 'x'.repeat(501) }), d)).status).toBe(400);
    expect((await handleScore(req({ ...body(1), customer_id: 'cust_99' }), d)).status).toBe(400);
    expect((await handleScore(req({ subject: 's', text: 't', tier: 11 }), d)).status).toBe(400);
    expect((await handleScore(new Request('http://x/api/score'), d)).status).toBe(405);
  });

  it('never returns an estimated score when the model output is unusable', async () => {
    const bad: EngineDeps = { ...engine, generate: async () => 'no json here' };
    const res = await handleScore(req(body(1)), deps({ engine: bad }));
    expect(res.status).toBe(502);
    const j = (await res.json()) as Record<string, unknown>;
    expect(j.ok).toBe(false);
    expect(j).not.toHaveProperty('scoring');
  });
});

describe.skipIf(!DB_URL)('consume_scoring_quota() in Postgres', () => {
  let db: Awaited<ReturnType<typeof freshDatabase>>;
  beforeAll(async () => {
    db = await freshDatabase();
  });
  afterAll(async () => {
    await db?.drop();
  });

  const consume = async (subject: string, per = 5, cap = 100) =>
    (await db.client.query(`select * from public.consume_scoring_quota($1, 'score', 'h', $2, $3)`, [subject, per, cap])).rows[0] as { allowed: boolean; reason: string };

  it('enforces 5 per subject per hour and logs refusals without counting them', async () => {
    for (let i = 0; i < 5; i++) expect((await consume('ip-a')).allowed).toBe(true);
    const r = await consume('ip-a');
    expect(r).toMatchObject({ allowed: false, reason: 'rate_limited' });
    expect((await consume('ip-b')).allowed).toBe(true);
    const { rows } = await db.client.query(`select count(*)::int as n from scoring_log where outcome = 'limited_ip' and not counted`);
    expect(rows[0].n).toBe(1);
  });

  it('ignores attempts older than an hour for the per-subject limit', async () => {
    await db.client.query(`update scoring_log set created_at = now() - interval '61 minutes' where subject_hash = 'ip-a'`);
    expect((await consume('ip-a')).allowed).toBe(true);
  });

  it('enforces the global daily cap across subjects (UTC day)', async () => {
    const { rows } = await db.client.query(`select count(*)::int as n from scoring_log where counted and created_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc')`);
    const used = rows[0].n as number;
    expect((await consume('ip-c', 5, used + 1)).allowed).toBe(true);
    expect(await consume('ip-d', 5, used + 1)).toMatchObject({ allowed: false, reason: 'daily_cap' });
  });

  it('is not callable by anon or authenticated users', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.client.query('begin');
      await db.client.query(`set local role ${role}`);
      await expect(db.client.query(`select * from public.consume_scoring_quota('x','score','h',5,100)`)).rejects.toThrow(/permission denied/);
      await db.client.query('rollback');
      await db.client.query('begin');
      await db.client.query(`set local role ${role}`);
      await expect(db.client.query(`select * from public.scoring_log`)).rejects.toThrow(/permission denied/);
      await db.client.query('rollback');
    }
  });
});
