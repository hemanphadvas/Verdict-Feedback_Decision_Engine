// Wire format of /api/score and /api/requests, shared by client and server.
import type { Owner } from './engine.js';

export interface KbCheckResult {
  best_article_id: string | null;
  best_article_title: string | null;
  similarity: number | null;
  threshold: number;
  covered: boolean;
}

export interface ScoreResult {
  value: number;
  effort: number;
  risk_score: number;
  owner: Owner;
  reasoning: string;
}

export interface ScoreSuccess {
  ok: true;
  kb: KbCheckResult;
  /** null when the KB check covered the request (scoring skipped, like the Python engine) */
  scoring: ScoreResult | null;
  model: string;
  embed_model: string;
  timings: { kb_ms: number | null; score_ms: number | null };
  /** true when an identical input (same text, customer, type, criteria, model) was scored before */
  cached: boolean;
}

export type ScoreErrorCode =
  | 'disabled'
  | 'rate_limited'
  | 'daily_cap'
  | 'not_configured'
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'upstream_error'
  | 'method_not_allowed';

export interface ScoreFailure {
  ok: false;
  code: ScoreErrorCode;
  message: string;
}

export type ScoreResponse = ScoreSuccess | ScoreFailure;

export interface ScoreRequestBody {
  subject: string;
  text: string;
  type?: string | null;
  /** Seed customer id (Demo). The server looks up name/tier/revenue itself. */
  customer_id?: string | null;
  /** Fallback tier when no known customer id is given. */
  tier?: number | null;
}
