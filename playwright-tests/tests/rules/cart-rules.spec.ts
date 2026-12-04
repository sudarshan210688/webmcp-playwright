// Cart rules that a single example can't show: where a new line goes (R3), whether the totals add
// up (R6), that no error ever changes the cart (R8), that reading never does (R9), and how search
// behaves (R11). The other rules are covered by the contract's examples (examples.spec.ts).

import { test, expect } from '../../src/fixtures';
import { givenCart } from '../../src/contract/examples';
import { cartState } from '../../src/contract/match';

const V = (n: number) => `gid://shopify/ProductVariant/${n}`;
const NOVA = V(50000000000101);      // ₹24,999 (Midnight Blue / 128 GB)
const NOVA_256 = V(50000000000102);  // ₹27,999 (Midnight Blue / 256 GB)
const LITE = V(50000000000201);      // ₹12,999
const STRIDE = V(50000000000501);    // ₹4,499
const CASE = V(50000000000801);      // ₹799
const SOLD_OUT = V(50000000000402);  // Pixelo A3 Coral, sold out
const line = (id: string, quantity = 1) => ({ item: { id }, quantity });
const codes = (r: { messages: { code: string }[] }) => r.messages.map(m => m.code);

test('R3: a new item goes to the top, and kept lines keep their ids', async ({ shop }) => {
  const cart = await givenCart(shop, [line(NOVA)]);
  const novaLine = cart.line_items[0].id;
  const r = await shop.call('update_cart', { cart: { line_items: [{ id: novaLine, item: { id: NOVA }, quantity: 1 }, line(LITE)] } });
  const ids = r.data.line_items.map((l: any) => l.id);
  expect(ids).toContain(novaLine);
  expect(r.data.line_items[0].item.id, 'new line first').toBe(LITE);
  expect(r.data.line_items[0].id).not.toBe(novaLine);
});

test('R6: item count and totals add up', async ({ shop }) => {
  const r = await shop.call('create_cart', { cart: { line_items: [line(NOVA_256, 2), line(CASE, 3), line(STRIDE, 1)] } });
  const c = r.data;
  const sumQty = c.line_items.reduce((s: number, l: any) => s + l.quantity, 0);
  expect(c.item_count, 'item_count = units').toBe(sumQty);
  expect(c.item_count).toBe(6);
  for (const l of c.line_items) expect(l.line_price.amount, `${l.item.title} line price`).toBe(l.item.unit_price.amount * l.quantity);
  const sum = c.line_items.reduce((s: number, l: any) => s + l.line_price.amount, 0);
  expect(c.total_price.amount).toBe(sum);
  expect(c.total_price.amount).toBe(2 * 2799900 + 3 * 79900 + 449900);
  expect(c.totals).toEqual([{ type: 'subtotal', amount: sum }, { type: 'total', amount: sum }]);
  expect(c.total_price.display).toBe('₹62,894.00');
});

test('R8: an error never changes the cart', async ({ shop }) => {
  const cart = await givenCart(shop, [line(NOVA)]);
  const attempts: [string, Record<string, unknown>, string][] = [
    ['create_cart', { cart: { line_items: [line(LITE)] } }, 'cart_not_empty'],
    ['update_cart', { cart: { line_items: [line(SOLD_OUT)] } }, 'sold_out'],
    ['update_cart', { cart: { line_items: [line('gid://shopify/Product/9100000000001')] } }, 'invalid_variant'],
    ['update_cart', { cart: { line_items: [line(LITE, 0)] } }, 'invalid_quantity'],
    ['update_cart', { id: cart.line_items[0].id, cart: { line_items: [] } }, 'cart_mismatch'],
  ];
  for (const [tool, input, code] of attempts) {
    const r = await shop.call(tool, input);
    expect.soft(r.isError, `${tool} ${code}: isError`).toBe(true);
    expect.soft(codes(r), `${tool} ${code}: code`).toContain(code);
    expect.soft(cartState(await shop.cart()), `${tool} ${code}: cart unchanged`).toEqual(cartState(cart));
  }
});

test('R9: reading never changes the cart', async ({ shop }) => {
  const cart = await givenCart(shop, [line(NOVA), line(STRIDE, 2)]);
  await shop.call('search_catalog', { catalog: { query: 'nova' } });
  await shop.call('get_product', { catalog: { id: 'nova-x1-5g' } });
  await shop.call('get_product', { catalog: { id: 'no-such-product' } });
  await shop.call('get_cart');
  expect(cartState(await shop.cart())).toEqual(cartState(cart));
});

test('R11: search ignores filler words and plurals, and offers an in-stock variant', async ({ shop }) => {
  const titles = async (query: string, limit = 10) =>
    (await shop.call('search_catalog', { catalog: { query, pagination: { limit } } })).data.products.map((p: any) => p.title);

  expect(await titles('show me shoes'), 'filler words ignored').toEqual(await titles('shoes'));
  expect(await titles('phones'), 'plural matches singular').toEqual(await titles('phone'));

  const ranked = await titles('nova cover');
  expect(ranked.slice(0, 2), 'products matching both words... or the most words come first').toEqual(['Nova X1 5G', 'Nova Lite 4G']);
  expect(ranked, 'one-word matches follow').toEqual(expect.arrayContaining(['Clear Armor Case', 'Leather Flip Cover']));

  const results = (await shop.call('search_catalog', { catalog: { query: 'mobile phone shoes cover', pagination: { limit: 10 } } })).data.products;
  expect(results).toHaveLength(10);
  for (const p of results) {
    const product = (await shop.call('get_product', { catalog: { id: p.id } })).data;
    const firstAvailable = product.variants.find((v: any) => v.available) ?? product.variants[0];
    expect.soft(p.variant_id, `${p.title}: variant_id is the first available variant`).toBe(firstAvailable.id);
    expect.soft(p.available, `${p.title}: available`).toBe(product.variants.some((v: any) => v.available));
  }
});
