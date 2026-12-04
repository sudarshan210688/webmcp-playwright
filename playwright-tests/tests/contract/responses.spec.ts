// L2 — requests and responses match the schemas.
// For every tool: take its first success example (and its first error example, when the tool has an
// errorOutputSchema), check the request against the page's live inputSchema and the contract's
// inputSchema, call the tool, then check structuredContent against the contract's output schema.

import { test, expect } from '../../src/fixtures';
import { loadContract } from '../../src/contract/load';
import { contractInputValidator, formatErrors, outputValidator, schemaValidator } from '../../src/contract/ajv';
import { prepareExample } from '../../src/contract/examples';

for (const def of loadContract().tools) {
  const success = def.examples.find(e => !e.expect.isError);
  const failure = def.errorOutputSchema ? def.examples.find(e => e.expect.isError) : undefined;

  for (const [kind, example] of [['success', success], ['error', failure]] as const) {
    if (!example) continue;

    test(`L2: ${def.name} ${kind} result matches the ${kind === 'success' ? 'outputSchema' : 'errorOutputSchema'} (${example.name})`, async ({ shop }, testInfo) => {
      const { input } = await prepareExample(shop, example);

      const liveSchema = (await shop.tools()).find(t => t.name === def.name)!.inputSchema as Record<string, unknown>;
      const liveCheck = schemaValidator(liveSchema);
      expect(liveCheck(input), `request vs live inputSchema: ${formatErrors(liveCheck.errors)}`).toBe(true);
      const contractCheck = contractInputValidator(def.name);
      expect(contractCheck(input), `request vs contract inputSchema: ${formatErrors(contractCheck.errors)}`).toBe(true);

      const result = await shop.call(def.name, input);
      await testInfo.attach(`${def.name}-${kind}.json`, { body: JSON.stringify({ input, result: result.data, ms: result.ms }, null, 2), contentType: 'application/json' });

      expect(result.isError, `isError (messages: ${JSON.stringify(result.messages)})`).toBe(kind === 'error');
      const check = outputValidator(def.name, kind === 'error');
      expect(check(result.data), `response vs contract: ${formatErrors(check.errors)}`).toBe(true);
    });
  }
}
