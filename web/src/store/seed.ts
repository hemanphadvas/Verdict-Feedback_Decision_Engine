import seedJson from '../data/seed.json';
import type { Customer, KbArticle, RequestItem, Status } from '../types';
import type { Owner } from '../../shared/engine';

interface SeedRequest {
  id: string;
  subject: string;
  text: string;
  type: string | null;
  submitted_at: string | null;
  customer: { id: string } | null;
  kb_covered: boolean;
  kb_article: string | null;
  kb_article_title: string | null;
  kb_similarity: number | null;
  value: number | null;
  effort: number | null;
  risk_score: number | null;
  owner: string;
  reasoning: string;
  agent_rank: number | null;
  reference_rank: number | null;
  reference: { value: number | null; effort: number | null; risk_score: number | null; owner: string | null; note: string | null } | null;
}

export interface SeedFailure {
  id: string;
  subject: string;
  agent_rank: number;
  hand_rank: number;
  rank_delta: number;
  agent: { value: number; effort: number; risk_score: number; owner: string; reasoning: string };
  reference: { value: number | null; effort: number | null; owner: string | null; note: string | null };
}

const seed = seedJson as unknown as {
  generated_note: string;
  config: { kb_similarity_threshold: number; alert_risk_threshold: number; rank_disagreement_threshold: number };
  customers: { id: string; name: string; tier: number; annual_revenue_usd: number }[];
  kb_articles: { id: string; title: string; text: string }[];
  requests: SeedRequest[];
  failures: { compared_count: number; disagreements: SeedFailure[] };
};

export const SEED_NOTE = seed.generated_note;
export const SEED_CONFIG = seed.config;
export const SEED_FAILURES = seed.failures;

/** The Python engine's committed ranks, keyed by id (for the parity test and the Evaluation view). */
export const SEED_AGENT_RANKS: Record<string, number | null> = Object.fromEntries(
  seed.requests.map((r) => [r.id, r.agent_rank]),
);

export function seedCustomers(): Customer[] {
  return seed.customers.map((c) => ({ ...c, synthetic: true }));
}

export function seedKb(): KbArticle[] {
  return seed.kb_articles.map((a) => ({ id: a.id, title: a.title, body: a.text, source: 'seed', synthetic: true, chunks: 1 }));
}

function iso(date: string | null): string {
  return date ? `${date}T09:00:00.000Z` : new Date(0).toISOString();
}

/**
 * Seed requests in submission order (requests.json order == id order), which
 * is the order Python's stable sort sees. Seed statuses are not invented: a
 * KB-covered request is "answered", everything the engine ranked is "under
 * review" (the engine never makes the decision).
 */
export function seedRequests(): RequestItem[] {
  const ordered = seed.requests.slice().sort((a, b) => a.id.localeCompare(b.id));
  return ordered.map((r, i) => {
    const status: Status = r.kb_covered ? 'answered' : 'under_review';
    const at = iso(r.submitted_at);
    return {
      id: r.id,
      customerId: r.customer?.id ?? 'unknown',
      subject: r.subject,
      description: r.text,
      type: r.type,
      source: 'seed',
      synthetic: true,
      submittedAt: at,
      status,
      events: [
        { status: 'submitted', at, actor: 'Customer' },
        { status, at, actor: r.kb_covered ? 'Verdict KB check' : 'Verdict engine' },
      ],
      scoring: r.kb_covered ? 'kb_covered' : 'scored',
      value: r.value,
      effort: r.effort,
      risk_score: r.risk_score,
      owner: (r.kb_covered ? 'self-serve (KB)' : r.owner) as Owner | 'self-serve (KB)',
      reasoning: r.reasoning,
      kb: {
        article_id: r.kb_article,
        title: r.kb_article_title,
        similarity: r.kb_similarity,
        covered: r.kb_covered,
      },
      reference: r.reference
        ? { rank: r.reference_rank, ...r.reference }
        : null,
      seq: i,
      model: 'gemini-3.5-flash-lite (cached engine run)',
    };
  });
}
