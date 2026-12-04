// Do the tools' hints tell an agent which ones are safe to call freely?
//   Fails the test: a tool that changes the cart but claims to be read-only, or a read-only tool
//                   that doesn't say so.
//   Reported only:  a tool that changes the cart without asking the agent to confirm first
//                   (consequentialHint). Real shops ship their cart tools this way, so the shop does
//                   too, and the report lists it as a finding instead of failing.

import { test, expect } from '../../src/fixtures';

const flag = (a: any, key: 'readOnly' | 'consequential') => Boolean(a?.[key] ?? a?.[`${key}Hint`]);

test('Safety audit: do the tool hints say which tools change the cart?', async ({ shop, contract }, testInfo) => {
  const live = await shop.tools();
  const rows = contract.tools.map(def => {
    const a = live.find(t => t.name === def.name)?.annotations;
    return { tool: def.name, mutating: def.mutating, readOnly: flag(a, 'readOnly'), consequential: flag(a, 'consequential') };
  });

  for (const r of rows) {
    if (r.mutating) expect.soft(r.readOnly, `${r.tool} changes the cart but claims readOnly`).toBe(false);
    else expect.soft(r.readOnly, `${r.tool} is read-only but is not marked readOnly`).toBe(true);
  }

  const findings = rows.filter(r => r.mutating && !r.consequential).map(r => r.tool);
  const expected = contract.tools.filter(t => t.mutating && !t.annotations.consequentialHint).map(t => t.name);
  expect(findings, 'findings match what the contract declares').toEqual(expected);

  await testInfo.attach('safety-audit.json', {
    body: JSON.stringify({ rows, findings, note: 'Mutating tools without consequentialHint: an agent gets no signal to confirm with the user first.' }, null, 2),
    contentType: 'application/json',
  });
  for (const tool of findings) {
    testInfo.annotations.push({ type: 'finding', description: `${tool} changes the cart but has no consequentialHint` });
  }
});
