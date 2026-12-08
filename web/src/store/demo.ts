import { scoreRequest } from '../lib/api';
import type { DataStore, RequestItem, Status, SubmitInput } from '../types';
import { BaseStore } from './base';
import { seedCustomers, seedKb, seedRequests } from './seed';

const KEY = 'verdict.demo.v1';

interface Persisted {
  added: RequestItem[];
  statuses: Record<string, { status: Status; events: RequestItem['events'] }>;
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { added: [], statuses: {} };
    const p = JSON.parse(raw) as Persisted;
    return { added: Array.isArray(p.added) ? p.added : [], statuses: p.statuses && typeof p.statuses === 'object' ? p.statuses : {} };
  } catch {
    return { added: [], statuses: {} };
  }
}

/**
 * Demo mode: the committed seed snapshot plus whatever this browser added or
 * changed (stored in localStorage). New requests are scored live by
 * /api/score; nothing is ever scored or estimated client-side.
 */
export class DemoStore extends BaseStore implements DataStore {
  readonly mode = 'demo' as const;
  private onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      this.hydrate();
      this.emit();
    }
  };

  constructor() {
    super();
    this.hydrate();
    this.status = 'ready';
    try {
      window.addEventListener('storage', this.onStorage);
    } catch {
      /* non-browser */
    }
  }

  dispose() {
    try {
      window.removeEventListener('storage', this.onStorage);
    } catch {
      /* ignore */
    }
  }

  private hydrate() {
    const p = load();
    this.customers = seedCustomers();
    this.kb = seedKb();
    const base = seedRequests();
    const merged = [...base, ...p.added.map((r) => (r.scoring === 'pending' ? { ...r, scoring: 'unavailable' as const, unavailableReason: 'Scoring was interrupted before it finished.' } : r))];
    this.requests = merged.map((r) => {
      const s = p.statuses[r.id];
      return s ? { ...r, status: s.status, events: s.events } : r;
    });
  }

  private persist() {
    const seedIds = new Set(seedRequests().map((r) => r.id));
    const seedNow = this.requests.filter((r) => seedIds.has(r.id));
    const baseline = new Map(seedRequests().map((r) => [r.id, r.status]));
    const statuses: Persisted['statuses'] = {};
    for (const r of seedNow) if (baseline.get(r.id) !== r.status) statuses[r.id] = { status: r.status, events: r.events };
    const data: Persisted = { added: this.requests.filter((r) => !seedIds.has(r.id)), statuses };
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* storage unavailable: state lives for this tab only */
    }
  }

  async submit(input: SubmitInput): Promise<RequestItem> {
    const err = this.validateInput(input);
    if (err) throw new Error(err);
    const now = new Date().toISOString();
    const seq = this.nextSeq();
    const item: RequestItem = {
      id: `new_${(Date.now() % 1e8).toString(36)}${Math.random().toString(36).slice(2, 4)}`,
      customerId: input.customerId,
      subject: input.subject.trim(),
      description: input.description.trim(),
      type: input.type,
      source: 'live',
      synthetic: false,
      submittedAt: now,
      status: 'submitted',
      events: [{ status: 'submitted', at: now, actor: 'Customer' }],
      scoring: 'pending',
      value: null,
      effort: null,
      risk_score: null,
      owner: null,
      reasoning: null,
      kb: null,
      reference: null,
      seq,
    };
    this.requests = [...this.requests, item];
    this.persist();
    this.emit();
    void this.runPipeline(
      item,
      () => scoreRequest({ subject: item.subject, text: item.description, type: item.type, customer_id: item.customerId }),
      () => this.persist(),
    ).then(() => this.persist());
    return item;
  }

  async setStatus(id: string, status: Status): Promise<void> {
    this.applyStatusLocal(id, status, 'Vendor');
    this.persist();
    this.emit();
  }

  reset() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    this.pipeline = null;
    this.rankChange = null;
    this.lastStatusChange = null;
    this.hydrate();
    this.emit();
  }
}
