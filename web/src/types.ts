import type { Owner } from '../shared/engine';

export type Status = 'submitted' | 'under_review' | 'planned' | 'shipped' | 'declined' | 'answered';
export type ScoringState = 'scored' | 'kb_covered' | 'pending' | 'unavailable';
export type Source = 'seed' | 'live';
export type RequestType = 'support' | 'bug' | 'feature_request' | 'billing' | 'sales' | 'security';

export const REQUEST_TYPES: { id: RequestType; label: string }[] = [
  { id: 'feature_request', label: 'Feature request' },
  { id: 'bug', label: 'Bug report' },
  { id: 'support', label: 'Support question' },
  { id: 'billing', label: 'Billing' },
  { id: 'sales', label: 'Plan or contract' },
  { id: 'security', label: 'Security or compliance' },
];

export const STATUS_LABEL: Record<Status, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  planned: 'Planned',
  shipped: 'Shipped',
  declined: 'Declined',
  answered: 'Answered by help article',
};

export interface Customer {
  id: string;
  name: string;
  tier: number;
  annual_revenue_usd: number | null;
  synthetic: boolean;
}

export interface KbMatch {
  article_id: string | null;
  title: string | null;
  similarity: number | null;
  covered: boolean;
}

export interface ReferenceLabel {
  rank: number | null;
  value: number | null;
  effort: number | null;
  risk_score: number | null;
  owner: string | null;
  note: string | null;
}

export interface RequestEvent {
  status: Status;
  at: string; // ISO
  actor: string;
}

export interface RequestItem {
  id: string;
  customerId: string;
  subject: string;
  description: string;
  type: string | null;
  source: Source;
  synthetic: boolean;
  submittedAt: string; // ISO
  status: Status;
  events: RequestEvent[];
  scoring: ScoringState;
  value: number | null;
  effort: number | null;
  risk_score: number | null;
  owner: Owner | 'self-serve (KB)' | null;
  reasoning: string | null;
  kb: KbMatch | null;
  reference: ReferenceLabel | null;
  seq: number;
  scoredAt?: string | null;
  model?: string | null;
  cached?: boolean;
  unavailableReason?: string | null;
}

export interface KbArticle {
  id: string;
  title: string;
  body: string;
  source: 'seed' | 'upload';
  synthetic: boolean;
  chunks?: number;
  createdAt?: string | null;
  /** kb_documents.id in Live mode (the visible id may be a seed slug) */
  docId?: string;
}

export type StageId = 'received' | 'kb' | 'scoring' | 'ranked';
export type StageState = 'waiting' | 'active' | 'done' | 'skipped' | 'failed';

export interface PipelineRun {
  requestId: string;
  subject: string;
  customerName: string;
  startedAt: number;
  stages: Record<StageId, StageState>;
  kb?: KbMatch & { threshold: number; ms?: number | null };
  scores?: { value: number; effort: number; risk_score: number; owner: string; ms?: number | null };
  rank?: number | null;
  rankedOf?: number;
  urgent?: boolean;
  error?: string | null;
  cached?: boolean;
  finished: boolean;
}

export interface RankChange {
  newId: string;
  before: Record<string, number>;
  after: Record<string, number>;
  at: number;
}

export interface Snapshot {
  status: 'loading' | 'ready' | 'error';
  error?: string | null;
  customers: Customer[];
  requests: RequestItem[];
  kb: KbArticle[];
  ranks: Record<string, number>;
  pipeline: PipelineRun | null;
  rankChange: RankChange | null;
  /** id of the request whose status changed most recently (for the customer-side flash) */
  lastStatusChange: { id: string; at: number } | null;
}

export interface SubmitInput {
  customerId: string;
  subject: string;
  description: string;
  type: RequestType;
}

export interface DataStore {
  readonly mode: 'demo' | 'live';
  getSnapshot(): Snapshot;
  subscribe(fn: () => void): () => void;
  submit(input: SubmitInput): Promise<RequestItem>;
  setStatus(id: string, status: Status): Promise<void>;
  setTier?(customerId: string, tier: number): Promise<void>;
  reset?(): void;
  uploadKb?(file: File): Promise<void>;
  deleteKb?(id: string): Promise<void>;
  dismissPipeline(): void;
  dispose?(): void;
}
