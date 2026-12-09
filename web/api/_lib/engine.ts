// The scoring pipeline: KB check first, then score (main.process_requests),
// with the same prompt and criteria as the Python engine.
import type { KbCheckResult, ScoreResult } from '../../shared/api-types.js';
import {
  KB_SIMILARITY_THRESHOLD,
  SYSTEM_INSTRUCTION,
  buildScoringPrompt,
  cosineSimilarity,
  parseAndValidate,
  requestEmbeddingText,
  type PromptCustomer,
} from '../../shared/engine.js';
import { CRITERIA, KB_ARTICLES } from './engine-data.js';

export interface KbVector {
  id: string;
  title: string;
  embedding: number[];
}

export interface EngineDeps {
  embed: (text: string) => Promise<number[]>;
  generate: (prompt: string, system: string) => Promise<string>;
  kbIndex: () => Promise<KbVector[]>;
}

export interface EngineInput {
  subject: string;
  description: string;
  type: string | null;
  customer: PromptCustomer | null;
}

export interface EngineOutput {
  kb: KbCheckResult;
  scoring: ScoreResult | null;
  timings: { kb_ms: number | null; score_ms: number | null };
}

export class ScoringFailed extends Error {}

export function kbCheck(query: number[], index: KbVector[]): KbCheckResult {
  let best: KbVector | null = null;
  let bestScore = -1;
  for (const a of index) {
    const s = cosineSimilarity(query, a.embedding);
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  return {
    best_article_id: best?.id ?? null,
    best_article_title: best?.title ?? null,
    similarity: best ? Math.round(bestScore * 1000) / 1000 : null,
    threshold: KB_SIMILARITY_THRESHOLD,
    covered: best !== null && bestScore >= KB_SIMILARITY_THRESHOLD,
  };
}

export async function runEngine(input: EngineInput, deps: EngineDeps, criteria: string = CRITERIA): Promise<EngineOutput> {
  const t0 = Date.now();
  const [query, index] = await Promise.all([deps.embed(requestEmbeddingText(input.subject, input.description)), deps.kbIndex()]);
  const kb = kbCheck(query, index);
  const kb_ms = Date.now() - t0;
  if (kb.covered) return { kb, scoring: null, timings: { kb_ms, score_ms: null } };

  const prompt = buildScoringPrompt({ type: input.type, subject: input.subject, description: input.description }, input.customer, criteria);
  const t1 = Date.now();
  let lastErr: unknown = null;
  // Up to 3 attempts, like main.score_request; a reply that fails validation is retried too.
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await deps.generate(prompt, SYSTEM_INSTRUCTION);
    try {
      const scoring = parseAndValidate(raw);
      return { kb, scoring, timings: { kb_ms, score_ms: Date.now() - t1 } };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new ScoringFailed(`Model output failed validation after 3 attempts: ${(lastErr as Error)?.message ?? 'unknown'}`);
}

let seedIndexPromise: Promise<KbVector[]> | null = null;

/** Seed KB (the 6 articles in kb/), embedded once per warm function instance in one batch call. */
export function seedKbIndex(embedMany: (t: string[]) => Promise<number[][]>): Promise<KbVector[]> {
  if (!seedIndexPromise) {
    seedIndexPromise = embedMany(KB_ARTICLES.map((a) => a.text))
      .then((vecs) => KB_ARTICLES.map((a, i) => ({ id: a.id, title: a.title, embedding: vecs[i]! })))
      .catch((e) => {
        seedIndexPromise = null;
        throw e;
      });
  }
  return seedIndexPromise;
}
