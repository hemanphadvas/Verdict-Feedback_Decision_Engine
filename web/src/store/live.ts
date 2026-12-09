import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { ScoreResponse } from '../../shared/api-types';
import { createLiveRequest } from '../lib/api';
import type { DataStore, KbArticle, RequestItem, Status, SubmitInput } from '../types';
import { BaseStore } from './base';

interface RequestRow {
  id: string;
  seq: number;
  customer_id: string;
  subject: string;
  description: string;
  type: string | null;
  source: 'seed' | 'live';
  synthetic: boolean;
  status: Status;
  scoring_state: RequestItem['scoring'];
  value: number | null;
  effort: number | null;
  risk_score: number | null;
  owner: RequestItem['owner'];
  reasoning: string | null;
  kb_match: string | null;
  kb_match_title: string | null;
  kb_similarity: number | null;
  kb_covered: boolean;
  model: string | null;
  unavailable_reason: string | null;
  reference: RequestItem['reference'];
  submitted_at: string;
  scored_at: string | null;
}

interface EventRow {
  request_id: string;
  status: Status;
  actor: string;
  created_at: string;
}

interface KbRow {
  id: string;
  slug: string | null;
  title: string;
  source: 'seed' | 'upload';
  body: string;
  created_at: string;
  kb_chunks: { count: number }[];
}

/**
 * Live mode: the shared Supabase workspace. Reads go straight to Supabase
 * under Row Level Security; new requests go through /api/requests (scored
 * server-side); changes arrive over Supabase realtime with a 10-second polling
 * fallback whenever the realtime channel is not connected.
 */
export class LiveStore extends BaseStore implements DataStore {
  readonly mode = 'live' as const;
  private channel: RealtimeChannel | null = null;
  private realtimeOk = false;
  private poll: ReturnType<typeof setInterval> | null = null;
  private reloadTimer: ReturnType<typeof setTimeout> | null = null;
  private running = 0;

  constructor(
    private sb: SupabaseClient,
    readonly role: 'vendor' | 'customer',
  ) {
    super();
    void this.reload();
    this.channel = sb
      .channel('verdict-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, () => this.scheduleReload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'request_events' }, () => this.scheduleReload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, () => this.scheduleReload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kb_documents' }, () => this.scheduleReload())
      .subscribe((status) => {
        this.realtimeOk = status === 'SUBSCRIBED';
      });
    this.poll = setInterval(() => {
      if (!this.realtimeOk) void this.reload();
    }, 10_000);
  }

  dispose() {
    if (this.poll) clearInterval(this.poll);
    if (this.channel) void this.sb.removeChannel(this.channel);
  }

  private scheduleReload() {
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => void this.reload(), 250);
  }

  async reload(): Promise<void> {
    // Hold reloads while a pipeline animation runs; one reload follows when it ends.
    if (this.running > 0) return;
    try {
      const [c, r, e, k] = await Promise.all([
        this.sb.from('customers').select('id,name,tier,annual_revenue_usd,synthetic').order('tier').order('name'),
        this.sb.from('requests').select('*').order('seq'),
        this.sb.from('request_events').select('request_id,status,actor,created_at').order('created_at'),
        this.sb.from('kb_documents').select('id,slug,title,source,body,created_at,kb_chunks(count)').order('created_at'),
      ]);
      const err = c.error || r.error || e.error || k.error;
      if (err) throw new Error(err.message);
      const events = new Map<string, RequestItem['events']>();
      for (const ev of (e.data ?? []) as EventRow[]) {
        const list = events.get(ev.request_id) ?? [];
        list.push({ status: ev.status, at: ev.created_at, actor: ev.actor });
        events.set(ev.request_id, list);
      }
      this.customers = (c.data ?? []).map((x) => ({ ...x, synthetic: !!x.synthetic }));
      this.requests = ((r.data ?? []) as RequestRow[]).map((row) => ({
        id: row.id,
        customerId: row.customer_id,
        subject: row.subject,
        description: row.description,
        type: row.type,
        source: row.source,
        synthetic: row.synthetic,
        submittedAt: row.submitted_at,
        status: row.status,
        events: events.get(row.id) ?? [{ status: 'submitted', at: row.submitted_at, actor: 'Customer' }],
        scoring: row.scoring_state,
        value: row.value,
        effort: row.effort,
        risk_score: row.risk_score,
        owner: row.owner,
        reasoning: row.reasoning,
        kb: row.kb_similarity !== null ? { article_id: row.kb_match, title: row.kb_match_title, similarity: row.kb_similarity, covered: row.kb_covered } : null,
        reference: row.reference,
        seq: row.seq,
        scoredAt: row.scored_at,
        model: row.model,
        unavailableReason: row.unavailable_reason,
      }));
      this.kb = ((k.data ?? []) as KbRow[]).map(
        (d): KbArticle => ({ id: d.slug ?? d.id, docId: d.id, title: d.title, body: d.body, source: d.source, synthetic: d.source === 'seed', chunks: d.kb_chunks?.[0]?.count ?? 0, createdAt: d.created_at }),
      );
      this.status = 'ready';
      this.error = null;
    } catch (err) {
      if (this.status !== 'ready') {
        this.status = 'error';
        this.error = `Could not load the Live workspace: ${(err as Error).message}`;
      }
    }
    this.emit();
  }

  private async token(): Promise<string> {
    const { data } = await this.sb.auth.getSession();
    const t = data.session?.access_token;
    if (!t) throw new Error('Your session has expired. Sign in again.');
    return t;
  }

  async submit(input: SubmitInput): Promise<RequestItem> {
    const err = this.validateInput(input);
    if (err) throw new Error(err);
    const token = await this.token();
    const now = new Date().toISOString();
    const item: RequestItem = {
      id: `pending_${Date.now().toString(36)}`,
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
      seq: this.nextSeq(),
    };
    this.requests = [...this.requests, item];
    this.emit();
    this.running++;
    const call = async (): Promise<ScoreResponse> => {
      const res = await createLiveRequest({ subject: item.subject, text: item.description, type: item.type }, token);
      const realId = (res as { request_id?: string }).request_id;
      if (realId) {
        const old = item.id;
        this.requests = this.requests.map((r) => (r.id === old ? { ...r, id: realId } : r));
        if (this.pipeline?.requestId === old) this.pipeline = { ...this.pipeline, requestId: realId };
        item.id = realId;
      } else if (!res.ok) {
        // Not saved at all (e.g. signed out or not a customer account): drop the optimistic row.
        this.requests = this.requests.filter((r) => r.id !== item.id);
      }
      return res;
    };
    void this.runPipeline(item, call).finally(() => {
      this.running--;
      if (this.running === 0) void this.reload();
    });
    return item;
  }

  async setStatus(id: string, status: Status): Promise<void> {
    const prev = this.requests.find((r) => r.id === id)?.status;
    this.applyStatusLocal(id, status, 'Vendor');
    this.emit();
    const { error, data } = await this.sb.from('requests').update({ status }).eq('id', id).select('id');
    if (error || !data?.length) {
      if (prev) this.applyStatusLocal(id, prev, 'Vendor');
      this.emit();
      throw new Error(error?.message ?? 'You do not have permission to change this request.');
    }
  }

  async uploadKb(file: File): Promise<void> {
    if (!/\.(md|txt)$/i.test(file.name)) throw new Error(/\.pdf$/i.test(file.name) ? 'PDF is not supported in this release. Upload .md or .txt.' : 'Only .md and .txt files are supported.');
    if (file.size > 200_000) throw new Error('Files are limited to 200 KB.');
    const content = await file.text();
    const res = await fetch('/api/kb', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await this.token()}` },
      body: JSON.stringify({ filename: file.name, content }),
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
    if (!res.ok || !j.ok) throw new Error(j.message ?? `Upload failed (HTTP ${res.status})`);
    await this.reload();
  }

  async deleteKb(id: string): Promise<void> {
    const doc = this.kb.find((a) => a.id === id);
    const res = await fetch(`/api/kb?id=${encodeURIComponent(doc?.docId ?? id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${await this.token()}` } });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
    if (!res.ok || !j.ok) throw new Error(j.message ?? `Delete failed (HTTP ${res.status})`);
    await this.reload();
  }

  async setTier(customerId: string, tier: number): Promise<void> {
    const { error, data } = await this.sb.from('customers').update({ tier }).eq('id', customerId).select('id');
    if (error || !data?.length) throw new Error(error?.message ?? 'You do not have permission to change this tier.');
    this.customers = this.customers.map((c) => (c.id === customerId ? { ...c, tier } : c));
    this.emit();
  }
}
