// Bad input on purpose. For every tool, each input broken in one place (see negatives.ts) must be
// refused with an error the tool documents, and the cart must stay exactly as it was (R8, R13).

import { test, expect } from '../../src/fixtures';
import { loadContract } from '../../src/contract/load';
import { prepareExample } from '../../src/contract/examples';
import { generateNegatives } from '../../src/contract/negatives';
import { cartState } from '../../src/contract/match';

for (const def of loadContract().tools) {
  const base = def.examples.find(e => !e.expect.isError);
  if (!base || !Object.keys(def.inputSchema.properties ?? {}).length) continue; // a tool with no inputs has nothing to break

  test(`${def.name} refuses bad input and leaves the cart alone`, async ({ shop }, testInfo) => {
    // The good input may need ids from a real cart, so set one up once to build the bad inputs from.
    const { input: validInput } = await prepareExample(shop, base);
    const cases = generateNegatives(def.inputSchema, validInput);
    expect(cases.length, 'generated at least one negative case').toBeGreaterThan(0);
    await shop.call('cancel_cart');

    const documented = def.errors.map(e => e.code);
    const results: { case: string; isError: boolean; codes: string[]; cartUnchanged: boolean }[] = [];
    for (const c of cases) {
      await test.step(c.name, async () => {
        const { before } = await prepareExample(shop, base); // every case starts from the same cart
        const r = await shop.call(def.name, c.input);
        const after = await shop.cart();
        const codes = r.messages.filter(m => m.type === 'error').map(m => m.code);
        const cartUnchanged = JSON.stringify(cartState(after)) === JSON.stringify(cartState(before));
        results.push({ case: c.name, isError: r.isError, codes, cartUnchanged });

        expect.soft(r.isError, `${c.name}: isError`).toBe(true);
        expect.soft(codes.length, `${c.name}: error message code`).toBeGreaterThan(0);
        for (const code of codes) expect.soft(documented, `${c.name}: code ${code} is in the tool's errors[]`).toContain(code);
        expect.soft(cartUnchanged, `${c.name}: cart unchanged`).toBe(true);
        await shop.call('cancel_cart');
      });
    }
    await testInfo.attach(`${def.name}-negatives.json`, { body: JSON.stringify(results, null, 2), contentType: 'application/json' });
  });
}
