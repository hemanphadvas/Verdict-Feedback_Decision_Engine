import { KB_SIMILARITY_THRESHOLD, rankRequests, isUrgent } from '../../shared/engine';
import type { ScoreResponse } from '../../shared/api-types';
import { UNAVAILABLE } from '../lib/api';
import type { Customer, KbArticle, PipelineRun, RequestItem, Snapshot, Status, SubmitInput } from '../types';

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, prefersReducedMotion() ? 0 : ms));

export function computeRanks(requests: RequestItem[]): Record<string, number> {
  const m = rankRequests(
    requests.map((r) => ({
      id: r.id,
      seq: r.seq,
      rankable: r.scoring === 'scored',
      value: r.value,
      effort: r.effort,
      risk_score: r.risk_score,
    })),
  );
  return Object.fromEntries(m);
}

/** Shared state, subscription and the pipeline sequencing used by both stores. */
export abstract class BaseStore {
  protected customers: Customer[] = [];
  protected requests: RequestItem[] = [];
  protected kb: KbArticle[] = [];
  protected status: Snapshot['status'] = 'loading';
  protected error: string | null = null;
  protected pipeline: PipelineRun | null = null;
  protected rankChange: Snapshot['rankChange'] = null;
  protected lastStatusChange: Snapshot['lastStatusChange'] = null;
  private listeners = new Set<() => void>();
  private snapshot: Snapshot | null = null;

  getSnapshot = (): Snapshot => {
    if (!this.snapshot) {
      this.snapshot = {
        status: this.status,
        error: this.error,
        customers: this.customers,
        requests: this.requests,
        kb: this.kb,
        ranks: computeRanks(this.requests),
        pipeline: this.pipeline,
        rankChange: this.rankChange,
        lastStatusChange: this.lastStatusChange,
      };
    }
    return this.snapshot;
  };

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  protected emit() {
    this.snapshot = null;
    this.listeners.forEach((l) => l());
  }

  dismissPipeline() {
    this.pipeline = null;
    this.emit();
  }

  protected replaceRequest(id: string, patch: Partial<RequestItem>) {
    this.requests = this.requests.map((r) => (r.id === id ? { ...r, ...patch } : r));
  }

  protected nextSeq(): number {
    return this.requests.reduce((m, r) => Math.max(m, r.seq), -1) + 1;
  }

  protected customerName(id: string): string {
    return this.customers.find((c) => c.id === id)?.name ?? 'Unknown customer';
  }

  protected applyStatusLocal(id: string, status: Status, actor: string) {
    const r = this.requests.find((x) => x.id === id);
    if (!r || r.status === status) return;
    const at = new Date().toISOString();
    this.replaceRequest(id, { status, events: [...r.events, { status, at, actor }] });
    this.lastStatusChange = { id, at: Date.now() };
  }

  /**
   * Runs the visible pipeline (Received -> KB check -> Scoring -> Ranked) for a
   * request that is already in `this.requests` with scoring 'pending'. Every
   * value shown comes from `response`; the delays only pace the reveal.
   */
  protected async runPipeline(item: RequestItem, call: () => Promise<ScoreResponse>, onCommitted?: (r: RequestItem) => void) {
    const run: PipelineRun = {
      requestId: item.id,
      subject: item.subject,
      customerName: this.customerName(item.customerId),
      startedAt: Date.now(),
      stages: { received: 'done', kb: 'active', scoring: 'waiting', ranked: 'waiting' },
      finished: false,
    };
    this.pipeline = run;
    this.emit();

    const started = Date.now();
    const res = await call();
    const minKb = 650 - (Date.now() - started);
    if (minKb > 0) await sleep(minKb);
    if (this.pipeline?.requestId !== item.id) {
      // Another submission superseded this run; still commit the real result quietly.
    }

    const update = (patch: Partial<PipelineRun>) => {
      if (this.pipeline?.requestId === item.id) this.pipeline = { ...this.pipeline, ...patch, stages: { ...this.pipeline.stages, ...(patch.stages || {}) } };
      this.emit();
    };

    if (!res.ok) {
      this.replaceRequest(item.id, { scoring: 'unavailable', unavailableReason: res.message });
      update({ stages: { ...run.stages, kb: 'failed' }, error: `${UNAVAILABLE}. ${res.message}`, finished: true });
      return;
    }

    const kb = {
      article_id: res.kb.best_article_id,
      title: res.kb.best_article_title,
      similarity: res.kb.similarity,
      covered: res.kb.covered,
      threshold: res.kb.threshold ?? KB_SIMILARITY_THRESHOLD,
      ms: res.timings.kb_ms,
    };
    update({ kb, cached: res.cached, stages: { received: 'done', kb: 'done', scoring: res.kb.covered ? 'skipped' : 'active', ranked: res.kb.covered ? 'skipped' : 'waiting' } });

    const at = new Date().toISOString();
    if (res.kb.covered || !res.scoring) {
      await sleep(700);
      const cur = this.requests.find((r) => r.id === item.id)!;
      this.replaceRequest(item.id, {
        scoring: 'kb_covered',
        status: 'answered',
        owner: 'self-serve (KB)',
        kb,
        scoredAt: at,
        model: res.embed_model,
        cached: res.cached,
        reasoning: `Covered by knowledge-base article '${kb.article_id}' (cosine similarity ${kb.similarity?.toFixed(3)} >= threshold ${kb.threshold}). Scoring skipped.`,
        events: [...cur.events, { status: 'answered', at, actor: 'Verdict KB check' }],
      });
      this.lastStatusChange = { id: item.id, at: Date.now() };
      update({ finished: true });
      onCommitted?.(this.requests.find((r) => r.id === item.id)!);
      return;
    }

    await sleep(700);
    const s = res.scoring;
    update({ scores: { value: s.value, effort: s.effort, risk_score: s.risk_score, owner: s.owner, ms: res.timings.score_ms }, stages: { scoring: 'done', ranked: 'active' } as PipelineRun['stages'] });
    await sleep(650);

    const before = computeRanks(this.requests);
    const cur = this.requests.find((r) => r.id === item.id)!;
    this.replaceRequest(item.id, {
      scoring: 'scored',
      status: 'under_review',
      value: s.value,
      effort: s.effort,
      risk_score: s.risk_score,
      owner: s.owner,
      reasoning: s.reasoning,
      kb,
      scoredAt: at,
      model: res.model,
      cached: res.cached,
      events: [...cur.events, { status: 'under_review', at, actor: 'Verdict engine' }],
    });
    const after = computeRanks(this.requests);
    this.rankChange = { newId: item.id, before, after, at: Date.now() };
    this.lastStatusChange = { id: item.id, at: Date.now() };
    update({
      rank: after[item.id] ?? null,
      rankedOf: Object.keys(after).length,
      urgent: isUrgent(s),
      stages: { ranked: 'done' } as PipelineRun['stages'],
      finished: true,
    });
    onCommitted?.(this.requests.find((r) => r.id === item.id)!);
  }

  protected validateInput(input: SubmitInput): string | null {
    if (!input.subject.trim()) return 'Add a short subject.';
    if (!input.description.trim()) return 'Describe the request.';
    if (input.description.length > 500) return 'Keep the description to 500 characters.';
    if (input.subject.length > 120) return 'Keep the subject to 120 characters.';
    return null;
  }
}
