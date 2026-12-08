// POST /api/requests (Live): verify the Supabase JWT, insert the request,
// check the limits, score it (KB check over kb_chunks, then the model), and
// write the result. The request is always saved, even when scoring is
// unavailable; it is then stored unscored and never given an estimated score.
import type { ScoreFailure, ScoreSuccess } from '../../shared/api-types.js';
import { EMBED_DIMENSIONS, EMBED_MODEL, GENERATE_MODEL } from '../../shared/engine.js';
import { runEngine, type EngineDeps } from './engine.js';
import { fail, json, readJson, sha256Hex } from './http.js';
import type { QuotaStore } from './quota.js';
import { criteriaHash, validateBody } from './score-handler.js';
import { bearer, type SupabaseAdmin } from './supabase-rest.js';

export interface RequestsDeps {
  enabled: () => boolean;
  dailyCap: () => number;
  perUserPerHour: number;
  db: SupabaseAdmin | null;
  quota: QuotaStore | null;
  /** engine with the live KB index wired in; null when no model key is configured */
  engine: EngineDeps | null;
}

interface CustomerRow {
  id: string;
  name: string;
  tier: number;
  annual_revenue_usd: number | null;
}

export async function handleCreateRequest(req: Request, deps: RequestsDeps): Promise<Response> {
  if (req.method !== 'POST') return fail('method_not_allowed', 'Use POST.');
  if (!deps.db) return fail('not_configured', 'The Live workspace is not configured on this deployment.');
  const token = bearer(req);
  const user = token ? await deps.db.getUser(token).catch(() => null) : null;
  if (!user) return fail('unauthorized', 'Sign in again: the session is missing or expired.');

  const customers = await deps.db.select<CustomerRow>('customers', `select=id,name,tier,annual_revenue_usd&user_id=eq.${encodeURIComponent(user.id)}&limit=1`);
  const customer = customers[0];
  if (!customer) return fail('forbidden', 'Only invited customer accounts can submit requests.');

  const body = await readJson(req);
  if (body) delete body.customer_id, delete body.tier; // identity comes from the session, never the body
  const parsed = validateBody(body);
  if (!parsed.ok) return fail('bad_request', parsed.message);
  const input = { ...parsed.input, customer: { name: customer.name, tier: customer.tier, annual_revenue_usd: customer.annual_revenue_usd } };

  const [row] = await deps.db.insert<{ id: string }>('requests', {
    customer_id: customer.id,
    subject: input.subject,
    description: input.description,
    type: input.type,
    source: 'live',
    status: 'submitted',
    scoring_state: 'pending',
  });
  const requestId = row!.id;

  const unavailable = async (code: ScoreFailure['code'], message: string) => {
    await deps.db!.update('requests', `id=eq.${encodeURIComponent(requestId)}`, { scoring_state: 'unavailable', unavailable_reason: message }).catch(() => undefined);
    const r = fail(code, message);
    const j = (await r.json()) as ScoreFailure;
    return json({ ...j, request_id: requestId }, r.status);
  };

  if (!deps.enabled()) return unavailable('disabled', 'Live scoring is switched off by the operator.');
  if (!deps.quota || !deps.engine) return unavailable('not_configured', 'Scoring is not configured on this deployment.');

  const cHash = await criteriaHash();
  let consume;
  try {
    consume = await deps.quota.consume({
      subjectHash: await sha256Hex(`verdict-user:${user.id}`),
      kind: 'request',
      inputHash: await sha256Hex(`live:${requestId}`),
      perSubjectPerHour: deps.perUserPerHour,
      dailyCap: deps.dailyCap(),
    });
  } catch {
    return unavailable('not_configured', 'The scoring limit store is unreachable.');
  }
  if (!consume.allowed)
    return unavailable(consume.reason === 'daily_cap' ? 'daily_cap' : 'rate_limited', consume.reason === 'daily_cap' ? 'Today’s scoring budget is used up.' : `Limit reached: ${deps.perUserPerHour} scored requests per hour per account.`);

  const started = Date.now();
  try {
    const out = await runEngine(input, deps.engine);
    const now = new Date().toISOString();
    const patch = out.scoring
      ? {
          scoring_state: 'scored',
          status: 'under_review',
          ...out.scoring,
          kb_match: out.kb.best_article_id,
          kb_match_title: out.kb.best_article_title,
          kb_similarity: out.kb.similarity,
          kb_covered: false,
          model: GENERATE_MODEL,
          criteria_hash: cHash,
          scored_at: now,
        }
      : {
          scoring_state: 'kb_covered',
          status: 'answered',
          owner: 'self-serve (KB)',
          reasoning: `Covered by knowledge-base article '${out.kb.best_article_id}' (cosine similarity ${out.kb.similarity?.toFixed(3)} >= threshold ${out.kb.threshold}). Scoring skipped.`,
          kb_match: out.kb.best_article_id,
          kb_match_title: out.kb.best_article_title,
          kb_similarity: out.kb.similarity,
          kb_covered: true,
          model: `${EMBED_MODEL} (${EMBED_DIMENSIONS} dims)`,
          criteria_hash: cHash,
          scored_at: now,
        };
    await deps.db.update('requests', `id=eq.${encodeURIComponent(requestId)}`, patch);
    const resBody: ScoreSuccess & { request_id: string } = {
      ok: true,
      kb: out.kb,
      scoring: out.scoring,
      model: GENERATE_MODEL,
      embed_model: `${EMBED_MODEL} (${EMBED_DIMENSIONS} dims)`,
      timings: out.timings,
      cached: false,
      request_id: requestId,
    };
    if (consume.logId !== null)
      await deps.quota.finish({ logId: consume.logId, outcome: out.scoring ? 'scored' : 'kb_covered', result: resBody, latencyMs: Date.now() - started, model: GENERATE_MODEL, criteriaHash: cHash }).catch(() => undefined);
    return json(resBody);
  } catch (e) {
    if (consume.logId !== null)
      await deps.quota.finish({ logId: consume.logId, outcome: 'error', result: { message: (e as Error).message }, latencyMs: Date.now() - started, model: GENERATE_MODEL, criteriaHash: cHash }).catch(() => undefined);
    return unavailable('upstream_error', 'The model did not return a usable score. Nothing was estimated.');
  }
}
