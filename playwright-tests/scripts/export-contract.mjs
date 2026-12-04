// Makes two copies of the contract for people to read. The JSON file stays the only one you edit.
//   contracts/webmcp-playground.contract.yaml            the same content as YAML (don't edit it)
//   docs/contract/WebMCP-Playground-Contract-v<ver>.pdf   a readable contract document
// Run npm run contract:export after every contract change; check:contract fails if you forget.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { chromium } from '@playwright/test';

const HERE = path.dirname(fileURLToPath(import.meta.url)); // playwright-tests/scripts
const REPO = path.join(HERE, '../..');
const JSON_FILE = path.join(REPO, 'contracts/webmcp-playground.contract.json');
const YAML_FILE = path.join(REPO, 'contracts/webmcp-playground.contract.yaml');
const c = JSON.parse(fs.readFileSync(JSON_FILE, 'utf8'));
const PDF_FILE = path.join(REPO, `docs/contract/WebMCP-Playground-Contract-v${c.version}.pdf`);

// ---------- YAML ----------
const yamlHeader = `# Generated from webmcp-playground.contract.json by "npm run contract:export". Do not edit by hand.\n`;
fs.writeFileSync(YAML_FILE, yamlHeader + YAML.stringify(c, { lineWidth: 0 }));
console.log(`wrote ${path.relative(REPO, YAML_FILE)}`);

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const code = s => `<code>${esc(s)}</code>`;
const refName = ref => ref.replace('#/$defs/', '');
const defLink = name => `<a href="#def-${name}">${esc(name)}</a>`;

function typeOf(s) {
  if (!s) return '';
  if (s.$ref) return defLink(refName(s.$ref));
  if (s.oneOf) return s.oneOf.map(x => x.title ? `${typeOf(x)} <span class="muted">(${esc(x.title)})</span>` : typeOf(x)).join(' | ');
  if ('const' in s) return code(JSON.stringify(s.const));
  if (s.enum) return s.enum.map(v => code(v)).join(' ');
  if (s.type === 'array') return `array of ${s.items ? typeOf(s.items) : 'any'}`;
  return esc(Array.isArray(s.type) ? s.type.join(' | ') : s.type ?? 'any');
}

function limits(s) {
  const out = [];
  if (s.minimum !== undefined) out.push(`≥ ${s.minimum}`);
  if (s.maximum !== undefined) out.push(`≤ ${s.maximum}`);
  if (s.minItems !== undefined) out.push(`min ${s.minItems} items`);
  if (s.maxItems !== undefined) out.push(`max ${s.maxItems} items`);
  if (s.minLength !== undefined) out.push(`min length ${s.minLength}`);
  if (s.pattern) out.push(`pattern ${code(s.pattern)}`);
  if (s.default !== undefined) out.push(`default ${code(JSON.stringify(s.default))}`);
  return out.join(', ');
}

// Turn a nested schema into simple table rows: field, type, required, limits, description.
function fieldRows(schema, prefix = '', required = []) {
  const rows = [];
  for (const [name, s] of Object.entries(schema.properties ?? {})) {
    const p = prefix ? `${prefix}.${name}` : name;
    rows.push({ path: p, type: typeOf(s), req: required.includes(name), limits: limits(s), desc: s.description ?? '' });
    if (s.type === 'object' && s.properties) rows.push(...fieldRows(s, p, s.required ?? []));
    if (s.type === 'array' && s.items?.type === 'object') rows.push(...fieldRows(s.items, `${p}[]`, s.items.required ?? []));
  }
  return rows;
}

function fieldTable(schema, empty = 'No input.') {
  const rows = fieldRows(schema, '', schema.required ?? []);
  if (!rows.length) return `<p class="muted">${empty}</p>`;
  return `<table class="fields"><colgroup><col class="f"><col class="t"><col class="r"><col class="l"><col></colgroup><thead><tr><th>Field</th><th>Type</th><th>Req.</th><th>Limits</th><th>Description</th></tr></thead><tbody>${rows
    .map(r => `<tr><td>${code(r.path)}</td><td>${r.type}</td><td>${r.req ? '●' : ''}</td><td>${r.limits}</td><td>${esc(r.desc)}</td></tr>`)
    .join('')}</tbody></table>`;
}

const ruleText = Object.fromEntries(c.rules.map(r => [r.id, r.text]));
const annotationList = a => Object.entries(a ?? {}).filter(([, v]) => v).map(([k]) => k).map(code).join(' ') || '<span class="muted">none</span>';
const compact = v => JSON.stringify(v);

function expectSummary(e) {
  const parts = [e.isError ? '<span class="err">error</span>' : '<span class="ok">success</span>'];
  if (e.messages?.length) parts.push(`messages ${e.messages.map(code).join(' ')}`);
  if (e.match) parts.push(`match ${code(compact(e.match))}`);
  if (e.lengths) parts.push(`lengths ${code(compact(e.lengths))}`);
  if (e.cartUnchanged) parts.push('cart unchanged');
  if (e.keepsLineIds) parts.push('keeps line ids');
  if (e.then) parts.push(`then ${code(e.then.tool)}${e.then.match ? ' ' + code(compact(e.then.match)) : ''}${e.then.keepsCartId ? ', same cart id' : ''}`);
  return parts.join(' · ');
}

// ---------- HTML ----------
const font = (pkg, file) =>
  `url(data:font/woff2;base64,${fs.readFileSync(path.join(HERE, '../node_modules/@fontsource', pkg, 'files', file)).toString('base64')}) format('woff2')`;
const fonts = `
@font-face { font-family: Plex; font-weight: 400; src: ${font('ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff2')}; }
@font-face { font-family: Plex; font-weight: 500; src: ${font('ibm-plex-sans', 'ibm-plex-sans-latin-500-normal.woff2')}; }
@font-face { font-family: Plex; font-weight: 600; src: ${font('ibm-plex-sans', 'ibm-plex-sans-latin-600-normal.woff2')}; }
@font-face { font-family: PlexMono; font-weight: 400; src: ${font('ibm-plex-mono', 'ibm-plex-mono-latin-400-normal.woff2')}; }`;

const today = new Date().toISOString().slice(0, 10);
const tools = c.tools;

const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(c.title)} v${esc(c.version)}</title><style>
${fonts}
:root { --ink:#161616; --muted:#525252; --line:#e0e0e0; --blue:#0f62fe; --bg2:#f4f4f4; --red:#da1e28; --green:#198038; }
* { box-sizing: border-box; }
body { font-family: Plex, 'Segoe UI', Arial, sans-serif; color: var(--ink); font-size: 9.5pt; line-height: 1.45; margin: 0; }
code { font-family: PlexMono, Consolas, monospace; font-size: 8.3pt; background: var(--bg2); padding: 0 3px; border-radius: 2px; word-break: break-word; }
a { color: var(--blue); text-decoration: none; }
h1, h2, h3 { font-weight: 600; margin: 0; }
h2 { font-size: 15pt; margin: 0 0 8px; padding-bottom: 6px; border-bottom: 2px solid var(--ink); }
h3 { font-size: 11pt; margin: 14px 0 6px; }
p { margin: 4px 0 8px; }
.muted { color: var(--muted); }
.ok { color: var(--green); font-weight: 500; }
.err { color: var(--red); font-weight: 500; }
section { break-before: page; }
table { width: 100%; border-collapse: collapse; margin: 4px 0 10px; }
th { text-align: left; font-weight: 500; font-size: 8.5pt; background: var(--ink); color: #fff; padding: 4px 6px; }
td { border-bottom: 1px solid var(--line); padding: 4px 6px; vertical-align: top; }
tr { break-inside: avoid; }
table.fields td:nth-child(3) { text-align: center; color: var(--blue); }
.cover { height: 257mm; display: flex; flex-direction: column; justify-content: space-between; }
.band { background: var(--ink); color: #fff; padding: 28px 28px 24px; }
.band .kicker { color: #78a9ff; font-size: 10pt; letter-spacing: .08em; text-transform: uppercase; }
.band h1 { font-size: 26pt; margin: 6px 0 4px; }
.band .ver { font-size: 12pt; color: #c6c6c6; }
.facts { padding: 0 4px; }
.facts td:first-child { width: 34%; color: var(--muted); }
.tool-head { display: flex; justify-content: space-between; align-items: baseline; }
.pill { font-size: 8pt; padding: 1px 8px; border-radius: 10px; border: 1px solid; }
.pill.ro { color: var(--green); } .pill.mut { color: var(--red); }
.note { border-left: 3px solid var(--blue); background: #edf5ff; padding: 6px 10px; margin: 6px 0 10px; }
.band code { background: #393939; color: #fff; }
table.fields col.f { width: 31%; } table.fields col.t { width: 15%; } table.fields col.r { width: 5%; } table.fields col.l { width: 16%; }
table.fields td:first-child code, table.glance code { white-space: nowrap; }
table.glance td:first-child { width: 17%; }
</style></head><body>

<div class="cover">
  <div>
    <div class="band">
      <div class="kicker">WebMCP tool contract</div>
      <h1>${esc(c.title)}</h1>
      <div class="ver">Version ${esc(c.version)} · contract id ${code(c.contract)}</div>
    </div>
    <p style="margin:18px 4px 14px;font-size:10.5pt">${esc(c.description)}</p>
    <table class="facts">
      <tr><td>Page</td><td>${code(c.page)}</td></tr>
      <tr><td>Tools</td><td>${tools.length}: ${tools.map(t => code(t.name)).join(' ')}</td></tr>
      <tr><td>Behaviour rules</td><td>${c.rules.length} (${c.rules[0].id}–${c.rules[c.rules.length - 1].id})</td></tr>
      <tr><td>Examples</td><td>${tools.reduce((n, t) => n + t.examples.length, 0)}, each run as a Playwright test</td></tr>
      <tr><td>Source of truth</td><td>${code('contracts/webmcp-playground.contract.json')} (this PDF and the YAML are generated from it)</td></tr>
      <tr><td>Generated</td><td>${today}</td></tr>
    </table>
  </div>
  <p class="muted" style="padding:0 4px">© 2026 Sudarshan Ramanujam</p>
</div>

<section>
  <h2>1. Conventions</h2>
  <table><tbody>${Object.entries(c.conventions).map(([k, v]) => `<tr><td style="width:18%"><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
  <h3>Tools at a glance</h3>
  <table class="glance"><thead><tr><th>Tool</th><th>Kind</th><th>Annotations</th><th>Errors</th><th>Rules</th></tr></thead><tbody>
  ${tools.map(t => `<tr><td><a href="#tool-${t.name}">${code(t.name)}</a></td><td>${t.mutating ? '<span class="err">changes the cart</span>' : '<span class="ok">read-only</span>'}</td><td>${annotationList(t.annotations)}</td><td>${t.errors.map(e => code(e.code)).join(' ') || '<span class="muted">none</span>'}</td><td>${t.rules.join(', ')}</td></tr>`).join('')}
  </tbody></table>
  <div class="note">Annotations are listed as the page registers them. Mutating tools carry no <code>consequentialHint</code>, mirroring Shopify; the test suite reports this as a safety-audit finding.</div>
</section>

${tools.map((t, i) => `<section id="tool-${t.name}">
  <div class="tool-head"><h2>${2 + i}. ${esc(t.name)}</h2><span class="pill ${t.mutating ? 'mut' : 'ro'}">${t.mutating ? 'changes the cart' : 'read-only'}</span></div>
  <p>${esc(t.description)}</p>
  <p class="muted">Annotations: ${annotationList(t.annotations)}</p>
  <h3>Input</h3>${fieldTable(t.inputSchema)}
  <h3>Output</h3>
  <p>Success: ${typeOf(t.outputSchema)}${t.errorOutputSchema ? ` · Error: ${typeOf(t.errorOutputSchema)}` : ''}</p>
  <h3>Errors</h3>
  ${t.errors.length ? `<table><thead><tr><th style="width:24%">Code</th><th>When</th></tr></thead><tbody>${t.errors.map(e => `<tr><td>${code(e.code)}</td><td>${esc(e.when)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No documented errors.</p>'}
  <h3>Rules</h3>
  <table><tbody>${t.rules.map(r => `<tr><td style="width:8%"><b>${r}</b></td><td>${esc(ruleText[r])}</td></tr>`).join('')}</tbody></table>
  <h3>Examples</h3>
  <table><thead><tr><th style="width:24%">Example</th><th style="width:38%">Input</th><th>Expect</th></tr></thead><tbody>
  ${t.examples.map(e => `<tr><td>${esc(e.name)}${e.given?.cart?.length ? `<br><span class="muted">given ${e.given.cart.length} line(s)</span>` : ''}</td><td>${code(compact(e.input))}</td><td>${expectSummary(e.expect)}</td></tr>`).join('')}
  </tbody></table>
</section>`).join('')}

<section>
  <h2>${2 + tools.length}. Shared types</h2>
  ${Object.entries(c.$defs).map(([name, d]) => `<div id="def-${name}" style="break-inside:avoid">
    <h3>${esc(name)}</h3>${d.description ? `<p class="muted">${esc(d.description)}</p>` : ''}
    ${d.properties ? fieldTable(d, '') : d.oneOf ? `<p>One of: ${d.oneOf.map(o => o.$ref ? typeOf(o) : `<b>${esc(o.title ?? 'variant')}</b>`).join(' | ')}</p>${d.oneOf.filter(o => !o.$ref && o.properties).map(o => `<p class="muted">${esc(o.title ?? '')}</p>${fieldTable(o, '')}`).join('')}` : `<p>${typeOf(d)}</p>`}
  </div>`).join('')}
</section>

<section>
  <h2>${3 + tools.length}. Error codes and rules</h2>
  <h3>Message codes</h3>
  <table><thead><tr><th style="width:24%">Code</th><th>Returned by</th></tr></thead><tbody>
  ${c.$defs.Message.properties.code.enum.map(cd => {
    const by = tools.filter(t => t.errors.some(e => e.code === cd)).map(t => code(t.name));
    return `<tr><td>${code(cd)}</td><td>${by.length ? by.join(' ') : '<span class="muted">info or general</span>'}</td></tr>`;
  }).join('')}
  </tbody></table>
  <h3>Behaviour rules</h3>
  <table><thead><tr><th style="width:8%">Id</th><th>Rule</th><th style="width:30%">Tools</th></tr></thead><tbody>
  ${c.rules.map(r => `<tr><td><b>${r.id}</b></td><td>${esc(r.text)}</td><td>${r.tools.map(code).join(' ')}</td></tr>`).join('')}
  </tbody></table>
</section>
</body></html>`;

// ---------- PDF ----------
fs.mkdirSync(path.dirname(PDF_FILE), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({
  path: PDF_FILE,
  format: 'A4',
  margin: { top: '18mm', bottom: '16mm', left: '14mm', right: '14mm' },
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: `<div style="font-size:7pt;color:#8d8d8d;width:100%;padding:0 14mm;font-family:Arial">${esc(c.title)} · v${esc(c.version)}</div>`,
  footerTemplate: `<div style="font-size:7pt;color:#8d8d8d;width:100%;padding:0 14mm;font-family:Arial;display:flex;justify-content:space-between"><span>© 2026 Sudarshan Ramanujam</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(`wrote ${path.relative(REPO, PDF_FILE)}`);
