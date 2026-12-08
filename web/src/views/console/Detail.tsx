import { AlertTriangle, BookOpen, CalendarCheck, Check, CircleSlash, Rocket, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ALERT_RISK_THRESHOLD, KB_SIMILARITY_THRESHOLD, rankRule } from '../../../shared/engine';
import { useApp } from '../../app/context';
import { Banner, RiskValue, SourceBadge, StatusPill, TierChip, formatDate, formatRevenue, riskClass } from '../../components/ui';
import { UNAVAILABLE } from '../../lib/api';
import { STATUS_LABEL, type RequestItem, type Status } from '../../types';

function Meter({ label, v, cls }: { label: string; v: number | null; cls?: string }) {
  return (
    <div>
      <div className="meter-label">
        <span>{label}</span>
        <span className="num">{v ?? '–'}/10</span>
      </div>
      <div className={`meter ${cls ?? ''}`} role="meter" aria-label={label} aria-valuemin={1} aria-valuemax={10} aria-valuenow={v ?? 0}>
        <span style={{ width: `${((v ?? 0) / 10) * 100}%` }} />
      </div>
    </div>
  );
}

export function WhyThisRank({ r }: { r: RequestItem }) {
  const { snap } = useApp();
  const rank = snap.ranks[r.id];
  const total = Object.keys(snap.ranks).length;
  if (r.scoring === 'kb_covered') {
    return (
      <div className="why" data-tour="why">
        <div className="section-title">Why this rank</div>
        <p style={{ fontSize: 13 }}>
          Not ranked. The KB check found <strong>{r.kb?.title ?? r.kb?.article_id}</strong> with cosine similarity <span className="num">{r.kb?.similarity?.toFixed(3)}</span>, at or above the{' '}
          <span className="num">{KB_SIMILARITY_THRESHOLD}</span> threshold, so scoring was skipped and the customer was pointed to the article (deflection).
        </p>
      </div>
    );
  }
  if (r.scoring !== 'scored' || r.value === null || r.effort === null || r.risk_score === null) {
    return (
      <div className="why" data-tour="why">
        <div className="section-title">Why this rank</div>
        <p style={{ fontSize: 13 }} className="muted">
          {r.scoring === 'pending' ? 'Scoring in progress…' : `Not ranked: ${UNAVAILABLE.toLowerCase()} when this request arrived. No score has been estimated; review it manually.`}
        </p>
      </div>
    );
  }
  const rule = rankRule({ value: r.value, effort: r.effort, risk_score: r.risk_score });
  return (
    <div className="why" data-tour="why">
      <div className="section-title">Why this rank</div>
      <div className="why-rank">
        <span className="big">#{rank}</span>
        <span className="muted small">of {total} ranked requests</span>
        {rule.urgent && (
          <span className="badge badge-critical" style={{ marginLeft: 'auto' }}>
            <AlertTriangle size={11} /> Urgent · pinned
          </span>
        )}
      </div>
      <div className="meters">
        <Meter label="Value" v={r.value} cls="value" />
        <Meter label="Effort" v={r.effort} />
        <Meter label="Risk" v={r.risk_score} cls={riskClass(r.risk_score)} />
      </div>
      <div className="rule">
        <div>{rule.rule}</div>
        <div className="formula">{rule.key}</div>
      </div>
      <div className="note warn" style={{ marginTop: 10 }}>
        Value is tier-driven: the rubric tells the model to move value up or down by customer tier, so across the 28 scored seed requests value correlates −0.91 with tier (technical report, §7). Read value as
        “impact weighted by account size”, not impact alone.
      </div>
    </div>
  );
}

const ACTIONS: { s: Status; label: string; icon: typeof Check }[] = [
  { s: 'planned', label: 'Planned', icon: CalendarCheck },
  { s: 'shipped', label: 'Shipped', icon: Rocket },
  { s: 'declined', label: 'Declined', icon: CircleSlash },
];

export function DetailSheet() {
  const { snap, selectedId, closeRequest, store, toast, layout } = useApp();
  const r = selectedId ? snap.requests.find((x) => x.id === selectedId) : null;
  const closeRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState<Status | null>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!r) return;
    prevFocus.current = (document.activeElement as HTMLElement) ?? null;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      prevFocus.current?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && r) closeRequest();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [r, closeRequest]);

  if (!r) return null;
  const c = snap.customers.find((x) => x.id === r.customerId);

  const setStatus = async (s: Status) => {
    setBusy(s);
    try {
      await store.setStatus(r.id, s);
      toast(`${r.id} marked ${STATUS_LABEL[s]}${layout === 'demo' ? ' · the customer sees it now' : ''}`, 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update the status', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="sheet-overlay" onClick={closeRequest} aria-hidden="true" />
      <aside className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-head">
          <div className="row between" style={{ marginBottom: 6 }}>
            <div className="row">
              <span className="mono subtle">{r.id}</span>
              <SourceBadge r={r} />
              <StatusPill status={r.status} />
            </div>
            <button ref={closeRef} className="btn btn-ghost btn-sm icon-btn" onClick={closeRequest} aria-label="Close detail panel">
              <X size={15} />
            </button>
          </div>
          <h2 id="sheet-title" style={{ fontSize: 15, lineHeight: 1.35 }}>
            {r.subject}
          </h2>
          <div className="row-wrap small muted" style={{ marginTop: 6 }}>
            <span>{c?.name ?? 'Unknown customer'}</span>
            {c && <TierChip tier={c.tier} />}
            <span>·</span>
            <span>{formatDate(r.submittedAt, r.source === 'live')}</span>
            {r.type && (
              <>
                <span>·</span>
                <span>{r.type.replace('_', ' ')}</span>
              </>
            )}
          </div>
        </div>

        <div className="sheet-body">
          <p className="reasoning" style={{ color: 'var(--text)' }}>
            {r.description}
          </p>

          <WhyThisRank r={r} />

          {r.reasoning && r.scoring === 'scored' && (
            <section>
              <div className="section-title">Model reasoning</div>
              <p className="reasoning muted">{r.reasoning}</p>
            </section>
          )}

          {r.scoring === 'unavailable' && <Banner kind="warn">{UNAVAILABLE}. {r.unavailableReason}</Banner>}

          <section>
            <div className="section-title">
              <BookOpen size={12} /> Knowledge-base match
            </div>
            {r.kb && r.kb.similarity !== null ? (
              <>
                <dl className="kv">
                  <dt>{r.kb.covered ? 'Covered by' : 'Best match'}</dt>
                  <dd>{r.kb.title ?? r.kb.article_id ?? <span className="subtle">not recorded in the seed export</span>}</dd>
                  <dt>Similarity</dt>
                  <dd className="num">
                    {r.kb.similarity.toFixed(3)} <span className="subtle">(threshold {KB_SIMILARITY_THRESHOLD})</span>
                  </dd>
                </dl>
                <div className={`simbar ${r.kb.covered ? 'covered' : ''}`} aria-hidden="true">
                  <span style={{ width: `${Math.max(0, Math.min(1, r.kb.similarity)) * 100}%` }} />
                  <i className="thresh" style={{ left: `${KB_SIMILARITY_THRESHOLD * 100}%` }} />
                </div>
              </>
            ) : (
              <p className="subtle small">{r.scoring === 'pending' ? 'Checking…' : 'No KB check result.'}</p>
            )}
          </section>

          <section>
            <div className="section-title">Customer</div>
            <dl className="kv">
              <dt>Account</dt>
              <dd>
                {c?.name ?? '–'} {c?.synthetic && <span className="badge badge-neutral">Synthetic</span>}
              </dd>
              <dt>Tier</dt>
              <dd>{c ? `${c.tier} of 10 (1 = largest)` : '–'}</dd>
              <dt>Annual revenue</dt>
              <dd className="num">{formatRevenue(c?.annual_revenue_usd ?? null)}</dd>
              <dt>Owner</dt>
              <dd>{r.owner ?? '–'}</dd>
              <dt>Risk</dt>
              <dd>
                <RiskValue risk={r.risk_score} /> {r.risk_score !== null && r.risk_score >= ALERT_RISK_THRESHOLD && <span className="small subtle">· in Alerts</span>}
              </dd>
              {r.model && (
                <>
                  <dt>Model</dt>
                  <dd className="mono small">
                    {r.model}
                    {r.cached ? ' · cached' : ''}
                  </dd>
                </>
              )}
            </dl>
          </section>

          {r.reference && (
            <section>
              <div className="section-title">Reference ranking</div>
              <dl className="kv">
                <dt>Reference rank</dt>
                <dd className="num">#{r.reference.rank ?? '–'} of 24</dd>
                <dt>Reference scores</dt>
                <dd className="num">
                  value {r.reference.value ?? '–'} · effort {r.reference.effort ?? '–'} · risk {r.reference.risk_score ?? '–'} · {r.reference.owner}
                </dd>
                {r.reference.note && (
                  <>
                    <dt>Note</dt>
                    <dd>{r.reference.note}</dd>
                  </>
                )}
              </dl>
              <p className="subtle small" style={{ marginTop: 6 }}>
                AI-drafted reference, pending review by the project owner. Not ground truth.
              </p>
            </section>
          )}

          <section>
            <div className="section-title">Activity</div>
            <div className="events">
              {r.events.map((e, i) => (
                <div className="event" key={i}>
                  <time dateTime={e.at}>{formatDate(e.at, r.source === 'live' || e.actor === 'Vendor')}</time>
                  <span>
                    <strong style={{ fontWeight: 550 }}>{STATUS_LABEL[e.status]}</strong> <span className="subtle">· {e.actor}</span>
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="sheet-foot" data-tour="status-actions">
          <span className="small subtle" style={{ marginRight: 4 }}>
            Decision
          </span>
          {ACTIONS.map((a) => (
            <button key={a.s} className={`btn btn-sm${r.status === a.s ? ' is-active' : ''}`} onClick={() => setStatus(a.s)} disabled={busy !== null || r.status === a.s} aria-pressed={r.status === a.s}>
              <a.icon size={13} /> {a.label}
            </button>
          ))}
          {(r.status === 'planned' || r.status === 'shipped' || r.status === 'declined') && (
            <button className="btn btn-sm btn-ghost" onClick={() => setStatus(r.scoring === 'kb_covered' ? 'answered' : 'under_review')} disabled={busy !== null}>
              <RotateCcw size={13} /> Reopen
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
