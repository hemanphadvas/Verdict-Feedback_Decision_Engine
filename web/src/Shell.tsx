import { Columns2, Command, GraduationCap, HelpCircle, Keyboard, LayoutDashboard, LogOut, MessageSquare, Moon, RotateCcw, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { safeGet, useApp } from './app/context';
import { CommandPalette } from './components/CommandPalette';
import { Tour } from './components/Tour';
import { Logo, ToastIcon } from './components/ui';
import { DetailSheet } from './views/console/Detail';
import { Console } from './views/console/Console';
import { Entry } from './views/Entry';
import { Portal } from './views/Portal';

function HelpMenu({ onSignOut }: { onSignOut?: () => void }) {
  const { startTour, setPaletteOpen, store, toast, liveRole } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="btn btn-ghost icon-btn" aria-label="Help" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} data-tour="help">
        <HelpCircle size={16} />
      </button>
      {open && (
        <div className="menu" role="menu">
          {liveRole === null && (
            <button role="menuitem" onClick={pick(startTour)}>
              <GraduationCap size={14} /> Restart guided tour
            </button>
          )}
          <button role="menuitem" onClick={pick(() => setPaletteOpen(true))}>
            <Command size={14} /> Command palette <span className="kbd" style={{ marginLeft: 'auto' }}>⌘K</span>
          </button>
          <button role="menuitem" onClick={pick(() => toast('Queue: j / k to move, Enter to open, Esc to close. Anywhere: ⌘K or Ctrl+K.', 'info'))}>
            <Keyboard size={14} /> Keyboard shortcuts
          </button>
          {store.reset && (
            <>
              <div className="menu-sep" />
              <button
                role="menuitem"
                onClick={pick(() => {
                  store.reset!();
                  toast('Demo reset to the seed data', 'info');
                })}
              >
                <RotateCcw size={14} /> Reset demo
              </button>
            </>
          )}
          {onSignOut && (
            <>
              <div className="menu-sep" />
              <button role="menuitem" onClick={pick(onSignOut)}>
                <LogOut size={14} /> Sign out
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function ModeBadge() {
  const { store } = useApp();
  return store.mode === 'demo' ? (
    <span className="mode-badge" title="Demo · synthetic data · stored in this browser" role="status">
      <span className="dot" aria-hidden="true" />
      <span className="mode-text">Demo · synthetic data · stored in this browser</span>
      <span className="sr-only">Demo mode</span>
    </span>
  ) : (
    <span className="mode-badge live" title="Live workspace · invite-only beta" role="status">
      <span className="dot" aria-hidden="true" />
      <span className="mode-text">Live workspace · invite-only beta</span>
      <span className="sr-only">Live mode</span>
    </span>
  );
}

export function TopBar({ onSignOut, right }: { onSignOut?: () => void; right?: ReactNode }) {
  const { layout, go, theme, toggleTheme, setPaletteOpen, store, liveRole } = useApp();
  return (
    <header className="topbar">
      <button className="brand" onClick={() => (liveRole ? undefined : go('entry'))} aria-label="Verdict home">
        <Logo />
        <span>Verdict</span>
        <span className="brand-sub">Feedback Decision Engine</span>
      </button>
      {liveRole === null && layout !== 'entry' && (
        <>
          <span className="topbar-divider" />
          <div className="seg layout-switch" role="group" aria-label="Layout">
            <button aria-pressed={layout === 'demo'} onClick={() => go('demo')}>
              <Columns2 size={13} /> Live demo
            </button>
            <button aria-pressed={layout === 'portal'} onClick={() => go('portal')}>
              <MessageSquare size={13} /> Customer portal
            </button>
            <button aria-pressed={layout === 'console'} onClick={() => go('console')}>
              <LayoutDashboard size={13} /> Vendor console
            </button>
          </div>
        </>
      )}
      <span className="topbar-spacer" />
      <ModeBadge />
      {store.reset && layout !== 'entry' && (
        <button className="btn btn-sm btn-ghost hide-mobile" onClick={() => store.reset!()} title="Reset demo to the seed data" aria-label="Reset demo">
          <RotateCcw size={13} />
          <span className="cmdk-label">Reset demo</span>
        </button>
      )}
      {right}
      <button className="cmdk-btn" onClick={() => setPaletteOpen(true)} aria-label="Open command palette">
        <span className="cmdk-label">Search</span>
        <span className="kbd">⌘K</span>
      </button>
      <button className="btn btn-ghost icon-btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>
      <HelpMenu onSignOut={onSignOut} />
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>Built by Heman Phadvas</span>
      <span className="row" style={{ gap: 14 }}>
        <span>Seed content is synthetic</span>
        <a href="/privacy.html">Privacy</a>
      </span>
    </footer>
  );
}

function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'} onClick={() => dismissToast(t.id)}>
          <ToastIcon kind={t.kind} />
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

function SplitDemo() {
  const { mobilePane, setMobilePane, snap, personaId } = useApp();
  const persona = snap.customers.find((c) => c.id === personaId);
  const pending = snap.pipeline && !snap.pipeline.finished;
  return (
    <div className="split">
      <div className="split-tabs">
        <div className="seg" role="tablist" aria-label="Demo side">
          <button role="tab" aria-selected={mobilePane === 'customer'} onClick={() => setMobilePane('customer')}>
            <MessageSquare size={13} /> Customer
          </button>
          <button role="tab" aria-selected={mobilePane === 'vendor'} onClick={() => setMobilePane('vendor')}>
            <LayoutDashboard size={13} /> Vendor {pending && <span className="dot" style={{ color: 'var(--accent)' }} aria-label="processing" />}
          </button>
        </div>
      </div>
      <section className={`pane${mobilePane === 'customer' ? ' mobile-active' : ''}`} aria-label="Customer portal">
        <div className="pane-label">
          Customer portal {persona && <span className="badge badge-outline">as {persona.name}</span>}
        </div>
        <div className="pane-body">
          <Portal compact />
        </div>
      </section>
      <section className={`pane${mobilePane === 'vendor' ? ' mobile-active' : ''}`} aria-label="Vendor console">
        <div className="pane-label">
          Vendor console <span className="badge badge-outline">product team</span>
        </div>
        <div className="pane-body">
          <Console />
        </div>
        <DetailSheet />
      </section>
    </div>
  );
}

export function Shell({ onSignOut, liveContent }: { onSignOut?: () => void; liveContent?: ReactNode }) {
  const { layout, startTour, liveRole } = useApp();

  // First visit to the split view starts the tour once.
  useEffect(() => {
    if (layout === 'demo' && liveRole === null && !safeGet('verdict.tourDone')) {
      const t = setTimeout(() => startTour(), 450);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  let body: ReactNode;
  if (liveContent) body = liveContent;
  else if (liveRole === 'vendor' || (liveRole === null && layout === 'console'))
    body = (
      <div className="full">
        <section className="pane" aria-label="Vendor console">
          <div className="pane-body">
            <Console />
          </div>
          <DetailSheet />
        </section>
      </div>
    );
  else if (liveRole === 'customer' || (liveRole === null && layout === 'portal'))
    body = (
      <div className="full">
        <section className="pane" aria-label="Customer portal">
          <div className="pane-body">
            <Portal />
          </div>
        </section>
      </div>
    );
  else if (layout === 'demo') body = <SplitDemo />;
  else body = <Entry />;

  return (
    <div className="app">
      <a href="#main" className="sr-only">
        Skip to content
      </a>
      <TopBar onSignOut={onSignOut} />
      <main className="main" id="main">
        {body}
      </main>
      <Footer />
      <CommandPalette />
      <Tour />
      <Toasts />
    </div>
  );
}
