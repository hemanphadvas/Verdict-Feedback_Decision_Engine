import { ArrowLeft, Lock } from 'lucide-react';
import { Logo } from '../../components/ui';

/** Placeholder until the Supabase Live workspace lands (build step 3). */
export function LiveRoot() {
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo />
          <span>Verdict</span>
        </a>
      </header>
      <main className="main center-state">
        <div className="card card-pad center-card stack">
          <Lock size={18} />
          <h1 className="page-title">Live workspace</h1>
          <p className="muted">The invite-only Live workspace is not available in this build yet. The Live demo shows the full loop with synthetic data.</p>
          <a className="btn btn-primary" href="#/demo">
            <ArrowLeft size={14} /> Try the Live demo instead
          </a>
        </div>
      </main>
    </div>
  );
}
