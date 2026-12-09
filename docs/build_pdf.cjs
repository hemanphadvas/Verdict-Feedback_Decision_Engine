// Builds docs/verdict-technical-report.pdf from docs/verdict-technical-report.md:
// pandoc (Markdown -> self-contained HTML, with a table of contents) then
// Playwright/Chromium page.pdf with a "Built by Heman Phadvas" footer.
//   node docs/build_pdf.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const os = require('node:os');
const DOCS = __dirname;
const html = join(process.env.TMPDIR || os.tmpdir(), 'verdict-report.html');
execFileSync('pandoc', [
  join(DOCS, 'verdict-technical-report.md'), '-f', 'markdown+implicit_figures', '-t', 'html5', '--standalone', '--embed-resources',
  '--resource-path', DOCS, '--css', join(DOCS, 'report.css'), '--toc', '--toc-depth=2',
  '--metadata', 'pagetitle=Verdict Technical Report v2', '-V', 'document-css=false', '-o', html,
], { stdio: 'inherit' });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + html, { waitUntil: 'load' });
  // Page 1 = title, repository line, version note and the contents list; page 2 starts with the "Try it" box.
  await p.evaluate(() => {
    const toc = document.querySelector('nav#TOC');
    const box = document.querySelector('.tryit');
    const inner = toc && toc.querySelector('li > ul'); // drop the document-title entry; keep the 12 sections
    if (inner) { toc.innerHTML = ''; toc.appendChild(inner); }
    if (toc && box) box.parentNode.insertBefore(toc, box);
  });
  await p.pdf({
    path: join(DOCS, 'verdict-technical-report.pdf'), format: 'A4', printBackground: true,
    margin: { top: '16mm', bottom: '17mm', left: '15mm', right: '15mm' },
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;font-size:8px;color:#6b6b75;padding:0 15mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif"><span>Built by Heman Phadvas</span><span>Verdict technical report v2 &middot; page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
  });
  await b.close();
})();
