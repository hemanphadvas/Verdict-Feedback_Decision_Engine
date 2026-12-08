import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { DataStore, Snapshot } from '../types';

export type Layout = 'entry' | 'demo' | 'portal' | 'console' | 'live';
export type ConsoleView = 'overview' | 'queue' | 'alerts' | 'customers' | 'kb' | 'evaluation' | 'layer2' | 'inbox' | 'skills';
export type PortalView = 'home' | 'submit' | 'requests' | 'help';
export type Theme = 'light' | 'dark';

export const CONSOLE_VIEWS: ConsoleView[] = ['overview', 'queue', 'alerts', 'customers', 'kb', 'evaluation', 'layer2', 'inbox', 'skills'];
export const PORTAL_VIEWS: PortalView[] = ['home', 'submit', 'requests', 'help'];

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function safeSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

interface Route {
  layout: Layout;
  view?: string;
}

function parseHash(): Route {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'demo') return { layout: 'demo' };
  if (a === 'portal') return { layout: 'portal', view: b };
  if (a === 'console') return { layout: 'console', view: b };
  if (a === 'live') return { layout: 'live', view: b };
  return { layout: 'entry' };
}

interface AppCtx {
  store: DataStore;
  snap: Snapshot;
  layout: Layout;
  go: (layout: Layout, view?: string) => void;
  consoleView: ConsoleView;
  setConsoleView: (v: ConsoleView) => void;
  portalView: PortalView;
  setPortalView: (v: PortalView) => void;
  personaId: string;
  setPersonaId: (id: string) => void;
  selectedId: string | null;
  openRequest: (id: string) => void;
  closeRequest: () => void;
  theme: Theme;
  toggleTheme: () => void;
  toasts: Toast[];
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  tourStep: number | null;
  startTour: () => void;
  setTourStep: (n: number | null) => void;
  paletteOpen: boolean;
  setPaletteOpen: (b: boolean) => void;
  mobilePane: 'customer' | 'vendor';
  setMobilePane: (p: 'customer' | 'vendor') => void;
  /** Live-mode identity (null in Demo). */
  liveRole: 'vendor' | 'customer' | null;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export function AppProvider({ store, children, liveRole = null, fixedPersonaId }: { store: DataStore; children: ReactNode; liveRole?: 'vendor' | 'customer' | null; fixedPersonaId?: string | null }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [route, setRoute] = useState<Route>(parseHash);
  const [consoleView, setConsoleViewState] = useState<ConsoleView>(() => {
    const r = parseHash();
    return r.layout === 'console' && CONSOLE_VIEWS.includes(r.view as ConsoleView) ? (r.view as ConsoleView) : 'queue';
  });
  const [portalView, setPortalViewState] = useState<PortalView>(() => {
    const r = parseHash();
    return r.layout === 'portal' && PORTAL_VIEWS.includes(r.view as PortalView) ? (r.view as PortalView) : 'home';
  });
  const [personaIdState, setPersonaIdState] = useState<string>(() => safeGet('verdict.persona') || 'cust_01');
  const personaId = fixedPersonaId || personaIdState;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'customer' | 'vendor'>('customer');
  const toastId = useRef(0);

  useEffect(() => {
    const onHash = () => {
      const r = parseHash();
      setRoute(r);
      if (r.layout === 'console' && CONSOLE_VIEWS.includes(r.view as ConsoleView)) setConsoleViewState(r.view as ConsoleView);
      if (r.layout === 'portal' && PORTAL_VIEWS.includes(r.view as PortalView)) setPortalViewState(r.view as PortalView);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((layout: Layout, view?: string) => {
    const hash = layout === 'entry' ? '#/' : `#/${layout}${view ? `/${view}` : ''}`;
    if (location.hash !== hash) location.hash = hash;
    setRoute({ layout, view });
    if (layout === 'demo' || layout === 'portal' || layout === 'console') safeSet('verdict.lastChoice', layout);
  }, []);

  const setConsoleView = useCallback(
    (v: ConsoleView) => {
      setConsoleViewState(v);
      if (route.layout === 'console') {
        const hash = `#/console/${v}`;
        if (location.hash !== hash) history.replaceState(null, '', hash);
      }
    },
    [route.layout],
  );
  const setPortalView = useCallback(
    (v: PortalView) => {
      setPortalViewState(v);
      if (route.layout === 'portal') {
        const hash = `#/portal/${v}`;
        if (location.hash !== hash) history.replaceState(null, '', hash);
      }
    },
    [route.layout],
  );
  const setPersonaId = useCallback((id: string) => {
    setPersonaIdState(id);
    safeSet('verdict.persona', id);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const n: Theme = t === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', n);
      safeSet('verdict.theme', n);
      return n;
    });
  }, []);

  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const toast = useCallback(
    (text: string, kind: Toast['kind'] = 'info') => {
      const id = ++toastId.current;
      setToasts((ts) => [...ts.slice(-3), { id, kind, text }]);
      setTimeout(() => dismissToast(id), kind === 'error' ? 6500 : 3800);
    },
    [dismissToast],
  );

  const startTour = useCallback(() => {
    if (route.layout !== 'demo') {
      go('demo');
    }
    setSelectedId(null);
    setMobilePane('customer');
    setTimeout(() => setTourStep(0), 60);
  }, [route.layout, go]);

  const openRequest = useCallback(
    (id: string) => {
      setSelectedId(id);
      if (route.layout === 'demo') setMobilePane('vendor');
    },
    [route.layout],
  );
  const closeRequest = useCallback(() => setSelectedId(null), []);

  const value = useMemo<AppCtx>(
    () => ({
      store,
      snap,
      layout: route.layout,
      go,
      consoleView,
      setConsoleView,
      portalView,
      setPortalView,
      personaId,
      setPersonaId,
      selectedId,
      openRequest,
      closeRequest,
      theme,
      toggleTheme,
      toasts,
      toast,
      dismissToast,
      tourStep,
      startTour,
      setTourStep,
      paletteOpen,
      setPaletteOpen,
      mobilePane,
      setMobilePane,
      liveRole,
    }),
    [store, snap, route.layout, go, consoleView, setConsoleView, portalView, setPortalView, personaId, setPersonaId, selectedId, openRequest, closeRequest, theme, toggleTheme, toasts, toast, dismissToast, tourStep, startTour, paletteOpen, mobilePane, liveRole],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
