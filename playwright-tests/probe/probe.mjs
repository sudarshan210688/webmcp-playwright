// A quick look before testing: can Playwright's Chrome see the shop's WebMCP tools, and what do
// they really return? It walks one cart round trip and saves every real response, so the contract
// is checked against real data (npm run check:contract), not guesses.
//
// Run: npm run probe. It starts the local shop if it isn't running.
// Options (environment variables): PROBE_URL (another shop), PROBE_QUERY (search words),
// PROBE_RELOAD=1 (page refreshes after cart changes), PROBE_HEADLESS=1 (no visible window).
// Results go to probe/output/: one JSON file per call, plus screenshots.

import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LOCAL = 'http://localhost:4173';
const BASE_URL = (process.env.PROBE_URL || LOCAL).replace(/\/$/, '');
const RELOAD = process.env.PROBE_RELOAD === '1';
const STORE_URL = BASE_URL + (RELOAD ? '/?reload=1' : '');
const SEARCH_QUERY = process.env.PROBE_QUERY || 'mobile';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
fs.mkdirSync(OUT, { recursive: true });

const log = [];
const save = (name, data) =>
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2));

// Tools that change the cart may refresh the page; the tools then register again.
const MUTATING = new Set(['create_cart', 'update_cart', 'cancel_cart']);
const CART_TOOLS = ['create_cart', 'get_cart', 'update_cart', 'cancel_cart'];

// Keep checking until the tools are back. After a refresh they can be missing for about a second.
async function waitForTools(page, needed = CART_TOOLS, timeoutMs = 20_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      await page.waitForLoadState('domcontentloaded');
      const names = (await page.webmcp.tools()).map(t => t.name);
      if (needed.every(n => names.includes(n))) return Date.now() - started;
    } catch { /* context destroyed mid-navigation: try again */ }
    await page.waitForTimeout(250);
  }
  throw new Error(`Tools not re-registered within ${timeoutMs}ms: ${needed.join(', ')}`);
}

// Record what a person would see: the bag count, and a screenshot of the cart page taken in a
// second tab, so the tab the tools live in is never disturbed.
const CART_URL = BASE_URL + '/cart';
async function snapCart(page, label) {
  const ui = { label };
  // Our shop marks the bag count with a test id; on other shops, fall back to the cart link.
  ui.bagText = await page.locator('[data-testid="bag-button"], a[href*="/cart"]').first().innerText({ timeout: 5000 })
    .then(t => t.replace(/\s+/g, ' ').trim()).catch(() => null);
  ui.bagCount = Number(ui.bagText?.match(/\d+/)?.[0] ?? NaN);
  const tab = await page.context().newPage();
  try {
    await tab.goto(CART_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await tab.waitForTimeout(2000); // let cart lines render
    await tab.screenshot({ path: path.join(OUT, `${label}.png`) });
    ui.cartPageTitle = await tab.title();
  } catch (e) {
    ui.error = e.message;
  } finally {
    await tab.close();
  }
  (meta.ui ??= []).push(ui);
  console.log(`ui   ${label.padEnd(24)} header: ${ui.bagText ?? 'n/a'}`);
  return ui;
}

// Call a tool. Inputs must be plain objects; Chrome rejects inputs passed as JSON text.
async function call(page, name, input = {}) {
  const started = Date.now();
  const navsBefore = navigations.length;
  let raw = null, error = null, toolsBackAfterMs = null;
  try {
    raw = await page.webmcp.callTool(name, input);
  } catch (e) {
    error = e.message;
  }
  const ms = Date.now() - started;
  if (MUTATING.has(name)) {
    await page.waitForTimeout(500); // let a reload start, if one is coming
    toolsBackAfterMs = await waitForTools(page);
  }
  const entry = {
    tool: name, input, ms, error,
    reloaded: navigations.length > navsBefore,
    toolsBackAfterMs,
    urlAfter: page.url(),
    raw, parsed: parse(raw),
  };
  log.push(entry);
  console.log(`${error ? 'FAIL' : 'ok  '} ${name.padEnd(16)} ${ms}ms` +
    (entry.reloaded ? ` | page reloaded, tools back after ${toolsBackAfterMs}ms` : ''));
  if (!error) save(`resp-${String(log.length).padStart(2, '0')}-${name}.json`, entry.parsed);
  return entry;
}

// Results usually carry their data as JSON text; read it, and keep anything else as it is.
function parse(raw) {
  if (!raw) return null;
  if (raw.structuredContent) return raw.structuredContent;
  const text = raw.content?.find(c => c.type === 'text')?.text;
  if (text === undefined) return raw;
  try { return JSON.parse(text); } catch { return text; }
}

// Pick variant ids out of the search result, preferring ones that are in stock.
function findVariants(obj, found = []) {
  if (Array.isArray(obj)) obj.forEach(o => findVariants(o, found));
  else if (obj && typeof obj === 'object') {
    const id = obj.variant_id ?? obj.variantId;
    if (id) found.push({ id: String(id), available: obj.available ?? obj.availableForSale ?? null, title: obj.title ?? null });
    Object.values(obj).forEach(v => findVariants(v, found));
  }
  return found;
}

// Start the local shop if that's what we're probing and it isn't running yet.
let shop = null;
if (BASE_URL === LOCAL && !(await fetch(LOCAL + '/api/cart').then(r => r.ok).catch(() => false))) {
  console.log('starting demo-shop on', LOCAL);
  shop = spawn(process.execPath, [fileURLToPath(new URL('../../demo-shop/server.js', import.meta.url))], { stdio: 'ignore' });
  for (let i = 0; i < 40 && !(await fetch(LOCAL + '/api/cart').then(r => r.ok).catch(() => false)); i++) {
    await new Promise(r => setTimeout(r, 250));
  }
}

const browser = await chromium.launch({
  channel: 'chrome',          // your installed Chrome (needs 149+)
  headless: process.env.PROBE_HEADLESS === '1', // headed by default so you can watch it
  args: ['--enable-features=WebMCP'],
});
const context = await browser.newContext({ locale: 'en-IN', viewport: { width: 1366, height: 900 } });
const page = await context.newPage();
const navigations = [];
page.on('framenavigated', f => {
  if (f === page.mainFrame()) navigations.push({ url: f.url(), at: new Date().toISOString() });
});
const meta = { startedAt: new Date().toISOString(), url: STORE_URL, reloadMode: RELOAD, browserVersion: browser.version() };

try {
  const resp = await page.goto(STORE_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  meta.httpStatus = resp?.status();
  meta.finalUrl = page.url();
  meta.title = await page.title();
  await page.screenshot({ path: path.join(OUT, '01-loaded.png') });

  // Tools appear shortly after the page loads; wait up to 30 seconds.
  let tools = [];
  for (let i = 0; i < 30 && tools.length === 0; i++) {
    tools = await page.webmcp.tools().catch(e => { meta.toolsError = e.message; return []; });
    if (!tools.length) await page.waitForTimeout(1000);
  }
  meta.toolCount = tools.length;
  meta.toolNames = tools.map(t => t.name).sort();
  save('tools.json', tools);
  console.log(`tools: ${tools.length} -> ${meta.toolNames.join(', ')}`);
  if (!tools.length) throw new Error('No WebMCP tools found (blocked, not loaded, or flag missing)');

  // 1. What an empty cart looks like
  await call(page, 'get_cart');
  await snapCart(page, '01-cart-start');

  // 2. Search, to find the two items (A and B) to put in the cart
  const search = await call(page, 'search_catalog', { catalog: { query: SEARCH_QUERY, pagination: { limit: 5 } } });
  const variants = findVariants(search.parsed);
  meta.variantsFound = variants;
  const usable = variants.filter(v => v.available !== false);
  const [A, B] = usable.length >= 2 ? usable : variants;
  meta.pickedA = A ?? null;
  meta.pickedB = B ?? null;

  // 3. One full round trip (create, read, update, cancel) to see every kind of response.
  if (A && B) {
    const gid = v => (v.id.startsWith('gid://') ? v.id : `gid://shopify/ProductVariant/${v.id}`);
    const checks = (meta.checks = {});
    try {
      // C: create with A
      const created = await call(page, 'create_cart', { cart: { line_items: [{ item: { id: gid(A) }, quantity: 1 }] } });
      checks.afterCreate_itemCount = created.parsed?.item_count ?? null;

      // R: read A, keep its line id
      const read = await call(page, 'get_cart');
      const lineA = findLineIds(read.parsed)[0];
      meta.lineIdA = lineA ?? null;
      checks.afterRead_itemCount = read.parsed?.item_count ?? null;
      checks.cartIdStable = created.parsed?.id === read.parsed?.id;
      meta.cartIdBeforeCancel = read.parsed?.id ?? null;
      checks.afterRead_uiBagCount = (await snapCart(page, '02-cart-with-A')).bagCount;

      // U: the new list replaces the cart, so send A again (with its line id) plus B
      const updated = await call(page, 'update_cart', {
        cart: {
          line_items: [
            { ...(lineA ? { id: lineA } : {}), item: { id: gid(A) }, quantity: 1 },
            { item: { id: gid(B) }, quantity: 1 },
          ],
        },
      });
      checks.afterUpdate_itemCount = updated.parsed?.item_count ?? null;
      checks.lineIdA_kept = findLineIds(updated.parsed).includes(lineA);

      const readAgain = await call(page, 'get_cart');
      checks.beforeCancel_itemCount = readAgain.parsed?.item_count ?? null;
      meta.cartIdBeforeCancel = readAgain.parsed?.id ?? meta.cartIdBeforeCancel;
      checks.beforeCancel_uiBagCount = (await snapCart(page, '03-cart-with-A-and-B')).bagCount;
    } finally {
      // D: cancel, then confirm empty
      const cancelled = await call(page, 'cancel_cart');
      checks.cancel_reportedPreviousCount = cancelled.parsed?.previous_item_count ?? null;
      const empty = await call(page, 'get_cart');
      checks.afterCancel_itemCount = empty.parsed?.item_count ?? null;
      checks.cartIdChangedAfterCancel = empty.parsed?.id !== meta.cartIdBeforeCancel;
      checks.afterCancel_uiBagCount = (await snapCart(page, '04-cart-empty')).bagCount;
    }
  } else {
    meta.note = 'Could not find two variant ids in search_catalog output: inspect calls.json';
  }
} catch (e) {
  meta.fatal = e.message;
  meta.botChallenge = await page.getByText(/verify you are human|connection needs to be verified/i)
    .count().then(n => n > 0).catch(() => null);
  console.error('FATAL:', e.message, meta.botChallenge ? '(bot verification page shown - stop and wait)' : '');
  await page.screenshot({ path: path.join(OUT, '99-error.png') }).catch(() => {});
} finally {
  meta.finishedAt = new Date().toISOString();
  meta.navigations = navigations;
  save('meta.json', meta);
  save('calls.json', log);
  await browser.close();
  shop?.kill();
  console.log(`\nSaved to ${OUT}`);
}

function findLineIds(obj, found = []) {
  const lines = obj?.line_items ?? obj?.lines ?? obj?.cart?.line_items ?? obj?.cart?.lines;
  if (Array.isArray(lines)) lines.forEach(l => l?.id && found.push(l.id));
  return found;
}
