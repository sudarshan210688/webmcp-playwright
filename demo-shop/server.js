// WebMCP Playground: a small practice shop whose cart tools behave like Shopify's.
// Start it with npm start, then open http://localhost:4173. No packages to install.
//
// Each browser session gets its own cart, kept here on the server (a cookie tells them apart).
// That's why every Playwright test starts with an empty cart: each test opens a new browser context.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { products, findProduct, findVariant } from './data/products.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SHOP_UI = path.join(ROOT, 'shop-ui'); // page, styles and WebMCP tools
const CONTRACTS = path.join(ROOT, '..', 'contracts'); // the tool contract, served to the page
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1'; // this machine only: not reachable from the network
const CURRENCY = 'INR';

const sessions = new Map(); // session id -> that shopper's cart (null until they add something)

// ---------- money and cart results (same shapes Shopify's tools return) ----------
const money = amount => ({
  amount,
  currency: CURRENCY,
  display: '₹' + (amount / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
});
const msg = (type, code, content) => ({ type, code, content });
const MSG_EMPTY = msg('info', 'empty_cart', 'The cart has no items. Use create_cart to add the first ones.');
const MSG_APPLIED = msg('info', 'applied', 'This is the cart as it now stands, after the change.');

function cartView(cart, messages = []) {
  if (!cart) {
    // A shopper who never added anything gets an empty cart with no id.
    return { id: '', item_count: 0, total_price: null, currency: '', totals: [], line_items: [], messages: [MSG_EMPTY, ...messages] };
  }
  const lines = cart.lines.map(l => {
    const { product, variant } = findVariant(l.variantId);
    const lineAmount = variant.price * l.quantity;
    return {
      id: `gid://shopify/CartLine/${l.lineId}?cart=${cart.token}`,
      quantity: l.quantity,
      line_price: money(lineAmount),
      totals: [{ type: 'subtotal', amount: lineAmount }, { type: 'total', amount: lineAmount }],
      item: {
        id: variant.id,
        title: product.title,
        variant_title: variant.title,
        handle: product.handle,
        url: `${product.url}?variant=${variant.id.split('/').pop()}`,
        image: product.image,
        unit_price: money(variant.price),
      },
    };
  });
  const total = lines.reduce((s, l) => s + l.line_price.amount, 0);
  const count = cart.lines.reduce((s, l) => s + l.quantity, 0);
  const base = {
    id: `gid://shopify/Cart/${cart.token}?key=${cart.key}`,
    item_count: count,
    total_price: money(total),
    currency: CURRENCY,
    line_items: lines,
  };
  if (!lines.length) return { ...base, totals: [{ type: 'total', amount: 0 }], messages: [MSG_EMPTY, ...messages] };
  return { ...base, totals: [{ type: 'subtotal', amount: total }, { type: 'total', amount: total }], messages };
}

const lineIdOf = gid => String(gid || '').match(/CartLine\/([^?]+)/)?.[1] || null;
const newCart = () => ({ token: crypto.randomBytes(12).toString('base64url'), key: crypto.randomBytes(16).toString('hex'), lines: [] });

// Check one requested line. Returns the cleaned-up line, or an error message the caller can show.
function checkLine(li, i) {
  const variantId = li?.item?.id;
  const q = li?.quantity;
  if (li?.id !== undefined && typeof li.id !== 'string') return { error: msg('error', 'invalid_input', `line_items[${i}].id must be a string CartLine GID (line_items[].id from a cart result); leave it out for a new item`) };
  if (typeof variantId !== 'string') return { error: msg('error', 'invalid_input', `line_items[${i}].item.id is required and must be a string ProductVariant GID such as gid://shopify/ProductVariant/50000000000101`) };
  if (!Number.isInteger(q) || q < 1) return { error: msg('error', 'invalid_quantity', `line_items[${i}].quantity must be an integer >= 1`) };
  const found = findVariant(variantId);
  if (!found) {
    // Sending a product id (or just a number) instead of a variant id is the most common mistake,
    // so the error says exactly which id to use instead.
    const asProduct = findProduct(variantId) || findProduct(`gid://shopify/Product/${variantId}`);
    const hint = asProduct
      ? ` "${variantId}" is the product id of ${asProduct.title}. Use a variant id instead, e.g. ${(asProduct.variants.find(v => v.available) || asProduct.variants[0]).id} (variant_id from search_catalog).`
      : ' item.id must be a ProductVariant GID such as gid://shopify/ProductVariant/50000000000101 (variant_id from search_catalog).';
    return { error: msg('error', 'invalid_variant', `No variant ${variantId}.${hint}`) };
  }
  if (!found.variant.available) return { error: msg('error', 'sold_out', `${found.product.title} (${found.variant.title}) is sold out`) };
  return { variantId, quantity: q, lineId: lineIdOf(li.id) };
}

// ---------- cart operations ----------
function createCart(s, body) {
  if (s.cart && s.cart.lines.length) {
    return { status: 200, isError: true, body: cartView(s.cart, [msg('error', 'cart_not_empty', 'The cart already has items. Use update_cart to change it.')]) };
  }
  const items = body?.cart?.line_items;
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
    return { status: 400, isError: true, body: cartView(s.cart, [msg('error', 'invalid_input', 'cart.line_items must hold 1 to 100 items')]) };
  }
  const checked = items.map(checkLine);
  const errs = checked.filter(c => c.error).map(c => c.error);
  if (errs.length) return { status: 400, isError: true, body: cartView(s.cart, errs) };
  const cart = s.cart || newCart();
  cart.lines = [];
  for (const c of checked) {
    const same = cart.lines.find(l => l.variantId === c.variantId);
    if (same) same.quantity += c.quantity;
    else cart.lines.unshift({ lineId: crypto.randomUUID(), variantId: c.variantId, quantity: c.quantity });
  }
  s.cart = cart;
  return { status: 200, body: cartView(cart, [MSG_APPLIED]) };
}

function updateCart(s, body) {
  if (body?.id && (!s.cart || body.id !== cartView(s.cart).id)) {
    const current = s.cart ? cartView(s.cart).id : '(no cart yet)';
    const hint = /CartLine\//.test(body.id)
      ? ' This is a cart LINE id: put it in cart.line_items[n].id, not in the top-level id (or leave the top-level id out).'
      : ' The top-level id is optional; leave it out to update the current cart.';
    return { status: 409, isError: true, body: cartView(s.cart, [msg('error', 'cart_mismatch', `id "${body.id}" does not match the current cart "${current}"; nothing changed.${hint}`)]) };
  }
  if (body?.cart === null || typeof body?.cart !== 'object' || Array.isArray(body.cart)) {
    return { status: 400, isError: true, body: cartView(s.cart, [msg('error', 'invalid_input', 'cart is required and must be an object, e.g. { "cart": { "line_items": [...] } }')]) };
  }
  const items = body.cart.line_items;
  if (items === undefined) return { status: 200, body: cartView(s.cart, [msg('info', 'unchanged', 'No line_items given; the cart is unchanged.')]) };
  if (!Array.isArray(items) || items.length > 100) {
    return { status: 400, isError: true, body: cartView(s.cart, [msg('error', 'invalid_input', 'cart.line_items must be an array of at most 100 items')]) };
  }
  const checked = items.map(checkLine);
  const errs = checked.filter(c => c.error).map(c => c.error);
  if (errs.length) return { status: 400, isError: true, body: cartView(s.cart, errs) };

  const cart = s.cart || newCart();
  const old = cart.lines;
  const next = [];
  for (const c of checked) {
    // The new list replaces the whole cart. A line sent with its id keeps that id,
    // and quantity means "this many", not "this many more".
    const byId = c.lineId && old.find(l => l.lineId === c.lineId);
    const already = next.find(l => l.variantId === c.variantId);
    if (already) { already.quantity = c.quantity; continue; }
    if (byId) next.push({ ...byId, variantId: c.variantId, quantity: c.quantity });
    else {
      const sameVariant = old.find(l => l.variantId === c.variantId);
      if (sameVariant) next.push({ ...sameVariant, quantity: c.quantity });
      else next.unshift({ lineId: crypto.randomUUID(), variantId: c.variantId, quantity: c.quantity });
    }
  }
  cart.lines = next;
  s.cart = cart;
  return { status: 200, body: cartView(cart, [MSG_APPLIED]) };
}

function cancelCart(s) {
  const previous = s.cart ? s.cart.lines.reduce((n, l) => n + l.quantity, 0) : 0;
  if (s.cart) s.cart.lines = [];
  return { status: 200, body: { cleared: true, previous_item_count: previous } };
}

// ---------- catalog ----------
// Filler words around the real search term ("search mobile", "show me shoes") are ignored.
const STOP = new Set(['a', 'an', 'the', 'for', 'me', 'my', 'and', 'or', 'with', 'of', 'in', 'to', 'show', 'find', 'search', 'get', 'list', 'buy', 'all', 'some', 'any', 'please']);
const stem = w => (w.length > 4 && w.endsWith('es') && !w.endsWith('shoes') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);

function searchCatalog(q = '', limit = 5) {
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w)).map(stem);
  // Products matching more of the search words come first. An empty search lists everything.
  const scored = products
    .map((p, i) => {
      const text = `${p.title} ${p.product_type} ${p.handle} ${p.tags}`.toLowerCase();
      return { p, i, score: words.filter(w => text.includes(w)).length };
    })
    .filter(x => !words.length || x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const hits = scored.map(x => x.p);
  return {
    products: hits.slice(0, limit).map(p => {
      const first = p.variants.find(v => v.available) || p.variants[0];
      const prices = p.variants.map(v => v.price);
      return {
        id: p.id, title: p.title, handle: p.handle,
        variant_id: first.id,
        url: p.url,
        price_range: money(Math.min(...prices)), // the cheapest variant's price
        image: p.image,
        available: p.variants.some(v => v.available),
        variant_count: p.variants.length,
        options: p.options,
        product_type: p.product_type,
        vendor: p.vendor,
      };
    }),
  };
}

function productDetail(p) {
  return {
    id: p.id, title: p.title, handle: p.handle, url: p.url, image: p.image,
    product_type: p.product_type, vendor: p.vendor, options: p.options,
    variants: p.variants.map(v => ({ id: v.id, title: v.title, available: v.available, price: money(v.price), selected_options: v.selected_options })),
  };
}

// ---------- http ----------
function session(req, res) {
  const sid = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([\w-]+)/)?.[1];
  if (sid && sessions.has(sid)) return sessions.get(sid);
  const id = crypto.randomUUID();
  const s = { cart: null };
  sessions.set(id, s);
  res.setHeader('Set-Cookie', `sid=${id}; Path=/; HttpOnly; SameSite=Lax`);
  return s;
}

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};

const readBody = req => new Promise(resolve => {
  let b = '';
  req.on('data', c => (b += c));
  req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve(null); } });
});

function svgFor(handle) {
  // Simple drawings for each kind of product (phone, shoe, cover), so the shop needs no image files.
  const p = findProduct(handle);
  const c = p?.color || '#4a63e7';
  const label = (p?.title || 'Product').replace(/[<&>]/g, '');
  const art = {
    phone: `<rect x="140" y="60" width="120" height="230" rx="22" fill="#161616"/><rect x="150" y="78" width="100" height="190" rx="12" fill="${c}"/>` +
      `<circle cx="200" cy="279" r="5" fill="#78a9ff"/><rect x="185" y="68" width="30" height="4" rx="2" fill="#78a9ff"/>`,
    shoe: `<path d="M80 250 C80 205 110 190 150 185 L205 140 C215 133 228 136 232 147 L250 190 C290 200 330 215 330 250 Z" fill="${c}" stroke="#161616" stroke-width="8" stroke-linejoin="round"/>` +
      `<rect x="72" y="248" width="266" height="22" rx="11" fill="#161616"/><path d="M190 165 L215 185 M200 155 L225 175" stroke="#161616" stroke-width="6" stroke-linecap="round"/>`,
    cover: `<rect x="135" y="55" width="130" height="240" rx="26" fill="${c}" stroke="#161616" stroke-width="8"/>` +
      `<rect x="155" y="75" width="44" height="52" rx="12" fill="#161616"/><circle cx="168" cy="90" r="7" fill="#78a9ff"/><circle cx="186" cy="112" r="7" fill="#78a9ff"/>`,
  }[p?.kind] || '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="${label}">` +
    `<rect width="400" height="400" fill="#f4f4f4"/><g transform="translate(0 25)">${art}</g></svg>`;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  const s = session(req, res);

  // The page's buttons and the WebMCP tools both use this API, so a person and an agent get the same rules.
  if (p === '/api/products' && req.method === 'GET') {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 5), 1), 10);
    return send(res, 200, searchCatalog(url.searchParams.get('q') || '', limit));
  }
  if (p.startsWith('/api/products/') && req.method === 'GET') {
    const prod = findProduct(decodeURIComponent(p.slice('/api/products/'.length)));
    return prod ? send(res, 200, productDetail(prod)) : send(res, 404, { error: 'product_not_found' });
  }
  if (p === '/api/cart' && req.method === 'GET') return send(res, 200, cartView(s.cart));
  if (p.startsWith('/api/cart/') && req.method === 'POST') {
    const body = await readBody(req);
    if (body === null) return send(res, 400, { isError: true, body: cartView(s.cart, [msg('error', 'invalid_json', 'Body is not valid JSON')]) });
    const op = p.slice('/api/cart/'.length);
    const r = op === 'create' ? createCart(s, body) : op === 'update' ? updateCart(s, body) : op === 'cancel' ? cancelCart(s) : null;
    if (!r) return send(res, 404, { error: 'unknown_operation' });
    return send(res, r.status, { isError: !!r.isError, body: r.body });
  }

  // The tool contract. The page builds its WebMCP tools from it, and anyone can download it here.
  const contractFile = p.match(/^\/contracts\/([\w.-]+\.json)$/);
  if (contractFile) {
    const file = path.join(CONTRACTS, contractFile[1]);
    if (!fs.existsSync(file)) return send(res, 404, { error: 'contract_not_found' });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return fs.createReadStream(file).pipe(res);
  }

  // Product pictures, drawn on the fly.
  const img = p.match(/^\/img\/([\w-]+)\.svg$/);
  if (img) { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(svgFor(img[1])); }

  // The page's files. Any other path (like /products/nova-x1-5g or /cart) gets the same single page.
  let file = path.join(SHOP_UI, p === '/' ? 'index.html' : p);
  if (!file.startsWith(SHOP_UI) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(SHOP_UI, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, HOST, () => console.log(`WebMCP Playground on http://localhost:${PORT}  (listening on ${HOST}; add ?reload=1 to mimic Shopify's page reload after cart changes)`));
