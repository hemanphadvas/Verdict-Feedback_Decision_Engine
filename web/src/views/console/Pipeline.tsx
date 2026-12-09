import { AlertTriangle, Check, Loader2, Minus, X } from 'lucide-react';
import { useEffect } from 'react';
import { useApp } from '../../app/context';
import type { StageId, StageState } from '../../types';

const LABEL: Record<StageId, string> = { received: 'Received', kb: 'KB check', scoring: 'Scoring', ranked: 'Ranked' };

function Icon({ s }: { s: StageState }) {
  if (s === 'done') return <Check size={11} strokeWidth={3} />;
  if (s === 'failed') return <X size={11} strokeWidth={3} />;
  if (s === 'skipped') return <Minus size={11} />;
  if (s === 'active') return <Loader2 size={11} className="spin" />;
  return null;
}

/** Live pipeline card shown on the vendor side while a new request is processed. Every number is a real API output. */
export function Pipeline() {
  const { snap, store, openRequest } = useApp();
  const p = snap.pipeline;

  useEffect(() => {
    if (!p?.finished || p.error) return;
    const t = setTimeout(() => store.dismissPipeline(), 9000);
    return () => clearTimeout(t);
  }, [p?.finished, p?.error, p?.requestId, store]);

  if (!p) return null;
  const order: StageId[] = ['received', 'kb', 'scoring', 'ranked'];

  const out = (id: StageId) => {
    const s = p.stages[id];
    if (id === 'received') return <span>From {p.customerName}</span>;
    if (id === 'kb') {
      if (s === 'active') return <span>Embedding the request and comparing it with every help article…</span>;
      if (s === 'failed') return <span className="risk-critical">Failed</span>;
      if (!p.kb) return null;
      return (
        <span>
          {p.kb.covered ? 'Covered by ' : 'Best match '}
          <strong>{p.kb.article_id ?? '–'}</strong> · similarity <span className="num">{p.kb.similarity?.toFixed(3) ?? '–'}</span> {p.kb.covered ? '≥' : '<'} <span className="num">{p.kb.threshold}</span>
        </span>
      );
    }
    if (id === 'scoring') {
      if (s === 'skipped') return <span>Skipped: answered by the help article (deflected).</span>;
      if (s === 'active') return <span>Scoring value, effort and risk against the rubric…</span>;
      if (s === 'done' && p.scores)
        return (
          <span>
            value <span className="num">{p.scores.value}</span> · effort <span className="num">{p.scores.effort}</span> · risk{' '}
            <span className={`num ${p.scores.risk_score >= 9 ? 'risk-critical' : p.scores.risk_score >= 7 ? 'risk-high' : ''}`}>{p.scores.risk_score}</span> → <strong>{p.scores.owner}</strong>
          </span>
        );
      return <span className="subtle">Waiting</span>;
    }
    if (s === 'skipped') return <span>Not ranked. Customer sees the article.</span>;
    if (s === 'done' && p.rank)
      return (
        <span>
          {p.urgent && <AlertTriangle size={12} className="risk-critical" style={{ verticalAlign: -2, marginRight: 3 }} />}
          Rank <span className="num">#{p.rank}</span> of <span className="num">{p.rankedOf}</span>
          {p.urgent ? ' · pinned as urgent' : ''}
        </span>
      );
    if (s === 'active') return <span>Placing it in the queue…</span>;
    return <span className="subtle">Waiting</span>;
  };

  const timing = [p.kb?.ms != null ? `KB ${p.kb.ms} ms` : null, p.scores?.ms != null ? `scoring ${p.scores.ms} ms` : null].filter(Boolean).join(' · ');

  return (
    <section className="pipeline" aria-label="Live pipeline" aria-live="polite" data-tour="pipeline">
      <div className="pipeline-head">
        <h3>
          {!p.finished ? <Loader2 size={13} className="spin" /> : p.error ? <X size={13} className="risk-critical" /> : <Check size={13} />}
          <span className="t">New request · {p.subject}</span>
        </h3>
        <div className="row">
          {p.cached && <span className="badge badge-outline" title="An identical input was scored before; this is that real result">cached result</span>}
          {timing && <span className="subtle small mono hide-sm">{timing}</span>}
          {p.finished && !p.error && (
            <button className="btn btn-sm" onClick={() => openRequest(p.requestId)}>
              Open
            </button>
          )}
          <button className="btn btn-sm btn-ghost icon-btn" aria-label="Dismiss pipeline" onClick={() => store.dismissPipeline()}>
            <X size={14} />
          </button>
        </div>
      </div>
      <ol className="stages" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {order.map((id) => (
          <li key={id} className={`stage ${p.stages[id]}`}>
            <div className="stage-top">
              <span className="stage-icon" aria-hidden="true">
                <Icon s={p.stages[id]} />
              </span>
              {LABEL[id]}
              <span className="sr-only">: {p.stages[id]}</span>
            </div>
            <div className="stage-out">{out(id)}</div>
            <div className="stage-progress" />
          </li>
        ))}
      </ol>
      {p.error && (
        <div className="pipeline-error" role="alert">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>
            {p.error} The request is saved as unscored; no score was estimated.
          </span>
        </div>
      )}
    </section>
  );
}
