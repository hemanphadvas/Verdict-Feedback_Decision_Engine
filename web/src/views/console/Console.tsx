import { AlertTriangle, BookOpen, FlaskConical, Inbox, Layers, LayoutDashboard, ListOrdered, Sparkles, Users } from 'lucide-react';
import { isUrgent } from '../../../shared/engine';
import { useApp, type ConsoleView } from '../../app/context';
import { Banner, SkeletonRows } from '../../components/ui';
import { Overview } from './Overview';
import { Pipeline } from './Pipeline';
import { Queue } from './Queue';
import { Alerts, Customers, Evaluation, KnowledgeBase, Layer2, NextRelease } from './Sections';

interface NavDef {
  id: ConsoleView;
  label: string;
  icon: typeof Inbox;
  group: 'work' | 'insight' | 'next';
  sub: string;
}

const NAV: NavDef[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'work', sub: 'Volume, urgency and where the requests sit on value and effort.' },
  { id: 'queue', label: 'Triage queue', icon: ListOrdered, group: 'work', sub: 'Ranked by the engine. Urgent (risk 9+) is pinned. Open a row to see exactly why it ranks there.' },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle, group: 'work', sub: 'Requests scored risk 9 or higher, with the model’s reasoning.' },
  { id: 'customers', label: 'Customers', icon: Users, group: 'work', sub: 'Accounts, their tier and their requests.' },
  { id: 'kb', label: 'Knowledge base', icon: BookOpen, group: 'work', sub: 'Articles every new request is checked against before it is scored.' },
  { id: 'evaluation', label: 'Evaluation', icon: FlaskConical, group: 'insight', sub: 'The engine’s ranking against the reference ranking, with caveats.' },
  { id: 'layer2', label: 'Layer 2', icon: Layers, group: 'insight', sub: 'Concept only.' },
  { id: 'inbox', label: 'Inbox', icon: Inbox, group: 'next', sub: 'Coming in the next release.' },
  { id: 'skills', label: 'Skills', icon: Sparkles, group: 'next', sub: 'Coming in the next release.' },
];

export function Console() {
  const { consoleView, setConsoleView, snap } = useApp();
  const urgent = snap.requests.filter((r) => r.scoring === 'scored' && isUrgent(r)).length;
  const def = NAV.find((n) => n.id === consoleView) ?? NAV[1]!;

  const item = (n: NavDef) => (
    <button key={n.id} className="nav-item" aria-current={consoleView === n.id ? 'page' : undefined} onClick={() => setConsoleView(n.id)} title={n.label}>
      <n.icon size={15} aria-hidden="true" />
      <span className="nav-text">{n.label}</span>
      {n.id === 'queue' && <span className="nav-count">{Object.keys(snap.ranks).length}</span>}
      {n.id === 'alerts' && urgent > 0 && <span className="nav-count crit">{urgent}</span>}
      {n.group === 'next' && <span className="badge badge-next">Next release</span>}
    </button>
  );

  return (
    <div className="console">
      <nav className="sidebar" aria-label="Vendor console">
        {NAV.filter((n) => n.group === 'work').map(item)}
        <div className="sidebar-group">Insight</div>
        {NAV.filter((n) => n.group === 'insight').map(item)}
        <div className="sidebar-group">Next release</div>
        {NAV.filter((n) => n.group === 'next').map(item)}
      </nav>
      <div className="console-main">
        <nav className="mobile-nav" aria-label="Vendor console sections">
          {NAV.map(item)}
        </nav>
        <div className="console-head">
          <div>
            <h2 className="row" style={{ gap: 8 }}>
              {def.label}
              {def.group === 'next' && <span className="badge badge-next">Next release</span>}
              {def.id === 'layer2' && <span className="badge badge-next">Designed, not built</span>}
            </h2>
            <p className="page-sub">{def.sub}</p>
          </div>
        </div>
        <Pipeline />
        <div className="console-body">
          {snap.status === 'loading' ? (
            <div className="card card-pad">
              <SkeletonRows rows={8} />
            </div>
          ) : snap.status === 'error' ? (
            <Banner kind="error">{snap.error ?? 'Could not load the workspace.'}</Banner>
          ) : (
            <>
              {consoleView === 'overview' && <Overview />}
              {consoleView === 'queue' && <Queue />}
              {consoleView === 'alerts' && <Alerts />}
              {consoleView === 'customers' && <Customers />}
              {consoleView === 'kb' && <KnowledgeBase />}
              {consoleView === 'evaluation' && <Evaluation />}
              {consoleView === 'layer2' && <Layer2 />}
              {consoleView === 'inbox' && <NextRelease kind="inbox" />}
              {consoleView === 'skills' && <NextRelease kind="skills" />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
