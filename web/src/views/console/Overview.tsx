import { AlertTriangle, BookOpen, Inbox, ListOrdered, Radio } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { isUrgent } from '../../../shared/engine';
import { useApp } from '../../app/context';
import type { RequestItem } from '../../types';

export function Overview() {
  const { snap, setConsoleView } = useApp();
  const stats = useMemo(() => {
    const scored = snap.requests.filter((r) => r.scoring === 'scored');
    const deflected = snap.requests.filter((r) => r.scoring === 'kb_covered');
    const urgent = scored.filter((r) => isUrgent(r));
    const live = snap.requests.filter((r) => r.source === 'live');
    const open = snap.requests.filter((r) => r.status === 'submitted' || r.status === 'under_review');
    const byOwner = new Map<string, number>();
    for (const r of snap.requests) {
      const k = r.owner ?? 'unscored';
      byOwner.set(k, (byOwner.get(k) ?? 0) + 1);
    }
    return { total: snap.requests.length, scored, deflected, urgent, live, open, byOwner: Array.from(byOwner.entries()).sort((a, b) => b[1] - a[1]) };
  }, [snap.requests]);
  const maxOwner = Math.max(1, ...stats.byOwner.map(([, n]) => n));

  return (
    <div className="stack">
      <div className="grid-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <Kpi icon={<Inbox size={13} />} label="Requests" value={stats.total} foot={`${stats.open.length} open`} />
        <Kpi icon={<ListOrdered size={13} />} label="Ranked" value={stats.scored.length} foot="scored by the engine" />
        <Kpi icon={<BookOpen size={13} />} label="Deflected by KB" value={stats.deflected.length} foot="answered by an article" />
        <button className="card stat" style={{ textAlign: 'left', border: '1px solid var(--border)' }} onClick={() => setConsoleView('alerts')}>
          <div className="stat-label">
            <AlertTriangle size={13} className="risk-critical" /> Urgent (risk 9+)
          </div>
          <div className="stat-value risk-critical">{stats.urgent.length}</div>
          <div className="stat-foot">pinned to the top of the queue</div>
        </button>
        <Kpi icon={<Radio size={13} />} label="Live submissions" value={stats.live.length} foot="added in this workspace" />
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr)' }}>
        <div className="card">
          <div className="card-head">
            <h3>Value vs effort</h3>
            <div className="legend">
              <span>
                <i style={{ background: 'var(--text-2)' }} />
                Ranked
              </span>
              <span>
                <i style={{ background: 'var(--critical)' }} />
                Urgent
              </span>
              <span>
                <i style={{ background: 'var(--accent)' }} />
                Live
              </span>
            </div>
          </div>
          <div className="card-pad">
            <Scatter rows={stats.scored} />
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Requests by owner</h3>
          </div>
          <div className="card-pad bars">
            {stats.byOwner.map(([o, n]) => (
              <div className="bar-row" key={o}>
                <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {o}
                </span>
                <span className="bar-track" aria-hidden="true">
                  <span style={{ width: `${(n / maxOwner) * 100}%` }} />
                </span>
                <span className="num" style={{ textAlign: 'right' }}>
                  {n}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="subtle small">All counts are computed from the requests in this workspace. Seed requests are synthetic.</p>
    </div>
  );
}

function Kpi({ icon, label, value, foot }: { icon: React.ReactNode; label: string; value: number; foot: string }) {
  return (
    <div className="card stat">
      <div className="stat-label">
        {icon} {label}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}

export function Scatter({ rows }: { rows: RequestItem[] }) {
  const { openRequest, snap } = useApp();
  const wrap = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; r: RequestItem } | null>(null);
  const W = 460;
  const H = 300;
  const m = { l: 40, r: 14, t: 12, b: 36 };
  const x = (e: number) => m.l + ((e - 0.5) / 10) * (W - m.l - m.r);
  const y = (v: number) => H - m.b - ((v - 0.5) / 10) * (H - m.t - m.b);

  // Spread exact duplicates in a small ring so every point stays clickable.
  const placed = useMemo(() => {
    const seen = new Map<string, number>();
    return rows.map((r) => {
      const k = `${r.effort}:${r.value}`;
      const n = seen.get(k) ?? 0;
      seen.set(k, n + 1);
      const ang = n * 2.399;
      const rad = n === 0 ? 0 : 5 + n * 1.2;
      return { r, cx: x(r.effort!) + Math.cos(ang) * rad, cy: y(r.value!) + Math.sin(ang) * rad };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const ticks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  return (
    <div className="scatter" ref={wrap} style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Value versus effort for ${rows.length} ranked requests`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={x(t)} x2={x(t)} y1={m.t} y2={H - m.b} />
            <line className="grid" x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} />
            <text className="tick" x={x(t)} y={H - m.b + 14} textAnchor="middle">
              {t}
            </text>
            <text className="tick" x={m.l - 8} y={y(t) + 3} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        <line className="axis" x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} />
        <line className="axis" x1={m.l} x2={m.l} y1={m.t} y2={H - m.b} />
        <text className="axis-label" x={(W + m.l) / 2} y={H - 6} textAnchor="middle">
          Effort →
        </text>
        <text className="axis-label" transform={`translate(12 ${(H - m.b) / 2}) rotate(-90)`} textAnchor="middle">
          Value →
        </text>
        <text className="quad" x={m.l + 6} y={m.t + 12}>
          quick wins
        </text>
        {placed.map(({ r, cx, cy }) => (
          <circle
            key={r.id}
            className={`pt ${isUrgent(r) ? 'urgent' : ''} ${r.source === 'live' ? 'live' : ''}`}
            cx={cx}
            cy={cy}
            r={5}
            tabIndex={0}
            role="button"
            aria-label={`${r.id}: ${r.subject}. Value ${r.value}, effort ${r.effort}, risk ${r.risk_score}`}
            onMouseEnter={() => setTip({ x: cx, y: cy, r })}
            onMouseLeave={() => setTip(null)}
            onFocus={() => setTip({ x: cx, y: cy, r })}
            onBlur={() => setTip(null)}
            onClick={() => openRequest(r.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openRequest(r.id);
              }
            }}
          />
        ))}
      </svg>
      {tip && wrap.current && (
        <div
          className="tooltip"
          style={{
            left: Math.min((tip.x / W) * wrap.current.clientWidth + 10, wrap.current.clientWidth - 200),
            top: (tip.y / H) * wrap.current.clientHeight - 10,
          }}
        >
          <div className="mono" style={{ opacity: 0.7 }}>
            {tip.r.id} · #{snap.ranks[tip.r.id]}
          </div>
          <div>{tip.r.subject}</div>
          <div className="mono" style={{ opacity: 0.8 }}>
            V{tip.r.value} E{tip.r.effort} R{tip.r.risk_score}
          </div>
        </div>
      )}
    </div>
  );
}
