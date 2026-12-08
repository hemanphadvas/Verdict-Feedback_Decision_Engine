import { describe, expect, it } from 'vitest';
import type { EngineDeps } from '../api/_lib/engine';
import type { QuotaStore } from '../api/_lib/quota';
import { handleCreateRequest, type RequestsDeps } from '../api/_lib/requests-handler';
import type { SupabaseAdmin } from '../api/_lib/supabase-rest';

/** Fake service-role client: one valid token, one invited customer. */
function fakeDb() {
  const rows: Record<string, Record<string, unknown>> = {};
  const db = {
    getUser: async (jwt: string) => (jwt === 'good-token' ? { id: 'u-1', email: 'alice@example.test' } : jwt === 'vendor-token' ? { id: 'u-2', email: 'v@example.test' } : null),
    select: async (_t: string, q: string) => (q.includes('user_id=eq.u-1') ? [{ id: 'cust_01', name: 'Contoso Ltd', tier: 1, annual_revenue_usd: 480000000 }] : []),
    insert: async (_t: string, row: Record<string, unknown>) => {
      const id = `lr_${Object.keys(rows).length + 1}`;
      rows[id] = { ...row, id };
      return [{ id }];
    },
    update: async (_t: string, filter: string, patch: Record<string, unknown>) => {
      const id = decodeURIComponent(filter.replace('id=eq.', ''));
      Object.assign(rows[id]!, patch);
      return [rows[id]];
    },
  };
  return { db: db as unknown as SupabaseAdmin, rows };
}

const quota: QuotaStore = {
  consume: async () => ({ allowed: true, reason: 'ok', logId: 1, subjectUsed: 1, dailyUsed: 1 }),
  finish: async () => undefined,
  cached: async () => null,
};
const engine: EngineDeps = {
  embed: async () => [0, 1],
  kbIndex: async () => [{ id: 'webhook_retries', title: 'Webhooks', embedding: [1, 0] }],
  generate: async () => JSON.stringify({ value: 9, effort: 3, risk_score: 2, owner: 'UI', reasoning: 'Tier 1, real workflow impact.' }),
};
const post = (body: unknown, token?: string) =>
  new Request('http://x/api/requests', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const body = { subject: 'Saved filters', text: 'Please let us save report filters.', type: 'feature_request' };

function deps(over: Partial<RequestsDeps> = {}) {
  const f = fakeDb();
  return { f, d: { enabled: () => true, dailyCap: () => 100, perUserPerHour: 20, db: f.db, quota, engine, ...over } as RequestsDeps };
}

describe('/api/requests (Live)', () => {
  it('rejects a missing or invalid JWT', async () => {
    const { d } = deps();
    expect((await handleCreateRequest(post(body), d)).status).toBe(401);
    expect((await handleCreateRequest(post(body, 'forged'), d)).status).toBe(401);
  });

  it('rejects signed-in accounts that are not invited customers', async () => {
    const { d } = deps();
    expect((await handleCreateRequest(post(body, 'vendor-token'), d)).status).toBe(403);
  });

  it('scores and stores the request for the session customer, ignoring any customer_id in the body', async () => {
    const { d, f } = deps();
    const res = await handleCreateRequest(post({ ...body, customer_id: 'cust_02', tier: 10 }, 'good-token'), d);
    expect(res.status).toBe(200);
    const j = (await res.json()) as { ok: boolean; request_id: string; scoring: { value: number } };
    expect(j.ok).toBe(true);
    const row = f.rows[j.request_id]!;
    expect(row.customer_id).toBe('cust_01');
    expect(row).toMatchObject({ scoring_state: 'scored', status: 'under_review', value: 9, owner: 'UI', source: 'live' });
  });

  it('still saves the request, unscored, when scoring is switched off', async () => {
    const { d, f } = deps({ enabled: () => false });
    const res = await handleCreateRequest(post(body, 'good-token'), d);
    expect(res.status).toBe(503);
    const j = (await res.json()) as { request_id: string; code: string };
    expect(j.code).toBe('disabled');
    expect(f.rows[j.request_id]).toMatchObject({ scoring_state: 'unavailable', status: 'submitted' });
    expect(f.rows[j.request_id]).not.toHaveProperty('value');
  });

  it('marks KB-covered requests answered without calling the model', async () => {
    let called = false;
    const { d, f } = deps({ engine: { ...engine, embed: async () => [1, 0.01], generate: async () => ((called = true), '') } });
    const j = (await (await handleCreateRequest(post(body, 'good-token'), d)).json()) as { request_id: string; kb: { covered: boolean } };
    expect(j.kb.covered).toBe(true);
    expect(called).toBe(false);
    expect(f.rows[j.request_id]).toMatchObject({ scoring_state: 'kb_covered', status: 'answered', kb_match: 'webhook_retries' });
  });
});
