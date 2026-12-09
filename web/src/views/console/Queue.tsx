import { Filter, Inbox, Loader2, Search } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { formatPriority, isUrgent, priorityScore } from '../../../shared/engine';
import { useApp } from '../../app/context';
import { Empty, RiskValue, SourceBadge, StatusPill, TierChip } from '../../components/ui';
import { STATUS_LABEL, type RequestItem, type Status } from '../../types';

type Group = { key: string; label: string; rows: RequestItem[] };

function tierBand(t: number): string {
  if (t <= 2) return '1-2';
  if (t <= 5) return '3-5';
  if (t <= 8) return '6-8';
  return '9-10';
}

export function useRecentRankChange() {
  const { snap } = useApp();
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!snap.rankChange) return;
    const age = Date.now() - snap.rankChange.at;
    if (age > 6000) return;
    setActive(true);
    const t = setTimeout(() => setActive(false), 6000 - age);
    return () => clearTimeout(t);
  }, [snap.rankChange]);
  return active ? snap.rankChange : null;
}

export function Queue() {
  const { snap, openRequest, selectedId, paletteOpen, tourStep } = useApp();
  const [owner, setOwner] = useState('all');
  const [tier, setTier] = useState('all');
  const [status, setStatus] = useState('all');
  const [source, setSource] = useState('all');
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const tableRef = useRef<HTMLTableSectionElement>(null);
  const change = useRecentRankChange();
  const custById = useMemo(() => new Map(snap.customers.map((c) => [c.id, c])), [snap.customers]);

  const groups = useMemo<Group[]>(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = snap.requests.filter((r) => {
      const c = custById.get(r.customerId);
      if (owner !== 'all' && (r.owner ?? 'unscored') !== owner) return false;
      if (tier !== 'all' && (!c || tierBand(c.tier) !== tier)) return false;
      if (status !== 'all' && r.status !== status) return false;
      if (source !== 'all' && r.source !== source) return false;
      if (terms.length) {
        const hay = `${r.id} ${r.subject} ${r.description} ${c?.name ?? ''}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    const ranked = rows.filter((r) => snap.ranks[r.id] !== undefined).sort((a, b) => snap.ranks[a.id]! - snap.ranks[b.id]!);
    const urgent = ranked.filter((r) => isUrgent(r));
    const normal = ranked.filter((r) => !isUrgent(r));
    const rest = rows.filter((r) => snap.ranks[r.id] === undefined).sort((a, b) => b.seq - a.seq);
    return [
      { key: 'urgent', label: `Urgent · risk 9+ (${urgent.length})`, rows: urgent },
      { key: 'ranked', label: `Ranked (${normal.length})`, rows: normal },
      { key: 'rest', label: `Not ranked: answered by KB or awaiting scoring (${rest.length})`, rows: rest },
    ].filter((g) => g.rows.length);
  }, [snap.requests, snap.ranks, owner, tier, status, source, q, custById]);

  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups]);

  useEffect(() => {
    if (cursor >= flat.length) setCursor(Math.max(0, flat.length - 1));
  }, [flat.length, cursor]);

  // Follow the detail panel selection.
  useEffect(() => {
    if (!selectedId) return;
    const i = flat.findIndex((r) => r.id === selectedId);
    if (i >= 0) setCursor(i);
  }, [selectedId, flat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paletteOpen || tourStep !== null || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (!flat.length) return;
      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault();
        setCursor((c) => {
          const n = e.key === 'j' ? Math.min(flat.length - 1, c + 1) : Math.max(0, c - 1);
          const row = tableRef.current?.querySelector<HTMLTableRowElement>(`tr[data-idx="${n}"]`);
          row?.focus({ preventScroll: false });
          if (selectedId) openRequest(flat[n]!.id);
          return n;
        });
      } else if (e.key === 'Enter' && (!t || t.tagName !== 'BUTTON')) {
        const row = flat[cursor];
        if (row) {
          e.preventDefault();
          openRequest(row.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flat, cursor, openRequest, paletteOpen, tourStep, selectedId]);

  const owners = useMemo(() => Array.from(new Set(snap.requests.map((r) => r.owner ?? 'unscored'))).sort(), [snap.requests]);
  const filtered = owner !== 'all' || tier !== 'all' || status !== 'all' || source !== 'all' || q;

  let idx = -1;
  return (
    <div>
      <div className="toolbar" role="search">
        <div className="search">
          <Search size={13} />
          <input className="input" type="search" placeholder="Search requests" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search requests" />
        </div>
        <select className="select select-sm" aria-label="Filter by owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="all">All owners</option>
          {owners.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <select className="select select-sm" aria-label="Filter by tier" value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="all">All tiers</option>
          <option value="1-2">Tier 1–2</option>
          <option value="3-5">Tier 3–5</option>
          <option value="6-8">Tier 6–8</option>
          <option value="9-10">Tier 9–10</option>
        </select>
        <select className="select select-sm" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select className="select select-sm" aria-label="Filter by source" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="all">All sources</option>
          <option value="seed">Synthetic seed</option>
          <option value="live">Live</option>
        </select>
        {filtered && (
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              setOwner('all');
              setTier('all');
              setStatus('all');
              setSource('all');
              setQ('');
            }}
          >
            Clear
          </button>
        )}
        <span className="subtle small hide-sm" style={{ marginLeft: 'auto' }}>
          <span className="kbd">j</span> <span className="kbd">k</span> move · <span className="kbd">↵</span> open
        </span>
      </div>

      {flat.length === 0 ? (
        <div className="card">
          <Empty icon={filtered ? <Filter size={18} /> : <Inbox size={18} />} title={filtered ? 'No requests match these filters' : 'The queue is empty'}>
            {filtered ? 'Clear a filter to see more requests.' : 'New customer requests will be scored and ranked here.'}
          </Empty>
        </div>
      ) : (
        <div className="table-wrap" data-tour="queue">
          <table className="data" aria-label="Triage queue" aria-rowcount={flat.length}>
            <thead>
              <tr>
                <th scope="col" style={{ width: 64 }}>
                  Rank
                </th>
                <th scope="col" className="hide-sm col-id">
                  ID
                </th>
                <th scope="col">Request</th>
                <th scope="col" className="hide-md">
                  Customer
                </th>
                <th scope="col" className="hide-xs">Tier</th>
                <th scope="col" className="th-num" title="Value 1-10">
                  V
                </th>
                <th scope="col" className="th-num" title="Effort 1-10">
                  E
                </th>
                <th scope="col" className="th-num" title="Risk 1-10">
                  R
                </th>
                <th scope="col" className="th-num hide-md" title="value − 0.5 × effort">
                  Priority
                </th>
                <th scope="col" className="hide-sm">
                  Owner
                </th>
                <th scope="col" className="hide-md">
                  Status
                </th>
              </tr>
            </thead>
            <tbody ref={tableRef}>
              {groups.map((g) => (
                <Fragment key={g.key}>
                  <tr className={`group-row ${g.key === 'urgent' ? 'urgent' : ''}`} aria-hidden="true">
                    <td colSpan={11}>{g.label}</td>
                  </tr>
                  {g.rows.map((r) => {
                    idx += 1;
                    const i = idx;
                    const c = custById.get(r.customerId);
                    const rank = snap.ranks[r.id];
                    const isNew = change?.newId === r.id;
                    const before = change?.before[r.id];
                    const moved = change && !isNew && before !== undefined && rank !== undefined && before !== rank ? rank - before : 0;
                    return (
                      <tr
                        key={r.id}
                        data-idx={i}
                        tabIndex={i === cursor ? 0 : -1}
                        aria-selected={selectedId === r.id}
                        className={`${isNew ? 'row-new' : ''} ${moved ? 'row-moved' : ''}`}
                        onClick={() => {
                          setCursor(i);
                          openRequest(r.id);
                        }}
                        onFocus={() => setCursor(i)}
                        onKeyDown={(e) => {
                          if (e.key === ' ') {
                            e.preventDefault();
                            openRequest(r.id);
                          }
                        }}
                        aria-label={`${rank ? `Rank ${rank}, ` : ''}${r.subject}`}
                      >
                        <td>
                          <span className="rank-cell">
                            {rank ?? <span className="subtle">–</span>}
                            {isNew && <span className="rank-delta new">new</span>}
                            {moved > 0 && <span className="rank-delta" title={`Moved down from #${before}`}>▼{moved}</span>}
                          </span>
                        </td>
                        <td className="hide-sm mono subtle">{r.id}</td>
                        <td className="subject" title={r.subject}>
                          <span className="row" style={{ gap: 6 }}>
                            {r.source === 'live' && <SourceBadge r={r} />}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.subject}</span>
                          </span>
                        </td>
                        <td className="hide-md muted">{c?.name ?? '–'}</td>
                        <td className="hide-xs">{c ? <TierChip tier={c.tier} /> : '–'}</td>
                        <td className="td-num">{r.value ?? <span className="subtle">–</span>}</td>
                        <td className="td-num">{r.effort ?? <span className="subtle">–</span>}</td>
                        <td className="td-num">
                          <RiskValue risk={r.risk_score} />
                        </td>
                        <td className="td-num hide-md">
                          {r.scoring === 'scored' && r.value !== null && r.effort !== null ? (
                            isUrgent(r) ? <span className="risk-critical small">urgent</span> : formatPriority(priorityScore(r.value, r.effort))
                          ) : (
                            <span className="subtle">–</span>
                          )}
                        </td>
                        <td className="hide-sm">
                          {r.scoring === 'pending' ? (
                            <span className="row subtle small">
                              <Loader2 size={12} className="spin" /> scoring
                            </span>
                          ) : r.scoring === 'unavailable' ? (
                            <span className="subtle small">unscored</span>
                          ) : (
                            <span className="muted">{r.owner}</span>
                          )}
                        </td>
                        <td className="hide-md">
                          <StatusPill status={r.status} />
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
