// Turns the shop's installation guide (demo-shop/INSTALLATION.md, the file you edit) into a PDF next to it,
// in the same style as the contract PDF. Run after changing the guide: npm run shop-guide:export

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { chromium } from '@playwright/test';

const HERE = path.dirname(fileURLToPath(import.meta.url)); // playwright-tests/scripts
const MD_FILE = path.join(HERE, '../../demo-shop/INSTALLATION.md');
const PDF_FILE = path.join(HERE, '../../demo-shop/INSTALLATION.pdf');

const markdown = fs.readFileSync(MD_FILE, 'utf8');
const title = markdown.match(/^# (.+)$/m)?.[1] ?? 'WebMCP Playground';
// The title goes on the dark band, and the © line goes in the page footer instead of the body.
const body = marked.parse(markdown.replace(/^# .+\n/m, '').replace(/\n---\n\n© .+\s*$/, '\n'));

const font = (pkg, file) =>
  `url(data:font/woff2;base64,${fs.readFileSync(path.join(HERE, '../node_modules/@fontsource', pkg, 'files', file)).toString('base64')}) format('woff2')`;

const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>
@font-face { font-family: Plex; font-weight: 400; src: ${font('ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff2')}; }
@font-face { font-family: Plex; font-weight: 600; src: ${font('ibm-plex-sans', 'ibm-plex-sans-latin-600-normal.woff2')}; }
@font-face { font-family: PlexMono; font-weight: 400; src: ${font('ibm-plex-mono', 'ibm-plex-mono-latin-400-normal.woff2')}; }
:root { --ink:#161616; --muted:#525252; --line:#e0e0e0; --blue:#0f62fe; --bg2:#f4f4f4; }
body { font-family: Plex, 'Segoe UI', Arial, sans-serif; color: var(--ink); font-size: 10pt; line-height: 1.5; margin: 0; }
.band { background: var(--ink); color: #fff; padding: 22px 24px 18px; margin-bottom: 14px; }
.band .kicker { color: #78a9ff; font-size: 9pt; letter-spacing: .08em; text-transform: uppercase; }
.band h1 { font-size: 20pt; font-weight: 600; margin: 4px 0 0; }
h2 { font-size: 13pt; font-weight: 600; margin: 18px 0 6px; padding-bottom: 4px; border-bottom: 2px solid var(--ink); break-after: avoid; }
p, ul, ol { margin: 4px 0 8px; }
li { margin: 2px 0; }
ol, ul { break-inside: avoid; }
code { font-family: PlexMono, Consolas, monospace; font-size: 8.8pt; background: var(--bg2); padding: 0 3px; border-radius: 2px; }
pre { background: var(--ink); color: #f4f4f4; padding: 8px 12px; border-radius: 2px; break-inside: avoid; white-space: pre-wrap; }
pre code { background: none; color: inherit; padding: 0; }
table { width: 100%; border-collapse: collapse; margin: 4px 0 10px; break-inside: avoid; }
th { text-align: left; font-weight: 600; font-size: 9pt; background: var(--ink); color: #fff; padding: 4px 6px; }
td { border-bottom: 1px solid var(--line); padding: 4px 6px; vertical-align: top; }
strong { font-weight: 600; }
</style></head><body>
<div class="band"><div class="kicker">Installation guide</div><h1>${title}</h1></div>
${body}
</body></html>`;

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({
  path: PDF_FILE,
  format: 'A4',
  margin: { top: '14mm', bottom: '16mm', left: '14mm', right: '14mm' },
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate: `<div style="font-size:7pt;color:#8d8d8d;width:100%;padding:0 14mm;font-family:Arial;display:flex;justify-content:space-between"><span>© 2026 Sudarshan Ramanujam</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(`wrote ${path.relative(path.join(HERE, '../..'), PDF_FILE)}`);
