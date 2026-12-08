import { AlertTriangle, ArrowRight, BookOpen, ChevronDown, ChevronRight, FileUp, Inbox, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { Fragment, useMemo, useRef, useState } from 'react';
import { ALERT_RISK_THRESHOLD, RANK_DISAGREEMENT_THRESHOLD, rankRequests } from '../../../shared/engine';
import { useApp } from '../../app/context';
import { Banner, Empty, SafeMarkdown, SourceBadge, StatusPill, TierChip, formatDate, formatRevenue } from '../../components/ui';
import { SEED_FAILURES } from '../../store/seed';

/* ------------------------------ Alerts ------------------------------ */
export function Alerts() {
  const { snap, openRequest } = useApp();
  const alerts = snap.requests
    .filter((r) => r.scoring === 'scored' && r.risk_score !== null && r.risk_score >= ALERT_RISK_THRESHOLD)
    .sort((a, b) => b.risk_score! - a.risk_score! || (snap.ranks[a.id] ?? 0) - (snap.ranks[b.id] ?? 0));
  if (!alerts.length)
    return (
      <div className="card">
        <Empty icon={<AlertTriangle size={18} />} title="No alerts">
          Requests scored risk {ALERT_RISK_THRESHOLD} or higher appear here for immediate review.
        </Empty>
      </div>
    );
  return (
    <div className="stack">
      <Banner kind="info">For admin review only. Verdict never acts on an alert by itself.</Banner>
      {alerts.map((r) => {
        const c = snap.customers.find((x) => x.id === r.customerId);
        return (
          <article key={r.id} className="card card-pad stack" style={{ gap: 8 }}>
            <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div className="row">
                <span className="badge badge-critical">
                  <AlertTriangle size={11} /> Risk {r.risk_score}
                </span>
                <span className="mono subtle">{r.id}</span>
                <SourceBadge r={r} />
              </div>
              <StatusPill status={r.status} />
            </div>
            <h3 style={{ fontSize: 14 }}>{r.subject}</h3>
            <div className="row-wrap small muted">
              <span>{c?.name}</span>
              {c && <TierChip tier={c.tier} />}
              <span>· value {r.value} · effort {r.effort} · routed to</span>
              <strong>{r.owner}</strong>
            </div>
            <p className="reasoning muted">{r.reasoning}</p>
            <div>
              <button className="btn btn-sm" onClick={() => openRequest(r.id)}>
                Open request <ArrowRight size={13} />
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/* ----------------------------- Customers ---------------------------- */
export function Customers() {
  const { snap, store, toast, openRequest } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const editable = store.mode === 'live' && typeof store.setTier === 'function';
  const rows = useMemo(
    () =>
      snap.customers
        .map((c) => {
          const reqs = snap.requests.filter((r) => r.customerId === c.id);
          const vals = reqs.filter((r) => r.value !== null).map((r) => r.value!);
          return { c, reqs, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
        })
        .sort((a, b) => a.c.tier - b.c.tier || a.c.name.localeCompare(b.c.name)),
    [snap.customers, snap.requests],
  );

  const changeTier = async (id: string, tier: number) => {
    if (!store.setTier) return;
    setSaving(id);
    try {
      await store.setTier(id, tier);
      toast('Tier updated. Existing scores are not recomputed.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update the tier', 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="stack">
      <Banner kind={editable ? 'info' : 'info'}>
        Tier runs from 1 (largest account) to 10 (smallest) and feeds the value score.{' '}
        {editable ? 'Changing a tier affects new requests only; existing scores stay as they were scored.' : 'Tiers are editable by vendors in the Live workspace.'}
      </Banner>
      <div className="table-wrap" style={{ maxHeight: 'none' }}>
        <table className="data" aria-label="Customers">
          <thead>
            <tr>
              <th style={{ width: 28 }} aria-label="Expand" />
              <th>Customer</th>
              <th>Tier</th>
              <th className="th-num hide-sm">Revenue</th>
              <th className="th-num">Requests</th>
              <th className="th-num hide-sm">Avg value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, reqs, avg }) => (
              <Fragment key={c.id}>
                <tr onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id} tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(open === c.id ? null : c.id))}>
                  <td>{open === c.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                  <td>
                    <span className="row" style={{ gap: 6 }}>
                      {c.name} {c.synthetic && <span className="badge badge-neutral hide-sm">Synthetic</span>}
                    </span>
                  </td>
                  <td onClick={(e) => editable && e.stopPropagation()}>
                    {editable ? (
                      <span className="row" style={{ gap: 6 }}>
                        <select className="select select-sm" style={{ width: 70 }} aria-label={`Tier for ${c.name}`} value={c.tier} disabled={saving === c.id} onChange={(e) => changeTier(c.id, Number(e.target.value))}>
                          {Array.from({ length: 10 }, (_, i) => i + 1).map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        {saving === c.id && <Loader2 size={13} className="spin" />}
                      </span>
                    ) : (
                      <TierChip tier={c.tier} />
                    )}
                  </td>
                  <td className="td-num hide-sm">{formatRevenue(c.annual_revenue_usd)}</td>
                  <td className="td-num">{reqs.length}</td>
                  <td className="td-num hide-sm">{avg === null ? '–' : avg.toFixed(1)}</td>
                </tr>
                {open === c.id && (
                  <tr className="group-row" style={{ cursor: 'default' }}>
                    <td colSpan={6} style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400, height: 'auto', padding: 0 }}>
                      {reqs.length === 0 ? (
                        <p className="subtle small" style={{ padding: 12 }}>
                          No requests from this customer.
                        </p>
                      ) : (
                        <div className="req-list">
                          {reqs.map((r) => (
                            <button key={r.id} className="req-item" style={{ padding: '8px 14px', cursor: 'pointer' }} onClick={() => openRequest(r.id)}>
                              <div className="req-item-head">
                                <span className="small" style={{ color: 'var(--text)', whiteSpace: 'normal' }}>
                                  <span className="mono subtle">{r.id}</span> {r.subject}
                                </span>
                                <StatusPill status={r.status} />
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------- Knowledge base -------------------------- */
export function KnowledgeBase() {
  const { snap, store, toast } = useApp();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const canUpload = store.mode === 'live' && typeof store.uploadKb === 'function';
  const deflected = (id: string) => snap.requests.filter((r) => r.kb?.covered && r.kb.article_id === id).length;
  const open = openId ? snap.kb.find((a) => a.id === openId) : null;

  const onFile = async (f: File | undefined) => {
    if (!f || !store.uploadKb) return;
    setBusy(true);
    try {
      await store.uploadKb(f);
      toast(`${f.name} added to the knowledge base`, 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Upload failed', 'error');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const onDelete = async (id: string) => {
    if (!store.deleteKb) return;
    if (!window.confirm('Delete this document and its chunks? Requests it already answered keep their history.')) return;
    setDeleting(id);
    try {
      await store.deleteKb(id);
      toast('Document deleted', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Delete failed', 'error');
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="stack">
      {canUpload ? (
        <div className="card card-pad row between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ fontSize: 13.5 }}>Upload a document</h3>
            <p className="muted small">.md or .txt, up to 200 KB. Stored, split into ~800-character chunks and embedded (768 dims). PDF is not supported in this release.</p>
          </div>
          <label className={`btn btn-primary${busy ? ' is-busy' : ''}`}>
            {busy ? <Loader2 size={14} className="spin" /> : <FileUp size={14} />} {busy ? 'Processing…' : 'Choose file'}
            <input ref={fileRef} type="file" accept=".md,.txt,text/markdown,text/plain" className="sr-only" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        </div>
      ) : (
        <Banner kind="info">These are the 6 synthetic seed articles every request is checked against. Vendors can upload .md and .txt documents in the Live workspace.</Banner>
      )}
      {snap.kb.length === 0 ? (
        <div className="card">
          <Empty icon={<BookOpen size={18} />} title="No documents yet">
            Upload a help article to start deflecting repeat questions.
          </Empty>
        </div>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 'none' }}>
          <table className="data" aria-label="Knowledge base documents">
            <thead>
              <tr>
                <th>Document</th>
                <th className="hide-sm">Source</th>
                <th className="th-num hide-sm">Chars</th>
                <th className="th-num hide-sm">Chunks</th>
                <th className="th-num">Deflected</th>
                {canUpload && <th aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {snap.kb.map((a) => (
                <tr key={a.id} onClick={() => setOpenId(a.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpenId(a.id)} aria-selected={openId === a.id}>
                  <td className="subject">
                    <span className="mono subtle" style={{ marginRight: 8 }}>
                      {a.id.length > 24 ? `${a.id.slice(0, 8)}…` : a.id}
                    </span>
                    {a.title}
                  </td>
                  <td className="hide-sm">{a.source === 'seed' ? <span className="badge badge-neutral">Synthetic seed</span> : <span className="badge badge-live">Uploaded {formatDate(a.createdAt)}</span>}</td>
                  <td className="td-num hide-sm">{a.body.length}</td>
                  <td className="td-num hide-sm">{a.chunks ?? '–'}</td>
                  <td className="td-num">{deflected(a.id)}</td>
                  {canUpload && (
                    <td onClick={(e) => e.stopPropagation()}>
                      <button className="btn btn-sm btn-ghost icon-btn btn-danger" aria-label={`Delete ${a.title}`} onClick={() => onDelete(a.id)} disabled={deleting === a.id}>
                        {deleting === a.id ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <article className="card card-pad">
          <div className="row between" style={{ marginBottom: 8 }}>
            <span className="mono subtle small">{open.id}</span>
            <button className="btn btn-sm btn-ghost" onClick={() => setOpenId(null)}>
              Close
            </button>
          </div>
          <SafeMarkdown text={open.body} />
        </article>
      )}
    </div>
  );
}

/* ---------------------------- Evaluation ---------------------------- */
export function Evaluation() {
  const { snap, openRequest } = useApp();
  const data = useMemo(() => {
    const common = snap.requests.filter((r) => r.source === 'seed' && r.reference && r.scoring === 'scored');
    const agent = rankRequests(common.map((r) => ({ id: r.id, seq: r.seq, rankable: true, value: r.value, effort: r.effort, risk_score: r.risk_score })));
    const rows = common.map((r) => ({ r, agent: agent.get(r.id)!, ref: r.reference!.rank!, delta: Math.abs(agent.get(r.id)! - r.reference!.rank!) }));
    const ownerMatch = common.filter((r) => r.owner === r.reference!.owner).length;
    const exact = rows.filter((x) => x.delta === 0).length;
    const meanDelta = rows.reduce((a, x) => a + x.delta, 0) / Math.max(1, rows.length);
    return { rows: rows.sort((a, b) => a.agent - b.agent), ownerMatch, exact, meanDelta, n: common.length };
  }, [snap.requests]);
  const dis = SEED_FAILURES.disagreements;
  const H = 24 * data.n + 40;

  return (
    <div className="stack">
      <Banner kind="warn">
        <strong>Read with care.</strong> The reference ranking in labels.json was drafted with an AI coding assistant from the same rubric, and is pending review by the project owner. It is not ground truth.
        All 24 requests are synthetic. Agreement here means agreement with that draft, nothing more.
      </Banner>
      <div className="grid-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <div className="card stat">
          <div className="stat-label">Compared</div>
          <div className="stat-value">{data.n}</div>
          <div className="stat-foot">requests with a reference rank</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Rank disagreements</div>
          <div className="stat-value">
            {dis.length}/{SEED_FAILURES.compared_count}
          </div>
          <div className="stat-foot">|Δrank| ≥ {RANK_DISAGREEMENT_THRESHOLD} (failures.md)</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Owner routing match</div>
          <div className="stat-value">
            {data.ownerMatch}/{data.n}
          </div>
          <div className="stat-foot">same team as the reference</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Mean |Δrank|</div>
          <div className="stat-value">{data.meanDelta.toFixed(2)}</div>
          <div className="stat-foot">{data.exact} exact rank matches</div>
        </div>
      </div>
      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr)' }}>
        <div className="card">
          <div className="card-head">
            <h3>Agent rank → reference rank</h3>
            <span className="legend">
              <span>
                <i style={{ background: 'var(--high)' }} />
                Δ ≥ 4
              </span>
            </span>
          </div>
          <div className="card-pad slope">
            <svg viewBox={`0 0 300 ${H}`} role="img" aria-label="Slope chart of agent rank versus reference rank">
              <text className="head" x={60} y={14} textAnchor="middle">
                Agent
              </text>
              <text className="head" x={240} y={14} textAnchor="middle">
                Reference
              </text>
              {data.rows.map(({ r, agent, ref, delta }) => {
                const y1 = 30 + (agent - 1) * 24;
                const y2 = 30 + (ref - 1) * 24;
                return (
                  <g key={r.id} style={{ cursor: 'pointer' }} onClick={() => openRequest(r.id)}>
                    <title>{`${r.id}: agent #${agent}, reference #${ref}`}</title>
                    <line className={`link ${delta >= 4 ? 'big' : ''}`} x1={100} y1={y1} x2={200} y2={y2} />
                    <text x={92} y={y1 + 3} textAnchor="end">
                      {agent} {r.id.replace('req_', '')}
                    </text>
                    <text x={208} y={y2 + 3}>
                      {ref} {r.id.replace('req_', '')}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Largest disagreements</h3>
          </div>
          <div className="req-list">
            {dis.slice(0, 8).map((d) => (
              <button key={d.id} className="req-item" style={{ cursor: 'pointer' }} onClick={() => openRequest(d.id)}>
                <div className="req-item-head">
                  <span className="small" style={{ color: 'var(--text)' }}>
                    <span className="mono subtle">{d.id}</span> {d.subject}
                  </span>
                  <span className="badge badge-high mono">Δ{d.rank_delta}</span>
                </div>
                <div className="req-item-meta mono">
                  agent #{d.agent_rank} (V{d.agent.value} E{d.agent.effort} R{d.agent.risk_score}) · reference #{d.hand_rank} (V{d.reference.value ?? '–'} E{d.reference.effort ?? '–'})
                </div>
                {d.reference.note && <div className="small muted">Reference note: {d.reference.note}</div>}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="card card-pad concept">
        <h3 style={{ marginTop: 0 }}>Caveats</h3>
        <ul>
          <li>The biggest gaps come from the urgent rule: every risk-9+ request is pinned above everything else, while the reference ranking does not rank purely by risk.</li>
          <li>Value is tier-driven by design (correlation −0.91 between tier and value across the 28 scored seed requests), so a small account's high-impact ask can rank below a large account's minor one.</li>
          <li>Temperature 0 makes repeat runs expected to agree, not guaranteed to; repeated fresh runs have not been re-verified bit-for-bit.</li>
          <li>The comparison is computed from the committed cached engine run; live submissions are not part of it.</li>
        </ul>
      </div>
    </div>
  );
}

/* ------------------------------ Layer 2 ----------------------------- */
export function Layer2() {
  return (
    <div className="card card-pad concept">
      <span className="badge badge-next" style={{ marginBottom: 10 }}>
        Designed, not built
      </span>
      <h3 style={{ marginTop: 6 }}>Layer 2: outcome forecasting</h3>
      <p>Nothing on this page exists in the product today. It describes the next layer as designed in the technical report (§8).</p>
      <div className="flow" aria-label="Layer 2 concept flow">
        <span className="node">Proposed fix or feature</span>
        <span className="arrow">→</span>
        <span className="node">Team-set success target</span>
        <span className="arrow">→</span>
        <span className="node">Forecast as a range + drivers + confidence</span>
        <span className="arrow">→</span>
        <span className="node">Compare with the real outcome after launch</span>
      </div>
      <h3>What it would do</h3>
      <ul>
        <li>Take a proposed fix or feature and a success target the team sets itself (a metric and a threshold, never one the layer invents).</li>
        <li>Forecast the likely result as a range, with the main drivers and a confidence level, instead of a single number presented as fact.</li>
        <li>After launch, compare the forecast with what actually happened and learn from the company's own history.</li>
        <li>Say “not enough data” when the history does not support a forecast.</li>
      </ul>
      <h3>What it would not do</h3>
      <p>Make or execute a build decision. The admin decides; the layer ranks, routes and, in this future form, forecasts.</p>
    </div>
  );
}

/* --------------------------- Next release --------------------------- */
export function NextRelease({ kind }: { kind: 'inbox' | 'skills' }) {
  const info =
    kind === 'inbox'
      ? {
          icon: <Inbox size={18} />,
          title: 'Inbox',
          lead: 'An inbox agent that reads requests arriving by email and chat, turns each one into a request, and sends it through the same KB check, scoring and ranking.',
          points: ['Connect a support mailbox or chat channel', 'One request per message thread, linked back to the original', 'Same rubric, same ranking rules, same audit trail'],
        }
      : {
          icon: <Sparkles size={18} />,
          title: 'Skills',
          lead: 'Versioned knowledge-base “skills”: curated answer sets the team reviews and publishes, with a version history and the ability to roll back.',
          points: ['Draft, review and publish a skill like a release', 'See which requests each version deflected', 'Roll back a version that answers badly'],
        };
  return (
    <div className="card">
      <Empty icon={info.icon} title={`${info.title} · next release`}>
        {info.lead}
      </Empty>
      <div className="card-pad concept" style={{ paddingTop: 0, margin: '0 auto' }}>
        <ul>
          {info.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p className="subtle small">Not functional in this release. Nothing here sends or receives messages.</p>
      </div>
    </div>
  );
}

