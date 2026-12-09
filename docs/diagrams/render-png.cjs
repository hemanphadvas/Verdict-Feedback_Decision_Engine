// Rasterises every docs/diagrams/*.svg to a PNG at 2x with Playwright/Chromium.
const { chromium } = require('playwright');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
(async () => {
  const b = await chromium.launch();
  for (const f of readdirSync(__dirname).filter((x) => x.endsWith('.svg'))) {
    const svg = readFileSync(join(__dirname, f), 'utf8');
    const w = +svg.match(/width="(\d+)"/)[1], h = +svg.match(/height="(\d+)"/)[1];
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.setContent(`<body style="margin:0">${svg}</body>`);
    await p.screenshot({ path: join(__dirname, f.replace('.svg', '.png')), clip: { x: 0, y: 0, width: w, height: h } });
    await p.close();
    console.log(f, w, h);
  }
  await b.close();
})();
