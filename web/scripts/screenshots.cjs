// Takes the README/PR screenshots against `npm run preview` (port 4173).
//   node scripts/screenshots.cjs
// No Gemini key was available when these were taken, so /api/score is
// intercepted and answered with the RECORDED engine output for seed request
// req_028 (exact same subject, text and customer), from the committed cached
// run (results.json + cache.json). Nothing is invented; the reply is marked
// cached: true, so the UI shows its "cached result" badge.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..', '..');
const OUT = join(ROOT, 'docs', 'screenshots');
const BASE = process.env.BASE_URL || 'http://localhost:4173';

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

async function page(b, opts, theme) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript((t) => { try { localStorage.setItem('verdict.tourDone', '1'); localStorage.setItem('verdict.theme', t); } catch (e) {} }, theme);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.route('**/api/score', async (route) => { await new Promise((r) => setTimeout(r, 1200)); await route.fulfill({ json: replay }); });
  return p;
}

async function submitRecorded(p) {
  await p.selectOption('select[id^="persona"]', 'cust_11');
  await p.click('role=tab[name="Submit a request"]');
  await p.selectOption('#req-type', 'security');
  await p.fill('#req-subject', rec.subject);
  await p.fill('#req-desc', rec.text);
  await p.click('button:has-text("Submit request")');
}

(async () => {
  const b = await chromium.launch();
  const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  for (const theme of ['light', 'dark']) {
    const p = await page(b, desk, theme);
    await p.goto(`${BASE}/`);
    await p.screenshot({ path: join(OUT, `entry-${theme}.png`) });
    await p.goto(`${BASE}/#/demo`);
    await p.waitForTimeout(300);
    await submitRecorded(p);
    await p.waitForSelector('.stage.done >> text=Scoring', { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(150);
    await p.screenshot({ path: join(OUT, `split-mid-pipeline-${theme}.png`) });
    await p.waitForTimeout(1600);
    await p.screenshot({ path: join(OUT, `split-ranked-${theme}.png`) });
    await p.goto(`${BASE}/#/console/queue`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: join(OUT, `triage-queue-${theme}.png`) });
    await p.locator('tbody tr[data-idx="0"]').click();
    await p.waitForTimeout(350);
    await p.screenshot({ path: join(OUT, `detail-panel-${theme}.png`) });
    await p.click('button:has-text("Planned")');
    await p.goto(`${BASE}/#/portal/requests`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: join(OUT, `customer-timeline-${theme}.png`) });
    await p.goto(`${BASE}/#/console/evaluation`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: join(OUT, `evaluation-${theme}.png`) });
    await p.context().close();

    const m = await page(b, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, theme);
    await m.goto(`${BASE}/#/demo`);
    await m.waitForTimeout(300);
    await m.screenshot({ path: join(OUT, `mobile-customer-${theme}.png`) });
    await m.click('role=tab[name=/Vendor/]');
    await m.waitForTimeout(300);
    await m.screenshot({ path: join(OUT, `mobile-vendor-${theme}.png`) });
    const sw = await m.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 390) console.log(`WARNING: horizontal scroll at 390px (${sw}px)`);
    await m.context().close();
  }
  await b.close();
  console.log('screenshots written to docs/screenshots');
})();
