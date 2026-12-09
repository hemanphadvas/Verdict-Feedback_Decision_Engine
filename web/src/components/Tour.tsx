import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../app/context';
import { safeSet } from '../app/context';

interface Step {
  target: string;
  title: string;
  body: string;
  pane: 'customer' | 'vendor';
  prepare?: (ctx: ReturnType<typeof useApp>) => void;
}

const STEPS: Step[] = [
  {
    target: '[data-tour="persona"]',
    title: '1 · You are the customer',
    body: 'The left side is the customer portal. Switch between the 15 synthetic customers here; their tier (1 = largest account) feeds the value score.',
    pane: 'customer',
    prepare: (c) => c.setPortalView('submit'),
  },
  {
    target: '[data-tour="samples"]',
    title: '2 · Send a request',
    body: 'Pick a sample: an urgent security issue, a question a help article already answers (deflection), or an ordinary feature request. Then press Submit.',
    pane: 'customer',
    prepare: (c) => c.setPortalView('submit'),
  },
  {
    target: '[data-tour="queue"]',
    title: '3 · Watch it get ranked',
    body: 'The vendor side runs Received → KB check → Scoring → Ranked with the real engine output, then slots the request into this queue. Urgent (risk 9+) is pinned on top.',
    pane: 'vendor',
    prepare: (c) => c.setConsoleView('queue'),
  },
  {
    target: '[data-tour="queue"] tbody tr[data-idx="0"]',
    title: '4 · Why this rank',
    body: 'Open any row (click, or j/k then Enter) to see value, effort and risk, the exact rule that placed it, the full reasoning and the KB match.',
    pane: 'vendor',
    prepare: (c) => c.setConsoleView('queue'),
  },
  {
    target: '[data-tour="help"]',
    title: '5 · Close the loop',
    body: 'Mark a request Planned, Shipped or Declined in the detail panel and the customer’s timeline updates instantly. Press ⌘K / Ctrl+K to jump anywhere; restart this tour from Help.',
    pane: 'vendor',
  },
];

export function Tour() {
  const ctx = useApp();
  const { tourStep, setTourStep, setMobilePane } = ctx;
  const [rect, setRect] = useState<DOMRect | null>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const step = tourStep !== null ? STEPS[tourStep] : null;

  useEffect(() => {
    if (!step) return;
    step.prepare?.(ctx);
    setMobilePane(step.pane);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourStep]);

  useLayoutEffect(() => {
    if (!step) return;
    let raf = 0;
    const measure = () => {
      const el = document.querySelector(step.target) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          if (r.top < 60 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'auto' });
          setRect(el.getBoundingClientRect());
          return;
        }
      }
      setRect(null);
    };
    const t = setTimeout(() => (raf = requestAnimationFrame(measure)), 80);
    window.addEventListener('resize', measure);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [step]);

  useEffect(() => {
    if (step) popRef.current?.focus();
  }, [step, rect]);

  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft' && tourStep! > 0) setTourStep(tourStep! - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!step || tourStep === null) return null;

  function finish() {
    safeSet('verdict.tourDone', '1');
    setTourStep(null);
  }
  function next() {
    if (tourStep! >= STEPS.length - 1) finish();
    else setTourStep(tourStep! + 1);
  }

  const pad = 6;
  const W = Math.min(320, window.innerWidth - 24);
  let top = 80;
  let left = window.innerWidth / 2 - W / 2;
  if (rect) {
    const below = rect.bottom + 12;
    const fitsBelow = below + 190 < window.innerHeight;
    top = fitsBelow ? below : Math.max(12, rect.top - 12 - 190);
    left = Math.min(Math.max(12, rect.left), window.innerWidth - W - 12);
  }

  return (
    <>
      {rect ? (
        <div className="tour-spot" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} aria-hidden="true" />
      ) : (
        <div className="sheet-overlay" style={{ zIndex: 70 }} aria-hidden="true" />
      )}
      <div ref={popRef} className="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tour-title" tabIndex={-1} style={{ top, left, width: W }}>
        <h4 id="tour-title">{step.title}</h4>
        <p>{step.body}</p>
        <div className="tour-foot">
          <div className="tour-dots" aria-label={`Step ${tourStep + 1} of ${STEPS.length}`}>
            {STEPS.map((_, i) => (
              <span key={i} className={i === tourStep ? 'on' : ''} />
            ))}
          </div>
          <div className="row">
            <button className="btn btn-sm btn-ghost" onClick={finish}>
              Skip tour
            </button>
            {tourStep > 0 && (
              <button className="btn btn-sm" onClick={() => setTourStep(tourStep - 1)}>
                Back
              </button>
            )}
            <button className="btn btn-sm btn-primary" onClick={next}>
              {tourStep === STEPS.length - 1 ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
