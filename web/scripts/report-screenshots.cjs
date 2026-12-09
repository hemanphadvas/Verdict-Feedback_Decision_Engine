// Captures the screenshots used in docs/verdict-technical-report.md.
//
//   cd web && npm run build && npx vite preview --port 4173 &
//   node scripts/report-screenshots.cjs
//
// For every shot it writes a raw PNG (docs/screenshots/raw/) and an annotated
// PNG (docs/screenshots/annotated/) where numbered boxes are drawn over REAL
// elements: each box is placed from the live bounding box of a CSS selector, so
// a callout can never point at something that is not on screen. The resolved
// callouts are written to docs/screenshots/annotations.json, which the report's
// captions are generated from.
//
// Data: Demo mode with the committed seed data. This environment has no model
// key, so POST /api/score is answered in two ways, stated in each caption:
//   - "replay": the request is intercepted and answered with the RECORDED engine
//     output for seed request req_028 (same text, same customer), marked cached.
//   - "unavailable": not intercepted; the local preview has no /api, so the app
//     shows its real "Live scoring unavailable right now" state.
const { chromium } = require('playwright');
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..', '..');
const RAW = join(ROOT, 'docs', 'screenshots', 'raw');
const ANN = join(ROOT, 'docs', 'screenshots', 'annotated');
const BASE = process.env.BASE_URL || 'http://localhost:4173';
mkdirSync(RAW, { recursive: true });
mkdirSync(ANN, { recursive: true });

const results = JSON.parse(readFileSync(join(ROOT, 'web', 'data', 'results.json'), 'utf8'));
const cache = JSON.parse(readFileSync(join(ROOT, 'cache.json'), 'utf8')).embeddings;
const rec = results.requests.find((r) => r.id === 'req_028');
const cos = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / Math.sqrt(x * y); };
const q = cache['req:req_028:gemini-embedding-001'];
const best = results.kb_articles.map((a) => ({ a, s: cos(q, cache[`kb:${a.id}:gemini-embedding-001`]) })).sort((m, n) => n.s - m.s)[0];
const replay = {
  ok: true,
  kb: { best_article_id: best.a.id, best_article_title: best.a.title, similarity: rec.kb_similarity, threshold: 0.82, covered: false },
  scoring: { value: rec.value, effort: rec.effort, risk_score: rec.risk_score, owner: rec.owner, reasoning: rec.reasoning },
  model: 'gemini-3.5-flash-lite', embed_model: 'gemini-embedding-001 (recorded run)', timings: { kb_ms: null, score_ms: null }, cached: true,
};

const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function open(b, opts, { tour = false, replayScore = true } = {}) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript((t) => { try { localStorage.setItem('verdict.theme', 'light'); if (!t) localStorage.setItem('verdict.tourDone', '1'); } catch (e) {} }, tour);
  const p = await ctx.newPage();
  p.__dsf = opts.deviceScaleFactor;
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  if (replayScore) await p.route('**/api/score', async (route) => { await new Promise((r) => setTimeout(r, 1200)); await route.fulfill({ json: replay }); });
  return p;
}

const saved = [];
let browser;
// Boxes are measured from live elements, the raw screenshot is taken, and the
// annotated version is composited from that SAME raw image in a second page, so
// a callout can never drift from what the raw screenshot shows (even for the
// animated pipeline).
async function shot(p, name, title, caption, anns = [], { settle = 250 } = {}) {
  await p.waitForTimeout(settle);
  const resolved = [];
  for (const a of anns) {
    const box = await p.locator(a.sel).first().boundingBox().catch(() => null);
    if (!box) { console.log(`!! ${name}: selector not found: ${a.sel}`); continue; }
    resolved.push({ n: resolved.length + 1, label: a.label, sel: a.sel, box, pos: a.pos || 'tl' });
  }
  const buf = await p.screenshot({ path: join(RAW, `${name}.png`) });
  const vp = p.viewportSize();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: p.__dsf });
  const c = await ctx.newPage();
  await c.setContent(`<body style="margin:0;position:relative;width:${vp.width}px;height:${vp.height}px;overflow:hidden"><img src="data:image/png;base64,${buf.toString('base64')}" style="width:${vp.width}px;height:${vp.height}px;display:block"></body>`);
  await c.evaluate((items) => {
    for (const it of items) {
      const pad = 3;
      const b = document.createElement('div');
      b.style.cssText = `position:absolute;left:${it.box.x - pad}px;top:${it.box.y - pad}px;width:${it.box.width + pad * 2}px;height:${it.box.height + pad * 2}px;border:2.5px solid #e5484d;border-radius:6px;background:rgba(229,72,77,0.07);box-sizing:border-box;`;
      const n = document.createElement('div');
      const left = it.pos.includes('r') ? it.box.x + it.box.width - 11 : it.box.x - 11;
      const top = it.pos.includes('b') ? it.box.y + it.box.height - 11 : it.box.y - 11;
      n.textContent = String(it.n);
      n.style.cssText = `position:absolute;left:${Math.max(2, left)}px;top:${Math.max(2, top)}px;width:22px;height:22px;border-radius:50%;background:#e5484d;color:#fff;font:700 12px/22px system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff;`;
      document.body.append(b, n);
    }
  }, resolved);
  await c.screenshot({ path: join(ANN, `${name}.png`) });
  await ctx.close();
  saved.push({ name, title, caption, callouts: resolved.map((r) => ({ n: r.n, label: r.label })) });
  console.log(`${name}: ${resolved.length}/${anns.length} callouts`);
}

const NAV = (t) => `.sidebar .nav-item:has-text("${t}")`;

(async () => {
  const b = await chromium.launch();
  browser = b;

  // ---------- 1. Entry (desktop) ----------
  let p = await open(b, DESK);
  await p.goto(`${BASE}/`);
  await shot(p, 'entry', 'Start screen', 'Mode picker. No marketing page: three ways in plus a small sign-in link for invited accounts.', [
    { sel: '.entry-card.recommended', label: 'Live demo (recommended): both sides in one split view' },
    { sel: '.entry-card:has(h2:has-text("Customer portal"))', label: 'Customer portal only' },
    { sel: '.entry-card:has(h2:has-text("Vendor console"))', label: 'Vendor console only' },
    { sel: '.entry-meta .link-btn', label: 'Sign in (invited accounts): opens Live mode' },
    { sel: '.topbar .cmdk-btn', label: 'Command palette trigger (Ctrl/Cmd+K)', pos: 'tr' },
  ]);

  // ---------- 2. Split view, home ----------
  await p.goto(`${BASE}/#/demo`);
  await p.waitForTimeout(400);
  await shot(p, 'split-home', 'Live demo: split view', 'Customer portal (left) and vendor console (right) over the same seed data. Seed data shown; nothing here was scored live.', [
    { sel: '.mode-badge', label: 'Always-visible mode badge: Demo, synthetic data, stored in this browser' },
    { sel: '[data-tour="persona"]', label: 'Persona switcher: 15 synthetic customers with their tier' },
    { sel: '.portal-head .tabs', label: 'Portal tabs: Home, Submit a request, My requests, Help centre' },
    { sel: '.sidebar', label: 'Vendor console navigation, including the two "Next release" items' },
    { sel: '[data-tour="queue"]', label: 'Ranked triage queue with urgent (risk 9+) pinned on top' },
  ]);

  // ---------- 3. Submit -> pipeline (replayed recorded output) ----------
  await p.selectOption('select[id^="persona"]', 'cust_11');
  await p.click('role=tab[name="Submit a request"]');
  await shot(p, 'portal-submit', 'Customer portal: submit a request', 'Submit form with the three sample chips. 500-character cap with live counter.', [
    { sel: '[data-tour="samples"]', label: 'Sample requests: urgent security issue, covered by a help article, ordinary feature request' },
    { sel: '#req-type', label: 'Request type' },
    { sel: '#req-desc', label: 'Description, capped at 500 characters' },
    { sel: '.char-count', label: 'Character counter', pos: 'tr' },
    { sel: '[data-tour="submit"]', label: 'Submit', pos: 'tr' },
  ]);
  await p.selectOption('#req-type', 'security');
  await p.fill('#req-subject', rec.subject);
  await p.fill('#req-desc', rec.text);
  await p.click('button:has-text("Submit request")');
  await p.waitForSelector('.stage.active:has-text("Ranked")', { timeout: 8000 }).catch(() => {});
  await shot(p, 'pipeline-mid', 'Animated pipeline (mid-run)', 'Pipeline card on the vendor side. REPLAY: /api/score was intercepted and answered with the recorded engine output for seed request req_028, because no model key was available when the screenshot was taken. The card shows its "cached result" badge.', [
    { sel: '[data-tour="pipeline"]', label: 'Pipeline card: Received, KB check, Scoring, Ranked' },
    { sel: '.stage:nth-child(2)', label: 'KB check: best article, similarity, threshold (0.614 < 0.82, so not covered)' },
    { sel: '.stage:nth-child(3)', label: 'Scoring: value, effort, risk and owner returned by the engine' },
    { sel: '.stage:nth-child(4)', label: 'Ranked: still placing the item in the queue' },
    { sel: '.pipeline-head .badge', label: 'Marks the result as a replayed (cached) real result', pos: 'tr' },
  ], { settle: 0 });
  await p.waitForSelector('tr.row-new', { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(500);
  await shot(p, 'pipeline-ranked', 'Item slotted into the queue', 'After the pipeline finishes the new request appears in the queue with a "new" marker; items it displaced show how far they moved. Same replay as the previous screenshot.', [
    { sel: 'tr.row-new', label: 'The new request, marked "new" and flagged Live' },
    { sel: '.stage:nth-child(4)', label: 'Pipeline result: rank and "pinned as urgent"' },
    { sel: 'tr.row-moved >> nth=0', label: 'Rows pushed down show a ▼ delta' },
    { sel: '.nav-item[aria-current="page"] .nav-count', label: 'Ranked count went from 28 to 29', pos: 'tr' },
    { sel: '[data-tour="customer-timeline"], .card.flash', label: 'Customer side: the submitted request and its status timeline' },
  ]);

  // ---------- 4. Detail panel + Why this rank ----------
  await p.locator('tbody tr[data-idx="0"]').click();
  await p.waitForTimeout(400);
  await shot(p, 'detail-panel', 'Request detail and "Why this rank"', 'Side panel for the top-ranked seed request, req_028 (seed data).', [
    { sel: '.sheet-head', label: 'Request header: id, source badge, status, customer and tier' },
    { sel: '.sheet .why', label: '"Why this rank": rank, value/effort/risk meters, the exact rule applied and the tier caveat' },
    { sel: '.sheet .rule', label: 'The rule that placed it: urgent rule (risk desc, then value desc)' },
    { sel: '.sheet .note.warn', label: 'Honesty note: value is tier-driven (-0.91 correlation)' },
    { sel: '.sheet-foot', label: 'Decision actions: Planned, Shipped, Declined' },
  ]);
  await p.locator('.sheet .why').scrollIntoViewIfNeeded();
  await p.locator('.sheet-body').evaluate((el) => el.scrollTo(0, 420));
  await shot(p, 'detail-kb', 'Detail panel: KB match, customer, reference ranking', 'Lower part of the same panel (seed data).', [
    { sel: '.sheet section:has(.section-title:has-text("Knowledge-base match"))', label: 'KB match: article, similarity and the 0.82 threshold marker' },
    { sel: '.sheet section:has(.section-title:has-text("Customer"))', label: 'Customer: tier, revenue, owner, risk, model' },
    { sel: '.sheet section:has(.section-title:has-text("Reference ranking"))', label: 'Reference ranking (AI-drafted, pending owner review)' },
  ]);

  // ---------- 5. Close the loop: vendor sets status, customer sees it ----------
  await p.keyboard.press('Escape');
  await p.selectOption('select[id^="persona"]', 'cust_01');
  await p.click('role=tab[name=/My requests/]');
  await p.locator('tbody tr', { hasText: 'req_019' }).first().click();
  await p.click('.sheet-foot button:has-text("Planned")');
  await p.waitForTimeout(4300); // let the toast go; it would cover the pressed button
  await p.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('.pane-body').forEach((e) => e.scrollTo(0, 0)); });
  await shot(p, 'loop-status', 'Closing the loop', 'Vendor marks req_019 (a seed request from Contoso Ltd) as Planned; the customer timeline on the left updated at once. Both sides read the same browser store in Demo mode.', [
    { sel: '[data-tour="customer-timeline"] article >> nth=0', label: 'Customer side: request with its timeline now at "Planned"' },
    { sel: '[data-tour="customer-timeline"] .timeline >> nth=0', label: 'Timeline: Submitted, Under review, Planned, Shipped' },
    { sel: '.sheet-foot button.is-active', label: 'Vendor action that was pressed (Planned)' },
  ]);
  await p.keyboard.press('Escape');
  await p.context().close();

  // ---------- 6. Customer portal screens (desktop, portal only) ----------
  p = await open(b, DESK);
  await p.goto(`${BASE}/#/portal/home`);
  await shot(p, 'portal-home', 'Customer portal: home', 'Counts and recent activity for the selected customer (seed data).', [
    { sel: '.portal-org', label: 'Customer and tier (synthetic)' },
    { sel: '.grid-4', label: 'Open, Planned, Shipped, Answered counts' },
    { sel: '.card:has(h3:has-text("Recent activity"))', label: 'Recent activity' },
  ]);
  await p.goto(`${BASE}/#/portal/help`);
  await p.reload();
  await shot(p, 'portal-help', 'Customer portal: help centre', 'The six synthetic KB articles with search. These are the same articles the KB check compares requests against.', [
    { sel: '.search', label: 'Search articles' },
    { sel: '.req-list .req-item >> nth=0', label: 'An article: opens as safe-rendered text' },
  ]);
  await p.context().close();

  // ---------- 7. Console screens ----------
  p = await open(b, DESK);
  for (const [hash, name, title, caption, anns] of [
    ['overview', 'console-overview', 'Vendor console: overview', 'KPIs, requests by owner and the value-vs-effort scatter (hand-rolled SVG). Seed data.', [
      { sel: '.console-body .grid-3', label: 'KPIs: requests, ranked, deflected by KB, urgent, live submissions' },
      { sel: '.scatter', label: 'Value vs effort; red = urgent, accent = live; points are clickable' },
      { sel: '.bars', label: 'Requests by owner' },
    ]],
    ['queue', 'console-queue', 'Vendor console: triage queue', 'Ranked table with pinned urgent group, filters and keyboard navigation (j/k, Enter). Seed data.', [
      { sel: '.toolbar', label: 'Search and filters: owner, tier, status, source' },
      { sel: 'tr.group-row.urgent', label: 'Urgent group (risk 9+) pinned above everything else' },
      { sel: 'thead', label: 'Sticky header: rank, V/E/R, priority, owner, status' },
      { sel: '.toolbar .kbd >> nth=0', label: 'Keyboard hints: j/k move, Enter opens', pos: 'tr' },
    ]],
    ['alerts', 'console-alerts', 'Vendor console: alerts', 'Requests scored risk 9 or higher with the model reasoning. Seed data.', [
      { sel: '.banner', label: 'Reminder: for admin review only; Verdict never acts on an alert' },
      { sel: 'article.card >> nth=0', label: 'An alert: risk, customer, owner and the model reasoning' },
    ]],
    ['customers', 'console-customers', 'Vendor console: customers', 'Accounts, tiers and request counts. In Demo the tier is read-only; vendors can edit it in Live mode. Seed data.', [
      { sel: '.banner', label: 'Tier explanation; editable only in the Live workspace' },
      { sel: 'table.data', label: 'Customers with tier, revenue, request count and average value' },
    ]],
    ['kb', 'console-kb', 'Vendor console: knowledge base', 'The 6 synthetic seed articles. Upload and delete exist only in Live mode, for vendors.', [
      { sel: '.banner', label: 'Demo shows the seed articles; upload is Live mode only' },
      { sel: 'table.data', label: 'Documents with source, size, chunks and requests deflected' },
    ]],
    ['evaluation', 'console-evaluation', 'Vendor console: evaluation', 'Agent ranking against the AI-drafted reference ranking, with caveats. Computed from the committed engine run.', [
      { sel: '.banner.warn', label: 'Caveat banner: the reference ranking is AI-drafted and pending owner review' },
      { sel: '.slope', label: 'Slope chart of agent rank to reference rank' },
      { sel: '.card:has(h3:has-text("Largest disagreements"))', label: 'Largest disagreements with reference notes' },
    ]],
    ['layer2', 'console-layer2', 'Vendor console: Layer 2', 'Concept page, labelled "Designed, not built".', [
      { sel: '.badge-next >> nth=0', label: 'Label: designed, not built' },
      { sel: '.flow', label: 'Concept flow, not a working feature' },
    ]],
    ['inbox', 'console-inbox', 'Vendor console: Inbox placeholder', '"Next release" placeholder. Not functional; nothing sends or receives messages.', [
      { sel: '.sidebar .nav-item:has-text("Inbox") .badge-next', label: 'Next release badge in the sidebar' },
      { sel: '.empty', label: 'Description of what is planned' },
    ]],
    ['skills', 'console-skills', 'Vendor console: Skills placeholder', '"Next release" placeholder. Not functional.', [
      { sel: '.sidebar .nav-item:has-text("Skills") .badge-next', label: 'Next release badge in the sidebar' },
      { sel: '.empty', label: 'Description of what is planned' },
    ]],
  ]) {
    await p.goto(`${BASE}/#/console/${hash}`);
    await p.reload();
    await p.waitForTimeout(300);
    await shot(p, name, title, caption, anns);
  }

  // ---------- 8. Command palette ----------
  await p.goto(`${BASE}/#/console/queue`);
  await p.reload();
  await p.click('.topbar .cmdk-btn'); // same action as Ctrl/Cmd+K
  await p.waitForSelector('.cmdk-input');
  await p.keyboard.type('gdpr');
  await p.waitForTimeout(150);
  await shot(p, 'command-palette', 'Command palette', 'Ctrl/Cmd+K: jump to a request, switch view, restart the tour, toggle theme, reset the demo.', [
    { sel: '.cmdk-input', label: 'Type to filter requests, views and actions' },
    { sel: '.cmdk-item[aria-selected="true"]', label: 'Selected result; Enter opens it' },
    { sel: '.cmdk-foot', label: 'Keyboard hints' },
  ]);
  await p.context().close();

  // ---------- 9. Guided tour ----------
  p = await open(b, DESK, { tour: true });
  await p.goto(`${BASE}/#/demo`);
  await p.waitForSelector('.tour-pop', { timeout: 5000 });
  await p.waitForTimeout(500);
  await shot(p, 'tour', 'Guided tour', 'First visit to the split view starts a 5-step tour. It is skippable and restartable from the Help menu or the command palette.', [
    { sel: '.tour-pop', label: 'Coach mark: step title, text, Skip tour / Back / Next' },
    { sel: '.tour-dots', label: 'Progress: 5 steps' },
    { sel: '.tour-spot', label: 'Spotlight on the element being explained' },
  ]);
  await p.context().close();

  // ---------- 10. Unavailable state (real behaviour without the API) ----------
  p = await open(b, DESK, { replayScore: false });
  await p.goto(`${BASE}/#/demo`);
  await p.click('role=tab[name="Submit a request"]');
  await p.click('text=Feature request');
  await p.click('button:has-text("Submit request")');
  await p.waitForSelector('.pipeline-error', { timeout: 8000 });
  await p.evaluate(() => document.querySelector('.pane-body').scrollTo(0, 400)); // bring the customer-side banner into view
  await shot(p, 'scoring-unavailable', 'Scoring unavailable', 'NOT intercepted: this local preview serves only static files, so /api/score does not exist and the app shows its real failure state. The request is kept unscored and no score is estimated. The deployed site shows the same state when scoring is off, limited or not configured.', [
    { sel: '.pipeline-error', label: '"Live scoring unavailable right now": no score is shown or estimated' },
    { sel: '.stage.failed', label: 'KB check stage marked failed; later stages stay waiting' },
    { sel: '.card.flash .banner', label: 'Customer side: request saved, unscored, with the same message' },
  ]);
  await p.context().close();

  // ---------- 11. Mobile ----------
  p = await open(b, MOBILE);
  await p.goto(`${BASE}/#/demo`);
  await shot(p, 'mobile-customer', 'Mobile: customer tab', 'At 390 px the split view becomes two tabs. Seed data.', [
    { sel: '.split-tabs', label: 'Tab toggle: Customer / Vendor' },
    { sel: '.portal-head .persona', label: 'Persona switcher' },
    { sel: '.mode-badge', label: 'Mode badge (the text is hidden on narrow screens; it stays available as a tooltip and to screen readers)', pos: 'tr' },
  ]);
  await p.click('role=tab[name=/Vendor/]');
  await shot(p, 'mobile-vendor', 'Mobile: vendor tab', 'Console navigation becomes a scrolling chip row; the queue keeps rank, request, V/E/R and drops secondary columns.', [
    { sel: '.mobile-nav', label: 'Console sections as a scrolling row' },
    { sel: '.toolbar', label: 'Filters in two columns' },
    { sel: 'tr.group-row.urgent', label: 'Urgent group still pinned' },
  ]);
  await p.locator('tbody tr[data-idx="0"]').click();
  await p.waitForTimeout(400);
  await shot(p, 'mobile-detail', 'Mobile: detail panel', 'Detail panel full width on mobile (seed data).', [
    { sel: '.sheet-head', label: 'Header' },
    { sel: '.sheet .why', label: '"Why this rank"' },
    { sel: '.sheet-foot', label: 'Decision actions' },
  ]);
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  console.log('mobile scrollWidth', sw);
  await p.context().close();

  await b.close();
  writeFileSync(join(ROOT, 'docs', 'screenshots', 'annotations.json'), JSON.stringify(saved, null, 2) + '\n');
  console.log(`done: ${saved.length} shots`);
})();
