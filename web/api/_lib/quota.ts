// Scoring limits persisted in Supabase (table scoring_log, functions in
// supabase/migrations/0001_scoring_log.sql), called with the service-role key
// over PostgREST so the limits hold across serverless invocations.
import { supabaseServiceKey, supabaseUrl } from './env.js';

export interface ConsumeResult {
  allowed: boolean;
  reason: 'ok' | 'rate_limited' | 'daily_cap';
  logId: number | null;
  subjectUsed: number;
  dailyUsed: number;
}

export interface QuotaStore {
  consume(args: { subjectHash: string; kind: 'score' | 'request'; inputHash: string; perSubjectPerHour: number; dailyCap: number }): Promise<ConsumeResult>;
  finish(args: { logId: number; outcome: 'scored' | 'kb_covered' | 'error'; result: unknown; latencyMs: number; model: string; criteriaHash: string }): Promise<void>;
  cached(inputHash: string): Promise<{ result: unknown; created_at: string } | null>;
}

export class SupabaseQuotaStore implements QuotaStore {
  constructor(
    private url: string,
    private key: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private headers() {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' };
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const res = await this.fetchImpl(`${this.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: this.headers(), body: JSON.stringify(args) });
    if (!res.ok) throw new Error(`Supabase rpc ${fn} failed (HTTP ${res.status})`);
    return (await res.json()) as T;
  }

  async consume(a: Parameters<QuotaStore['consume']>[0]): Promise<ConsumeResult> {
    const rows = await this.rpc<{ allowed: boolean; reason: string; log_id: number | null; subject_used: number; daily_used: number }[]>('consume_scoring_quota', {
      p_subject_hash: a.subjectHash,
      p_kind: a.kind,
      p_input_hash: a.inputHash,
      p_per_subject: a.perSubjectPerHour,
      p_daily_cap: a.dailyCap,
    });
    const r = rows[0];
    if (!r) throw new Error('consume_scoring_quota returned no row');
    return { allowed: r.allowed, reason: r.reason as ConsumeResult['reason'], logId: r.log_id, subjectUsed: r.subject_used, dailyUsed: r.daily_used };
  }

  async finish(a: Parameters<QuotaStore['finish']>[0]): Promise<void> {
    await this.rpc('finish_scoring', {
      p_log_id: a.logId,
      p_outcome: a.outcome,
      p_result: a.result,
      p_latency_ms: a.latencyMs,
      p_model: a.model,
      p_criteria_hash: a.criteriaHash,
    });
  }

  async cached(inputHash: string) {
    const rows = await this.rpc<{ result: unknown; created_at: string }[]>('cached_scoring_result', { p_input_hash: inputHash });
    return rows[0] ?? null;
  }
}

export function supabaseQuotaStore(): QuotaStore | null {
  const url = supabaseUrl();
  const key = supabaseServiceKey();
  return url && key ? new SupabaseQuotaStore(url, key) : null;
}
