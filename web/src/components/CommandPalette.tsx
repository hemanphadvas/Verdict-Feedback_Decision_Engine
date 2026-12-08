import { ArrowRight, Columns2, FileText, GraduationCap, Home, LayoutDashboard, MessageSquare, Moon, RotateCcw, Sun } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp, type ConsoleView, type PortalView } from '../app/context';

interface Cmd {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  keywords?: string;
  run: () => void;
}

export function CommandPalette() {
  const app = useApp();
  const { paletteOpen, setPaletteOpen, snap, go, layout, setConsoleView, setPortalView, openRequest, startTour, toggleTheme, theme, store, toast, liveRole } = app;
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, setPaletteOpen]);

  useEffect(() => {
    if (paletteOpen) {
      setQ('');
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [paletteOpen]);

  const cmds = useMemo<Cmd[]>(() => {
    const showConsole = (v: ConsoleView) => () => {
      if (liveRole === 'customer') return;
      if (layout !== 'demo' && layout !== 'console' && liveRole === null) go('console', v);
      setConsoleView(v);
      app.setMobilePane('vendor');
    };
    const showPortal = (v: PortalView) => () => {
      if (liveRole === 'vendor') return;
      if (layout !== 'demo' && layout !== 'portal' && liveRole === null) go('portal', v);
      setPortalView(v);
      app.setMobilePane('customer');
    };
    const list: Cmd[] = [];
    if (liveRole === null) {
      list.push(
        { id: 'v-demo', group: 'Views', label: 'Live demo (split view)', icon: <Columns2 size={15} />, run: () => go('demo') },
        { id: 'v-entry', group: 'Views', label: 'Start screen', icon: <Home size={15} />, run: () => go('entry') },
      );
    }
    if (liveRole !== 'customer') {
      (
        [
          ['overview', 'Console · Overview'],
          ['queue', 'Console · Triage queue'],
          ['alerts', 'Console · Alerts'],
          ['customers', 'Console · Customers'],
          ['kb', 'Console · Knowledge base'],
          ['evaluation', 'Console · Evaluation'],
          ['layer2', 'Console · Layer 2 concept'],
        ] as [ConsoleView, string][]
      ).forEach(([v, label]) => list.push({ id: `c-${v}`, group: 'Views', label, icon: <LayoutDashboard size={15} />, run: showConsole(v) }));
    }
    if (liveRole !== 'vendor') {
      (
        [
          ['home', 'Portal · Home'],
          ['submit', 'Portal · Submit a request'],
          ['requests', 'Portal · My requests'],
          ['help', 'Portal · Help centre'],
        ] as [PortalView, string][]
      ).forEach(([v, label]) => list.push({ id: `p-${v}`, group: 'Views', label, icon: <MessageSquare size={15} />, run: showPortal(v) }));
    }
    list.push({ id: 'a-theme', group: 'Actions', label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`, icon: theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />, keywords: 'theme dark light', run: toggleTheme });
    if (liveRole === null) list.push({ id: 'a-tour', group: 'Actions', label: 'Restart the guided tour', icon: <GraduationCap size={15} />, keywords: 'help tour', run: startTour });
    if (store.reset)
      list.push({
        id: 'a-reset',
        group: 'Actions',
        label: 'Reset demo data',
        icon: <RotateCcw size={15} />,
        keywords: 'clear',
        run: () => {
          store.reset!();
          toast('Demo reset to the seed data', 'info');
        },
      });
    if (liveRole !== 'customer') {
      const ordered = snap.requests.slice().sort((a, b) => (snap.ranks[a.id] ?? 999) - (snap.ranks[b.id] ?? 999));
      for (const r of ordered)
        list.push({
          id: `r-${r.id}`,
          group: 'Requests',
          label: r.subject,
          hint: snap.ranks[r.id] ? `#${snap.ranks[r.id]}` : r.status,
          icon: <FileText size={15} />,
          keywords: r.id,
          run: () => {
            if (layout !== 'demo' && layout !== 'console' && liveRole === null) go('console', 'queue');
            setConsoleView('queue');
            openRequest(r.id);
          },
        });
    }
    return list;
  }, [snap, layout, theme, store, liveRole, go, setConsoleView, setPortalView, openRequest, startTour, toggleTheme, toast, app]);

  const filtered = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const res = cmds.filter((c) => terms.every((t) => `${c.label} ${c.keywords ?? ''} ${c.group}`.toLowerCase().includes(t)));
    return q ? res : res.filter((c) => c.group !== 'Requests' || res.indexOf(c) < 40);
  }, [cmds, q]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  if (!paletteOpen) return null;
  const run = (c: Cmd | undefined) => {
    if (!c) return;
    setPaletteOpen(false);
    c.run();
  };

  let lastGroup = '';
  return (
    <div className="cmdk-overlay" onMouseDown={(e) => e.target === e.currentTarget && setPaletteOpen(false)}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command palette">
        <input
          ref={inputRef}
          className="cmdk-input"
          placeholder="Jump to a request, view or action…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          role="combobox"
          aria-expanded="true"
          aria-controls="cmdk-list"
          aria-activedescendant={filtered[sel] ? `cmdk-${filtered[sel]!.id}` : undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSel((s) => Math.min(filtered.length - 1, s + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSel((s) => Math.max(0, s - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              run(filtered[sel]);
            } else if (e.key === 'Escape') {
              setPaletteOpen(false);
            }
          }}
        />
        <div className="cmdk-list" id="cmdk-list" role="listbox" ref={listRef}>
          {filtered.length === 0 && <div className="empty small">No matches</div>}
          {filtered.map((c, i) => {
            const head = c.group !== lastGroup ? <div className="cmdk-group">{c.group}</div> : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {head}
                <button id={`cmdk-${c.id}`} data-i={i} role="option" aria-selected={i === sel} className="cmdk-item" onMouseMove={() => setSel(i)} onClick={() => run(c)}>
                  {c.icon}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.label}</span>
                  {c.group === 'Requests' && <span className="mono small">{c.keywords}</span>}
                  <span className="hint mono">{c.hint ?? <ArrowRight size={13} />}</span>
                </button>
              </div>
            );
          })}
        </div>
        <div className="cmdk-foot">
          <span>
            <span className="kbd">↑</span> <span className="kbd">↓</span> navigate
          </span>
          <span>
            <span className="kbd">↵</span> select
          </span>
          <span>
            <span className="kbd">esc</span> close
          </span>
        </div>
      </div>
    </div>
  );
}
