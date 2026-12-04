// Every example written in the contract runs as its own test: set up the cart the example
// describes, send its input, and check the result is what the example promises. Each result is
// also checked against the shape the contract promises, so a wrong field type fails here too.

import { test, expect } from '../../src/fixtures';
import { loadContract } from '../../src/contract/load';
import { fillTemplates, prepareExample } from '../../src/contract/examples';
import { cartState, partialMatch } from '../../src/contract/match';
import { formatErrors, outputValidator } from '../../src/contract/ajv';

for (const def of loadContract().tools) {
  for (const example of def.examples) {
    test(`Example: ${def.name}, ${example.name}`, async ({ shop }, testInfo) => {
      const { input, before } = await prepareExample(shop, example);
      const result = await shop.call(def.name, input);
      const after = await shop.cart();
      const exp = example.expect;
      await testInfo.attach('call.json', { body: JSON.stringify({ input, result: result.data, after }, null, 2), contentType: 'application/json' });

      expect(result.isError, `isError (messages: ${JSON.stringify(result.messages)})`).toBe(exp.isError);

      const schema = outputValidator(def.name, exp.isError);
      expect.soft(schema(result.data), `response vs ${exp.isError ? 'errorOutputSchema' : 'outputSchema'}: ${formatErrors(schema.errors)}`).toBe(true);

      if (exp.match !== undefined) expect.soft(partialMatch(result.data, exp.match), 'match').toEqual([]);

      for (const [key, length] of Object.entries(exp.lengths ?? {})) {
        expect.soft(result.data?.[key]?.length, `${key}.length`).toBe(length);
      }

      const codes = result.messages.map(m => m.code);
      for (const code of exp.messages ?? []) expect.soft(codes, `message ${code}`).toContain(code);

      if (exp.cartUnchanged) expect.soft(cartState(after), 'cart unchanged').toEqual(cartState(before));

      for (const id of fillTemplates(exp.keepsLineIds ?? [], before)) {
        expect.soft(result.data.line_items.map((l: any) => l.id), `line id ${id} kept`).toContain(id);
      }

      if (exp.then) {
        const next = exp.then.tool === 'get_cart' ? after : (await shop.call(exp.then.tool)).data;
        if (exp.then.match !== undefined) expect.soft(partialMatch(next, exp.then.match), `then ${exp.then.tool} match`).toEqual([]);
        if (exp.then.keepsCartId) expect.soft(next.id, 'cart id kept').toBe(before.id);
      }
    });
  }
}
