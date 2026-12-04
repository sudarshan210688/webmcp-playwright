// A whole shopping trip through the tools: search, add a phone, read the cart, add shoes, read again,
// empty the cart. After every step, what a person sees (the bag count, the drawer lines and total)
// must match what the tool returned (R12), and a picture of the drawer goes into the report.

import { test, expect } from '../../src/fixtures';

test.describe('Cart journey', () => {
  test('Search, add, update and empty the cart; what you see matches the tools at every step', async ({ shop, header, drawer }) => {
    // Checks that the screen matches the cart the tool returned, line by line, in the same order (R12).
    const expectUiMatches = async (cart: any) => {
      await expect.poll(() => header.bagCount()).toBe(cart.item_count);
      await expect
        .poll(() => drawer.lines())
        .toEqual(
          cart.line_items.map((l: any) => ({
            variantId: l.item.id,
            lineId: l.id,
            title: l.item.title,
            quantity: l.quantity,
          })),
        );
      if (cart.line_items.length > 0) await expect.poll(() => drawer.total()).toBe(cart.total_price.display);
    };

    // 1. Start: the cart is empty
    const empty = await shop.call('get_cart');
    expect(empty.data.item_count).toBe(0);
    expect(empty.data.id).toBe('');
    expect(empty.data.total_price).toBeNull();
    expect(empty.data.messages.map((m: any) => m.code)).toContain('empty_cart');
    expect(await header.bagCount()).toBe(0);
    expect(await drawer.lines()).toEqual([]);
    await drawer.attachScreenshot('1 start (empty cart)');

    // 2. Search for a phone and take the first result
    const phones = await shop.call('search_catalog', { catalog: { query: 'phone', pagination: { limit: 3 } } });
    expect(phones.isError).toBe(false);
    expect(phones.data.products).toHaveLength(3);
    expect(phones.data.products.map((p: any) => p.title)).toEqual(['Nova X1 5G', 'Nova Lite 4G', 'Orbit Pro Max']);
    const phone = phones.data.products[0];
    expect(phone.title).toBe('Nova X1 5G');
    expect(phone.variant_id).toBe('gid://shopify/ProductVariant/50000000000101');
    expect(phone.id).toBe('gid://shopify/Product/9100000000001');
    expect(phone.price_range.amount).toBe(2499900);
    expect(await header.bagCount()).toBe(0); // searching doesn't touch the cart (R9)
    await drawer.attachScreenshot('2 after search phone');

    // 3. Search for shoes and take the Stride Runner (item B)
    const shoes = await shop.call('search_catalog', { catalog: { query: 'shoes', pagination: { limit: 10 } } });
    expect(shoes.isError).toBe(false);
    expect(shoes.data.products).toHaveLength(3);
    const byTitle = (t: string) => shoes.data.products.find((p: any) => p.title === t);
    expect(byTitle('Stride Runner').variant_id).toBe('gid://shopify/ProductVariant/50000000000501');
    expect(byTitle('Stride Runner').price_range.amount).toBe(449900);
    expect(byTitle('Court Classic Sneaker').variant_id).toBe('gid://shopify/ProductVariant/50000000000601');
    expect(byTitle('Court Classic Sneaker').price_range.amount).toBe(399900);
    expect(byTitle('Trail Grip Hiker').variant_id).toBe('gid://shopify/ProductVariant/50000000000701');
    expect(byTitle('Trail Grip Hiker').price_range.amount).toBe(599900);
    const shoe = byTitle('Stride Runner');
    await drawer.attachScreenshot('3 after search shoes');

    // 4. Create the cart with the phone (item A)
    const A = phone.variant_id;
    const B = shoe.variant_id;
    const created = await shop.call('create_cart', { cart: { line_items: [{ item: { id: A }, quantity: 1 }] } });
    expect(created.isError).toBe(false);
    const c1 = created.data;
    expect(c1.item_count).toBe(1);
    expect(c1.currency).toBe('INR');
    expect(c1.total_price.amount).toBe(2499900);
    expect(c1.total_price.display).toBe('₹24,999.00');
    expect(c1.line_items).toHaveLength(1);
    expect(c1.line_items[0].item.id).toBe(A);
    expect(c1.line_items[0].item.title).toBe('Nova X1 5G');
    expect(c1.line_items[0].item.variant_title).toBe('Midnight Blue / 128 GB');
    expect(c1.line_items[0].quantity).toBe(1);
    expect(c1.line_items[0].line_price.amount).toBe(2499900);
    expect(c1.line_items[0].id).toMatch(/^gid:\/\/shopify\/CartLine\//);
    expect(c1.id).toMatch(/^gid:\/\/shopify\/Cart\/.+\?key=[0-9a-f]{32}$/);
    expect(c1.messages.map((m: any) => m.code)).toContain('applied');
    // the screen matches the cart
    await expect.poll(() => header.bagCount()).toBe(c1.item_count);
    await expect.poll(() => header.bagCount()).toBe(1);
    await expect
      .poll(() => drawer.lines())
      .toEqual([{ variantId: A, lineId: c1.line_items[0].id, title: 'Nova X1 5G', quantity: 1 }]);
    await expect.poll(() => drawer.total()).toBe(c1.total_price.display);
    await expect.poll(() => drawer.total()).toBe('₹24,999.00');
    await drawer.attachScreenshot('4 after create_cart');

    // 5. Read the cart: same cart, and the screen still matches
    const got = await shop.call('get_cart');
    expect(got.isError).toBe(false);
    const c2 = got.data;
    const cartId = c2.id;
    const lineA = c2.line_items[0].id;
    expect(cartId).toBe(c1.id);
    expect(c2.item_count).toBe(1);
    expect(c2.total_price.amount).toBe(2499900);
    expect(lineA).toBe(c1.line_items[0].id);
    await expectUiMatches(c2);
    await drawer.attachScreenshot('5 after get_cart');

    // 6. Update: keep the phone (same line id) and add the shoes
    const updated = await shop.call('update_cart', {
      id: cartId,
      cart: {
        line_items: [
          { id: lineA, item: { id: A }, quantity: 1 },
          { item: { id: B }, quantity: 1 },
        ],
      },
    });
    expect(updated.isError).toBe(false);
    const c3 = updated.data;
    expect(c3.item_count).toBe(2);
    expect(c3.total_price.amount).toBe(2949800);
    expect(c3.total_price.amount).toBe(phone.price_range.amount + shoe.price_range.amount); // the total is the two prices added up (R6)
    expect(c3.total_price.display).toBe('₹29,498.00');
    expect(c3.line_items).toHaveLength(2);
    const lineAAfter = c3.line_items.find((l: any) => l.item.id === A);
    const lineBAfter = c3.line_items.find((l: any) => l.item.id === B);
    expect(lineAAfter.id).toBe(lineA); // the phone keeps its line id (R3)
    expect(lineBAfter.id).toMatch(/^gid:\/\/shopify\/CartLine\//);
    expect(lineBAfter.id).not.toBe(lineA);
    expect(lineBAfter.item.title).toBe('Stride Runner');
    expect(lineBAfter.item.variant_title).toBe('Navy / UK 7');
    // the new item (shoes) is listed first, then the phone (R3)
    expect(c3.line_items.map((l: any) => l.item.id)).toEqual([B, A]);
    expect(c3.messages.map((m: any) => m.code)).toContain('applied');
    await expectUiMatches(c3);
    await expect.poll(() => drawer.total()).toBe('₹29,498.00');
    await drawer.attachScreenshot('6 after update_cart');

    // 7. Read the cart again: the update stuck
    const persisted = await shop.call('get_cart');
    expect(persisted.isError).toBe(false);
    const c4 = persisted.data;
    expect(c4.item_count).toBe(2);
    expect(c4.total_price.amount).toBe(2949800);
    expect(c4.line_items.map((l: any) => l.id)).toEqual(c3.line_items.map((l: any) => l.id));
    await expectUiMatches(c4);
    await drawer.attachScreenshot('7 after get_cart (persistence)');

    // 8. Empty the cart
    const cancelled = await shop.call('cancel_cart');
    expect(cancelled.isError).toBe(false);
    expect(cancelled.data).toEqual({ cleared: true, previous_item_count: 2 }); // it reports how many items it removed (R7)
    await expect.poll(() => header.bagCount()).toBe(0);
    await expect.poll(() => drawer.lines()).toEqual([]);
    await drawer.attachScreenshot('8 after cancel_cart');

    // 9. Read the cart once more: empty
    const after = await shop.call('get_cart');
    expect(after.isError).toBe(false);
    const c5 = after.data;
    expect(c5.item_count).toBe(0);
    expect(c5.line_items).toEqual([]);
    expect(c5.total_price.amount).toBe(0);
    expect(c5.total_price.display).toBe('₹0.00');
    expect(c5.currency).toBe('INR');
    expect(c5.messages.map((m: any) => m.code)).toContain('empty_cart');
    expect(c5.id).toBe(cartId); // it's the same cart, just empty (R7)
    await expect.poll(() => header.bagCount()).toBe(0);
    await expect.poll(() => drawer.lines()).toEqual([]);
    await drawer.attachScreenshot('9 after get_cart (cancelled)');
  });
});
