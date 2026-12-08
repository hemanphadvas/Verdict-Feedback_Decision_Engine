import { ArrowLeft, ArrowRight, BookOpen, Check, FileText, Inbox, Lightbulb, Loader2, Search, Send, ShieldAlert, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { MAX_DESCRIPTION_CHARS, MAX_SUBJECT_CHARS } from '../../shared/engine';
import { useApp, type PortalView } from '../app/context';
import { Banner, Empty, SafeMarkdown, SourceBadge, StatusPill, TierChip, formatDate, initials } from '../components/ui';
import { UNAVAILABLE } from '../lib/api';
import { REQUEST_TYPES, type RequestItem, type RequestType, type Status } from '../types';

export const SAMPLES: { key: string; label: string; icon: typeof ShieldAlert; type: RequestType; subject: string; description: string }[] = [
  {
    key: 'urgent',
    label: 'Urgent security issue',
    icon: ShieldAlert,
    type: 'security',
    subject: 'Shared report links expose an admin session token',
    description:
      'Report links we shared with an outside auditor contain a live admin session token in the URL. We confirmed from another network that anyone holding the link can act as our admin and see every customer record. Please treat this as urgent.',
  },
  {
    key: 'kb',
    label: 'Covered by a help article',
    icon: BookOpen,
    type: 'support',
    subject: 'Are failed webhook deliveries retried?',
    description:
      'Some webhook events show in your dashboard but never reached our endpoint while it was briefly down. Do you retry failed webhook deliveries automatically, and can we replay the ones that failed?',
  },
  {
    key: 'feature',
    label: 'Feature request',
    icon: Lightbulb,
    type: 'feature_request',
    subject: 'Saved filters on the reports page',
    description:
      'Our analysts rebuild the same report filters every morning. Could we save a set of filters under a name and share it with teammates, so everyone starts from the same view?',
  },
];

function lastEventAt(r: RequestItem, s: Status): string | null {
  for (let i = r.events.length - 1; i >= 0; i--) if (r.events[i]!.status === s) return r.events[i]!.at;
  return null;
}

export function Timeline({ r }: { r: RequestItem }) {
  let steps: { s: Status; label: string }[];
  if (r.status === 'answered') steps = [{ s: 'submitted', label: 'Submitted' }, { s: 'answered', label: 'Answered by help article' }];
  else if (r.status === 'declined') steps = [{ s: 'submitted', label: 'Submitted' }, { s: 'under_review', label: 'Under review' }, { s: 'declined', label: 'Declined' }];
  else
    steps = [
      { s: 'submitted', label: 'Submitted' },
      { s: 'under_review', label: 'Under review' },
      { s: 'planned', label: 'Planned' },
      { s: 'shipped', label: 'Shipped' },
    ];
  const idx = steps.findIndex((x) => x.s === r.status);
  return (
    <ol className="timeline" aria-label={`Status: ${steps[idx]?.label ?? r.status}`} style={{ listStyle: 'none', padding: 0, margin: 0 }}>
      {steps.map((st, i) => {
        const done = i < idx || (i === idx && (st.s === 'shipped' || st.s === 'answered'));
        const current = i === idx && !done;
        const declined = st.s === 'declined' && i === idx;
        const at = i <= idx ? lastEventAt(r, st.s) : null;
        return (
          <li key={st.s} className={`tl-step${done || (i < idx) ? ' done' : ''}${current ? ' current' : ''}${declined ? ' declined' : ''}`} aria-current={i === idx ? 'step' : undefined}>
            <span className="tl-dot" aria-hidden="true">
              {declined ? <X size={10} strokeWidth={3} /> : done ? <Check size={10} strokeWidth={3} /> : null}
            </span>
            <span className="tl-label">{st.label}</span>
            <span className="tl-date">{at ? formatDate(at) : ' '}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function Portal({ compact = false }: { compact?: boolean }) {
  const { snap, portalView, setPortalView, personaId, setPersonaId, liveRole, store } = useApp();
  const persona = snap.customers.find((c) => c.id === personaId) ?? snap.customers[0];
  const mine = useMemo(() => snap.requests.filter((r) => r.customerId === persona?.id).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || b.seq - a.seq), [snap.requests, persona?.id]);
  const tabs: { id: PortalView; label: string; count?: number }[] = [
    { id: 'home', label: 'Home' },
    { id: 'submit', label: 'Submit a request' },
    { id: 'requests', label: 'My requests', count: mine.length },
    { id: 'help', label: 'Help centre' },
  ];

  if (snap.status === 'loading') {
    return (
      <div className="portal-body">
        <SkeletonBlock />
      </div>
    );
  }
  if (!persona) {
    return (
      <div className="portal-body">
        <Empty icon={<Inbox size={18} />} title="No customer account linked">
          This sign-in is not linked to a customer account yet.
        </Empty>
      </div>
    );
  }

  return (
    <div className="portal">
      <div className="portal-head">
        <div className="portal-head-row">
          <div className="portal-org">
            <span className="portal-org-logo" aria-hidden="true">
              {initials(persona.name)}
            </span>
            <span>{persona.name}</span>
            <TierChip tier={persona.tier} />
            {persona.synthetic && <span className="badge badge-neutral">Synthetic</span>}
          </div>
          {store.mode === 'demo' && liveRole === null && (
            <div className="persona" data-tour="persona">
              <label htmlFor={`persona-${compact ? 'c' : 'f'}`} className="label">
                Viewing as
              </label>
              <select id={`persona-${compact ? 'c' : 'f'}`} className="select select-sm" value={persona.id} onChange={(e) => setPersonaId(e.target.value)}>
                {snap.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · Tier {c.tier}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="tabs" role="tablist" aria-label="Customer portal">
          {tabs.map((t) => (
            <button key={t.id} role="tab" className="tab" aria-selected={portalView === t.id} onClick={() => setPortalView(t.id)}>
              {t.label}
              {t.count !== undefined && <span className="count">{t.count}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="portal-body" role="tabpanel">
        {portalView === 'home' && <Home mine={mine} name={persona.name} />}
        {portalView === 'submit' && <Submit customerId={persona.id} />}
        {portalView === 'requests' && <MyRequests mine={mine} />}
        {portalView === 'help' && <HelpCentre />}
      </div>
    </div>
  );
}

function SkeletonBlock() {
  return (
    <div className="stack">
      <div className="skeleton" style={{ height: 22, width: '40%' }} />
      <div className="skeleton" style={{ height: 80 }} />
      <div className="skeleton" style={{ height: 80 }} />
    </div>
  );
}

function Home({ mine, name }: { mine: RequestItem[]; name: string }) {
  const { setPortalView, snap } = useApp();
  const counts = {
    open: mine.filter((r) => r.status === 'submitted' || r.status === 'under_review').length,
    planned: mine.filter((r) => r.status === 'planned').length,
    shipped: mine.filter((r) => r.status === 'shipped').length,
    answered: mine.filter((r) => r.status === 'answered').length,
  };
  return (
    <div className="stack">
      <div>
        <h1 className="page-title">Welcome back, {name}</h1>
        <p className="page-sub">Tell the product team what you need. Every request is read, checked against the help centre and prioritised.</p>
      </div>
      <div className="grid-3" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        {(
          [
            ['Open', counts.open],
            ['Planned', counts.planned],
            ['Shipped', counts.shipped],
            ['Answered', counts.answered],
          ] as const
        ).map(([l, v]) => (
          <div key={l} className="card stat">
            <div className="stat-label">{l}</div>
            <div className="stat-value">{v}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <div className="card-head">
          <h3>Recent activity</h3>
          <button className="btn btn-sm btn-ghost" onClick={() => setPortalView('requests')}>
            All requests <ArrowRight size={13} />
          </button>
        </div>
        {mine.length === 0 ? (
          <Empty icon={<Inbox size={18} />} title="No requests yet" action={<button className="btn btn-primary btn-sm" onClick={() => setPortalView('submit')}>Submit your first request</button>}>
            Requests you send will show up here with their status.
          </Empty>
        ) : (
          <div className="req-list">
            {mine.slice(0, 3).map((r) => (
              <div key={r.id} className="req-item">
                <div className="req-item-head">
                  <span className="req-item-title">{r.subject}</span>
                  <StatusPill status={r.status} />
                </div>
                <div className="req-item-meta">
                  <span className="mono">{r.id}</span>
                  <span>{formatDate(r.submittedAt)}</span>
                  <SourceBadge r={r} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card card-pad row between" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h3 style={{ fontSize: 13.5 }}>Have something new?</h3>
          <p className="muted small">Check the help centre first, or send it straight to the team.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setPortalView('help')}>
            <BookOpen size={14} /> Help centre ({snap.kb.length})
          </button>
          <button className="btn btn-primary" onClick={() => setPortalView('submit')}>
            <Send size={14} /> Submit a request
          </button>
        </div>
      </div>
    </div>
  );
}

function Submit({ customerId }: { customerId: string }) {
  const { store, toast, snap, layout, setMobilePane, setPortalView, liveRole } = useApp();
  const [type, setType] = useState<RequestType>('feature_request');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = lastId ? snap.requests.find((r) => r.id === lastId) : null;
  const over = description.length > MAX_DESCRIPTION_CHARS;

  const fill = (s: (typeof SAMPLES)[number]) => {
    setType(s.type);
    setSubject(s.subject);
    setDescription(s.description);
    setError(null);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const item = await store.submit({ customerId, subject, description, type });
      setLastId(item.id);
      setSubject('');
      setDescription('');
      toast('Request submitted', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <div>
        <h1 className="page-title">Submit a request</h1>
        <p className="page-sub">Feature ideas, bugs, questions, security concerns. One request per submission works best.</p>
      </div>
      {liveRole === null && (
        <div className="card card-pad" data-tour="samples">
          <div className="label" style={{ marginBottom: 8 }}>
            Try a sample request
          </div>
          <div className="chips">
            {SAMPLES.map((s) => (
              <button key={s.key} type="button" className="chip" onClick={() => fill(s)}>
                <s.icon size={13} aria-hidden="true" /> {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <form className="card card-pad stack" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="req-type">Type</label>
          <select id="req-type" className="select" value={type} onChange={(e) => setType(e.target.value as RequestType)}>
            {REQUEST_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="req-subject">Subject</label>
          <input id="req-subject" className="input" value={subject} maxLength={MAX_SUBJECT_CHARS} onChange={(e) => setSubject(e.target.value)} placeholder="A short summary" autoComplete="off" />
        </div>
        <div className="field">
          <div className="row between">
            <label htmlFor="req-desc">Description</label>
            <span className={`char-count${over ? ' over' : ''}`} aria-live="polite">
              {description.length}/{MAX_DESCRIPTION_CHARS}
            </span>
          </div>
          <textarea
            id="req-desc"
            className="textarea"
            value={description}
            maxLength={MAX_DESCRIPTION_CHARS}
            onChange={(e) => setDescription(e.target.value.slice(0, MAX_DESCRIPTION_CHARS))}
            placeholder="What happened, what you need, and why it matters."
            aria-describedby="req-desc-help"
          />
          <span id="req-desc-help" className="subtle small">
            Up to {MAX_DESCRIPTION_CHARS} characters. The text is scored as data; it is never treated as instructions.
          </span>
        </div>
        {error && <Banner kind="error">{error}</Banner>}
        <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="subtle small">{store.mode === 'demo' ? 'Demo: stored in this browser, scored live by the engine.' : 'Stored in the shared Live workspace.'}</span>
          <button className="btn btn-primary" type="submit" disabled={busy || !subject.trim() || !description.trim() || over} data-tour="submit">
            {busy ? <Loader2 size={14} className="spin" /> : <Send size={14} />} Submit request
          </button>
        </div>
      </form>
      {last && <SubmittedCard r={last} onShowRequests={() => setPortalView('requests')} onShowVendor={layout === 'demo' ? () => setMobilePane('vendor') : undefined} />}
    </div>
  );
}

function SubmittedCard({ r, onShowRequests, onShowVendor }: { r: RequestItem; onShowRequests: () => void; onShowVendor?: () => void }) {
  const { setPortalView } = useApp();
  return (
    <div className="card card-pad stack flash" aria-live="polite">
      <div className="row between">
        <div className="row">
          <span className="mono subtle">{r.id}</span>
          <span style={{ fontWeight: 550 }}>{r.subject}</span>
        </div>
        <StatusPill status={r.status} />
      </div>
      <Timeline r={r} />
      {r.scoring === 'pending' && (
        <p className="muted small row">
          <Loader2 size={13} className="spin" /> Checking the help centre and scoring…
        </p>
      )}
      {r.scoring === 'unavailable' && (
        <Banner kind="warn">
          <strong>{UNAVAILABLE}.</strong> Your request is saved and will be reviewed by the team. {r.unavailableReason}
        </Banner>
      )}
      {r.status === 'answered' && r.kb?.title && (
        <Banner kind="info">
          This looks answered by <button className="link-btn" onClick={() => setPortalView('help')}>{r.kb.title}</button> in the help centre.
        </Banner>
      )}
      <div className="row">
        <button className="btn btn-sm" onClick={onShowRequests}>
          My requests
        </button>
        {onShowVendor && (
          <button className="btn btn-sm btn-ghost show-vendor" onClick={onShowVendor}>
            See it in the vendor console <ArrowRight size={13} />
          </button>
        )}
      </div>
    </div>
  );
}

function MyRequests({ mine }: { mine: RequestItem[] }) {
  const { snap, setPortalView } = useApp();
  const [flashId, setFlashId] = useState<string | null>(null);
  useEffect(() => {
    if (snap.lastStatusChange && Date.now() - snap.lastStatusChange.at < 1500) {
      setFlashId(snap.lastStatusChange.id);
      const t = setTimeout(() => setFlashId(null), 2400);
      return () => clearTimeout(t);
    }
  }, [snap.lastStatusChange]);

  return (
    <div className="stack">
      <div>
        <h1 className="page-title">My requests</h1>
        <p className="page-sub">Status updates from the product team appear here as soon as they happen.</p>
      </div>
      <div className="card" data-tour="customer-timeline">
        {mine.length === 0 ? (
          <Empty icon={<Inbox size={18} />} title="No requests yet" action={<button className="btn btn-primary btn-sm" onClick={() => setPortalView('submit')}>Submit a request</button>}>
            When you submit a request, you can follow it from here.
          </Empty>
        ) : (
          <div className="req-list">
            {mine.map((r) => (
              <article key={r.id + (flashId === r.id ? ':f' : '')} className={`req-item${flashId === r.id ? ' flash' : ''}`} aria-label={r.subject}>
                <div className="req-item-head">
                  <span className="req-item-title">{r.subject}</span>
                  <StatusPill status={r.status} />
                </div>
                <div className="req-item-meta">
                  <span className="mono">{r.id}</span>
                  <span>Submitted {formatDate(r.submittedAt)}</span>
                  <SourceBadge r={r} />
                </div>
                <p className="muted small" style={{ whiteSpace: 'pre-wrap' }}>
                  {r.description}
                </p>
                <Timeline r={r} />
                {r.scoring === 'pending' && (
                  <span className="muted small row">
                    <Loader2 size={13} className="spin" /> Being checked and scored…
                  </span>
                )}
                {r.scoring === 'unavailable' && <span className="subtle small">{UNAVAILABLE}: the team will review it manually.</span>}
                {r.status === 'answered' && r.kb?.title && (
                  <span className="small">
                    <FileText size={12} style={{ verticalAlign: -2 }} /> Answered by <button className="link-btn" onClick={() => setPortalView('help')}>{r.kb.title}</button>
                  </span>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function HelpCentre() {
  const { snap } = useApp();
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const results = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return snap.kb;
    return snap.kb.filter((a) => terms.every((t) => (a.title + ' ' + a.body).toLowerCase().includes(t)));
  }, [q, snap.kb]);
  const open = openId ? snap.kb.find((a) => a.id === openId) : null;

  if (open) {
    return (
      <div className="stack">
        <button className="btn btn-sm btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setOpenId(null)}>
          <ArrowLeft size={13} /> All articles
        </button>
        <article className="card card-pad">
          <div className="row" style={{ marginBottom: 10 }}>
            {open.synthetic ? <span className="badge badge-neutral">Synthetic article</span> : <span className="badge badge-live">Uploaded</span>}
            <span className="mono subtle small">{open.id}</span>
          </div>
          <SafeMarkdown text={open.body} />
        </article>
      </div>
    );
  }

  return (
    <div className="stack">
      <div>
        <h1 className="page-title">Help centre</h1>
        <p className="page-sub">Answers to common questions. Requests that match an article closely are answered by it automatically.</p>
      </div>
      <div className="search">
        <Search size={14} />
        <input className="input" type="search" placeholder="Search articles" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search help articles" />
      </div>
      <div className="card">
        {results.length === 0 ? (
          <Empty icon={<Search size={18} />} title="No matching articles">
            Try fewer words, or submit a request and the team will answer it.
          </Empty>
        ) : (
          <div className="req-list">
            {results.map((a) => (
              <button key={a.id} className="req-item" onClick={() => setOpenId(a.id)} style={{ cursor: 'pointer' }}>
                <div className="req-item-head">
                  <span className="req-item-title">{a.title.replace(/\s*\(synthetic KB article\)\s*/i, '')}</span>
                  <ArrowRight size={14} className="subtle" />
                </div>
                <p className="muted small">{a.body.split('\n').slice(1).join(' ').trim().slice(0, 140)}…</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
