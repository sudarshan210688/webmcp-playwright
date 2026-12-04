// Does the page offer exactly the tools the contract describes? A renamed tool, or a changed
// description, input or hint, fails here before it can confuse an agent.

import { test, expect } from '../../src/fixtures';
import { loadContract } from '../../src/contract/load';

// Playwright drops the "Hint" ending from hint names and may leave out hints that are false.
const normalise = (a: Record<string, unknown> | undefined) => ({
  readOnly: Boolean(a?.readOnly ?? a?.readOnlyHint),
  consequential: Boolean(a?.consequential ?? a?.consequentialHint),
  untrustedContent: Boolean(a?.untrustedContent ?? a?.untrustedContentHint),
});

test('The page offers exactly the tools in the contract', async ({ shop, contract }) => {
  const live = (await shop.tools()).map(t => t.name).sort();
  expect(live, 'live tool names').toEqual(contract.tools.map(t => t.name).sort());
});

for (const def of loadContract().tools) {
  test(`${def.name} looks exactly as the contract describes`, async ({ shop }) => {
    const live = (await shop.tools()).find(t => t.name === def.name);
    expect(live, `${def.name} is registered`).toBeDefined();

    expect.soft(live!.description, 'description').toBe(def.description);
    expect.soft(live!.inputSchema, 'inputSchema').toEqual(def.inputSchema);
    expect.soft(normalise(live!.annotations as any), 'annotations').toEqual(normalise(def.annotations));
  });
}
