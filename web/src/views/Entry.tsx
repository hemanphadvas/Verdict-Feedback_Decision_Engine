import { ArrowRight, Columns2, LayoutDashboard, LogIn, MessageSquare } from 'lucide-react';
import { useApp, safeGet, type Layout } from '../app/context';
import { Logo } from '../components/ui';

export function Entry() {
  const { go } = useApp();
  const last = safeGet('verdict.lastChoice') as Layout | null;

  const cards: { id: Layout; title: string; body: string; icon: typeof Columns2; cta: string; recommended?: boolean }[] = [
    {
      id: 'demo',
      title: 'Live demo',
      body: 'Customer portal and vendor console side by side. Submit a request on the left and watch it get checked against the help centre, scored and ranked on the right.',
      icon: Columns2,
      cta: 'Open the split view',
      recommended: true,
    },
    { id: 'portal', title: 'Customer portal', body: 'What a customer sees: submit a request, follow its status, search the help centre.', icon: MessageSquare, cta: 'Open portal' },
    { id: 'console', title: 'Vendor console', body: 'What the product team sees: ranked triage queue, why each request ranks where it does, alerts and evaluation.', icon: LayoutDashboard, cta: 'Open console' },
  ];

  return (
    <div className="entry">
      <div className="entry-inner">
        <div className="entry-head">
          <Logo />
          <h1>
            Verdict <span className="subtle" style={{ fontWeight: 500 }}>— Feedback Decision Engine</span>
          </h1>
        </div>
        <p className="entry-desc">Checks every customer request against your knowledge base, scores value, effort and risk, and ranks it for the team. People make the decision; Verdict shows its working.</p>
        <div className="entry-grid">
          {cards.map((c) => (
            <button key={c.id} className={`entry-card${c.recommended ? ' recommended' : ''}`} onClick={() => go(c.id)}>
              {last === c.id ? (
                <span className="badge badge-outline last-used">Last used</span>
              ) : c.recommended ? (
                <span className="badge badge-accent last-used">Recommended</span>
              ) : null}
              <span className="entry-icon" aria-hidden="true">
                <c.icon size={16} />
              </span>
              <h2>{c.title}</h2>
              <p>{c.body}</p>
              {c.recommended && (
                <span className="entry-preview" aria-hidden="true">
                  <span className="pv-pane">
                    <span className="pv-line" style={{ width: '70%' }} />
                    <span className="pv-line" />
                    <span className="pv-line acc" />
                  </span>
                  <ArrowRight size={14} className="pv-arrow" />
                  <span className="pv-pane">
                    <span className="pv-line acc" style={{ width: '30%' }} />
                    <span className="pv-line" />
                    <span className="pv-line" style={{ width: '85%' }} />
                  </span>
                </span>
              )}
              <span className="entry-cta">
                {c.cta} <ArrowRight size={14} />
              </span>
            </button>
          ))}
        </div>
        <div className="entry-meta">
          <span>No sign-in needed. Demo data is synthetic and stays in this browser.</span>
          <button className="link-btn row" style={{ gap: 5 }} onClick={() => go('live')}>
            <LogIn size={13} /> Sign in (invited accounts)
          </button>
        </div>
      </div>
    </div>
  );
}
