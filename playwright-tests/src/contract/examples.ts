// Helpers for running the contract's examples. Each example says what the cart should hold first,
// and its input can use placeholders like {{lines[0].id}} that only get real ids once that cart exists.

import type { ShopTools } from '../tools/shop.tools';
import type { CartLineInput, Example } from './load';

/** Fill the cart with these lines (an empty list leaves it untouched) and return it. */
export async function givenCart(shop: ShopTools, lines: CartLineInput[]): Promise<any> {
  if (lines.length) {
    const r = await shop.call('create_cart', { cart: { line_items: lines } });
    if (r.isError) throw new Error(`Could not set up the example cart: ${JSON.stringify(r.messages)}`);
  }
  return shop.cart();
}

/** Swap the placeholders for the real ids from this cart. */
export function fillTemplates<T>(value: T, cart: any): T {
  const text = JSON.stringify(value)
    .replace(/\{\{lines\[(\d+)\]\.id\}\}/g, (_, n) => {
      const id = cart?.line_items?.[Number(n)]?.id;
      if (!id) throw new Error(`Example needs lines[${n}].id but the cart has ${cart?.line_items?.length ?? 0} line(s)`);
      return id;
    })
    .replace(/\{\{cart\.id\}\}/g, () => {
      if (!cart?.id) throw new Error('Example needs cart.id but no cart exists');
      return cart.id;
    });
  return JSON.parse(text);
}

/** Get the cart ready for an example. Returns the input to send and the cart as it was before. */
export async function prepareExample(shop: ShopTools, example: Example): Promise<{ input: Record<string, unknown>; before: any }> {
  const before = await givenCart(shop, example.given.cart);
  return { input: fillTemplates(example.input, before), before };
}
