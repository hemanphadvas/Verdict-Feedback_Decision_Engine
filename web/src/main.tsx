import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProvider } from './app/context';
import { Shell } from './Shell';
import { DemoStore } from './store/demo';
import { LiveRoot } from './views/live/LiveRoot';
import './styles.css';

function isLiveHash() {
  // '?live=1' is the OAuth return URL (PKCE code exchange), '#/live' the in-app route.
  return /^#\/live(\/|$)/.test(location.hash) || new URLSearchParams(location.search).get('live') === '1';
}

function Root() {
  const [live, setLive] = useState(isLiveHash);
  const demo = useMemo(() => new DemoStore(), []);
  useEffect(() => {
    const on = () => setLive(isLiveHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  if (live) return <LiveRoot />;
  return (
    <AppProvider store={demo}>
      <Shell />
    </AppProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
