// The first check: is everything ready? Chrome supports WebMCP, the shop is running, and the page
// offers every tool in the contract. If this fails, the other tests can't tell you anything useful.
//
// Writing a new test? Import { test, expect } from the fixtures and use:
//   shop.call('<tool>', input)                   to call a tool, as an agent would
//   header.bagCount(), drawer.lines(), drawer.total()   to read what a person sees
//   contract                                     for the tools, rules (R1–R13) and examples

import { test, expect } from '../src/fixtures';

test('Shop is ready, with every contract tool registered', async ({ shop, contract, header }) => {
  const live = (await shop.tools()).map(t => t.name).sort();
  expect(live).toEqual(contract.tools.map(t => t.name).sort());

  await expect(shop.page.getByTestId('webmcp-status')).toContainText(
    `${contract.tools.length} of ${contract.tools.length} tools registered · contract ${contract.contract} ${contract.version}`,
  );
  if (shop.reloadMode) await expect(shop.page.getByTestId('webmcp-status')).toContainText('reload mode on');

  const cart = await shop.cart();
  expect(cart.item_count).toBe(0);
  expect(await header.bagCount()).toBe(0);
});
