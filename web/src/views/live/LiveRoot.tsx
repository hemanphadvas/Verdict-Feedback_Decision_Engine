import type { SupabaseClient } from '@supabase/supabase-js';
import { ArrowLeft, Loader2, Lock, LogIn, LogOut, ServerOff } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppProvider } from '../../app/context';
import { Logo } from '../../components/ui';
import { fetchConfig } from '../../lib/api';
import { Footer, Shell } from '../../Shell';
import { LiveStore } from '../../store/live';

type State =
  | { k: 'loading' }
  | { k: 'not-configured'; detail?: string }
  | { k: 'signed-out' }
  | { k: 'checking' }
  | { k: 'none'; email: string | null }
  | { k: 'error'; message: string }
  | { k: 'ready'; role: 'vendor' | 'customer'; customerId: string | null; email: string | null };

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo />
          <span>Verdict</span>
          <span className="brand-sub">Feedback Decision Engine</span>
        </a>
        <span className="topbar-spacer" />
        <span className="mode-badge live">
          <span className="dot" aria-hidden="true" />
          <span className="mode-text">Live workspace · invite-only beta</span>
        </span>
      </header>
      <main className="main center-state" id="main">
        <div className="card card-pad center-card stack">{children}</div>
      </main>
      <Footer />
    </div>
  );
}

const backToDemo = (
  <a className="btn btn-primary" href="#/demo">
    <ArrowLeft size={14} /> Try the Live demo instead
  </a>
);

export function LiveRoot() {
  const [state, setState] = useState<State>({ k: 'loading' });
  const [sb, setSb] = useState<SupabaseClient | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let cfg;
      try {
        cfg = await fetchConfig();
      } catch (e) {
        if (!cancelled) setState({ k: 'not-configured', detail: (e as Error).message });
        return;
      }
      if (!cfg.live || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
        if (!cancelled) setState({ k: 'not-configured' });
        return;
      }
      const { createClient } = await import('@supabase/supabase-js');
      const client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
      });
      if (cancelled) return;
      setSb(client);
      const check = async () => {
        const { data } = await client.auth.getSession();
        if (!data.session) {
          setState({ k: 'signed-out' });
          return;
        }
        if (location.search.includes('live=1')) history.replaceState(null, '', `${location.pathname}#/live`);
        setState({ k: 'checking' });
        const { data: who, error } = await client.rpc('claim_workspace_access');
        if (error) {
          setState({ k: 'error', message: error.message });
          return;
        }
        const row = (Array.isArray(who) ? who[0] : who) as { role: string; customer_id: string | null; email: string | null } | undefined;
        if (row?.role === 'vendor' || row?.role === 'customer') setState({ k: 'ready', role: row.role, customerId: row.customer_id, email: row.email });
        else setState({ k: 'none', email: row?.email ?? data.session.user.email ?? null });
      };
      client.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void check();
      });
      await check();
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = async () => {
    if (!sb) return;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/?live=1` } });
    if (error) setState({ k: 'error', message: error.message });
  };
  const signOut = async () => {
    await sb?.auth.signOut();
    location.hash = '#/';
  };

  const store = useMemo(() => (sb && state.k === 'ready' ? new LiveStore(sb, state.role) : null), [sb, state.k === 'ready' ? state.role : null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => store?.dispose(), [store]);

  if (state.k === 'ready' && store) {
    return (
      <AppProvider store={store} liveRole={state.role} fixedPersonaId={state.customerId}>
        <Shell onSignOut={signOut} />
      </AppProvider>
    );
  }

  if (state.k === 'loading' || state.k === 'checking' || (state.k === 'ready' && !store))
    return (
      <Frame>
        <div className="row muted" role="status">
          <Loader2 size={16} className="spin" /> {state.k === 'checking' ? 'Checking your invitation…' : 'Connecting to the Live workspace…'}
        </div>
        <div className="skeleton" style={{ height: 12, width: '70%' }} />
        <div className="skeleton" style={{ height: 12, width: '50%' }} />
      </Frame>
    );

  if (state.k === 'not-configured')
    return (
      <Frame>
        <ServerOff size={18} />
        <h1 className="page-title">Live workspace isn’t set up on this deployment</h1>
        <p className="muted">The shared database is not configured here, so invited accounts cannot sign in yet. The Live demo runs the same product with synthetic data and no sign-in.</p>
        {state.detail && <p className="subtle small">{state.detail}</p>}
        {backToDemo}
      </Frame>
    );

  if (state.k === 'signed-out')
    return (
      <Frame>
        <Lock size={18} />
        <h1 className="page-title">Sign in to the Live workspace</h1>
        <p className="muted">The Live workspace is an invite-only beta on a shared database. Sign in with the Google account your invitation was sent to.</p>
        <button className="btn btn-primary btn-lg google-btn" onClick={signIn}>
          <LogIn size={15} /> Continue with Google
        </button>
        <p className="subtle small">
          Not invited? <a href="#/demo">Try the Live demo</a> — same product, synthetic data, no sign-in. <a href="/privacy.html">Privacy</a>
        </p>
      </Frame>
    );

  if (state.k === 'none')
    return (
      <Frame>
        <Lock size={18} />
        <h1 className="page-title">This is an invite-only beta</h1>
        <p className="muted">
          {state.email ? <strong>{state.email}</strong> : 'This account'} isn’t on the invite list for the Live workspace yet, so there is nothing to show. Ask the workspace owner for an invitation, or explore the demo.
        </p>
        {backToDemo}
        <button className="btn" onClick={signOut}>
          <LogOut size={14} /> Sign out
        </button>
      </Frame>
    );

  return (
    <Frame>
      <ServerOff size={18} />
      <h1 className="page-title">Something went wrong</h1>
      <p className="muted">{state.k === 'error' ? state.message : 'Unknown error.'}</p>
      {backToDemo}
    </Frame>
  );
}
