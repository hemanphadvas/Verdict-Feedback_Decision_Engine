// POST /api/score: KB check, then score. Open to Demo visitors (no sign-in),
// so it is guarded by a kill switch, a per-IP hourly limit and a global daily
// cap, all enforced in Supabase before any model call is made.
import type { ScoreRequestBody, ScoreSuccess } from '../../shared/api-types.js';
import { EMBED_DIMENSIONS, EMBED_MODEL, GENERATE_MODEL, KB_SIMILARITY_THRESHOLD, MAX_DESCRIPTION_CHARS, MAX_SUBJECT_CHARS, type PromptCustomer } from '../../shared/engine.js';
import { CRITERIA, CUSTOMERS } from './engine-data.js';
import { runEngine, type EngineDeps } from './engine.js';
import { clientIp, fail, json, readJson, sha256Hex } from './http.js';
import type { QuotaStore } from './quota.js';

export interface ScoreDeps {
  enabled: () => boolean;
  dailyCap: () => number;
  perSubjectPerHour: number;
  quota: QuotaStore | null;
  engine: EngineDeps | null;
}

export interface ValidInput {
  subject: string;
  description: string;
  type: string | null;
  customer: PromptCustomer | null;
}

const TYPES = new Set(['support', 'bug', 'feature_request', 'billing', 'sales', 'security']);

export function validateBody(body: Record<string, unknown> | null): { ok: true; input: ValidInput; raw: ScoreRequestBody } | { ok: false; message: string } {
  if (!body) return { ok: false, message: 'Body must be a JSON object.' };
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!subject) return { ok: false, message: 'subject is required.' };
  if (!text) return { ok: false, message: 'text is required.' };
  if (subject.length > MAX_SUBJECT_CHARS) return { ok: false, message: `subject is limited to ${MAX_SUBJECT_CHARS} characters.` };
  if (text.length > MAX_DESCRIPTION_CHARS) return { ok: false, message: `text is limited to ${MAX_DESCRIPTION_CHARS} characters.` };
  const type = typeof body.type === 'string' && TYPES.has(body.type) ? body.type : null;
  let customer: PromptCustomer | null = null;
  if (typeof body.customer_id === 'string' && body.customer_id) {
    const c = CUSTOMERS.find((x) => x.id === body.customer_id);
    if (!c) return { ok: false, message: 'Unknown customer_id.' };
    customer = { name: c.name, tier: c.tier, annual_revenue_usd: c.annual_revenue_usd };
  } else if (body.tier !== undefined && body.tier !== null) {
    const t = body.tier;
    if (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t > 10) return { ok: false, message: 'tier must be an integer from 1 to 10.' };
    customer = { name: 'Customer', tier: t, annual_revenue_usd: null };
  }
  return { ok: true, input: { subject, description: text, type, customer }, raw: { subject, text, type, customer_id: (body.customer_id as string) ?? null, tier: (body.tier as number) ?? null } };
}

export async function criteriaHash(): Promise<string> {
  return (await sha256Hex(CRITERIA)).slice(0, 12); // == cache_store.criteria_hash
}

export async function inputHash(input: ValidInput): Promise<string> {
  return sha256Hex(
    JSON.stringify({
      s: input.subject,
      d: input.description,
      t: input.type,
      c: input.customer,
      criteria: await criteriaHash(),
      model: GENERATE_MODEL,
      embed: `${EMBED_MODEL}@${EMBED_DIMENSIONS}`,
      threshold: KB_SIMILARITY_THRESHOLD,
      kb: 'seed-v1',
    }),
  );
}

export async function handleScore(req: Request, deps: ScoreDeps): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 'Use POST.');
  if (!deps.enabled()) return fail('disabled', 'Live scoring is switched off by the operator.');

  const parsed = validateBody(await readJson(req));
  if (!parsed.ok) return fail('bad_request', parsed.message);

  // Without a durable quota store the limits cannot be enforced, so scoring stays off.
  if (!deps.quota) return fail('not_configured', 'Scoring limits are not configured on this deployment.');
  if (!deps.engine) return fail('not_configured', 'No model key is configured on this deployment.');

  const hash = await inputHash(parsed.input);
  const cHash = await criteriaHash();

  // An identical input scored before returns that real result (like cache.json in the Python engine).
  try {
    const hit = await deps.quota.cached(hash);
    if (hit && hit.result && typeof hit.result === 'object') {
      return json({ ...(hit.result as ScoreSuccess), cached: true });
    }
  } catch {
    /* cache is best-effort */
  }

  let consume;
  try {
    const subjectHash = await sha256Hex(`verdict-ip:${clientIp(req)}:${process.env.RATE_LIMIT_SALT ?? ''}`);
    consume = await deps.quota.consume({ subjectHash, kind: 'score', inputHash: hash, perSubjectPerHour: deps.perSubjectPerHour, dailyCap: deps.dailyCap() });
  } catch {
    return fail('not_configured', 'The scoring limit store is unreachable, so scoring is paused.');
  }
  if (!consume.allowed) {
    return consume.reason === 'daily_cap'
      ? fail('daily_cap', 'Today’s shared scoring budget for the demo is used up. It resets at 00:00 UTC.')
      : fail('rate_limited', `Limit reached: ${deps.perSubjectPerHour} scored requests per hour from one network.`);
  }

  const started = Date.now();
  try {
    const out = await runEngine(parsed.input, deps.engine);
    const body: ScoreSuccess = { ok: true, kb: out.kb, scoring: out.scoring, model: GENERATE_MODEL, embed_model: `${EMBED_MODEL} (${EMBED_DIMENSIONS} dims)`, timings: out.timings, cached: false };
    if (consume.logId !== null)
      await deps.quota
        .finish({ logId: consume.logId, outcome: out.scoring ? 'scored' : 'kb_covered', result: body, latencyMs: Date.now() - started, model: GENERATE_MODEL, criteriaHash: cHash })
        .catch(() => undefined);
    return json(body);
  } catch (e) {
    if (consume.logId !== null)
      await deps.quota.finish({ logId: consume.logId, outcome: 'error', result: { message: (e as Error).message }, latencyMs: Date.now() - started, model: GENERATE_MODEL, criteriaHash: cHash }).catch(() => undefined);
    return fail('upstream_error', 'The model did not return a usable score. Nothing was estimated.');
  }
}
