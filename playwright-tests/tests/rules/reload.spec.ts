// Rule R10. In reload mode the page refreshes after every cart change that works, and the tools come
// back. Errors and read-only calls never refresh it. In normal mode nothing refreshes.

import { test, expect } from '../../src/fixtures';
import { callTool, waitForTools } from '../../src/webmcp/client';
import { toolNames } from '../../src/contract/load';

const NOVA = 'gid://shopify/ProductVariant/50000000000101';
const LITE = 'gid://shopify/ProductVariant/50000000000201';

test('R10: the page refreshes only after a cart change that works, and only in reload mode', async ({ shop }) => {
  const page = shop.page;
  let loads = 0;
  page.on('load', () => loads++);
  const settle = () => page.waitForTimeout(1_000); // longer than the shop waits before refreshing (300 ms)

  const step = async (label: string, tool: string, input: Record<string, unknown>, reloads: boolean) => {
    const before = loads;
    const r = await callTool(page, tool, input, { expectReload: shop.reloadMode && reloads, waitFor: toolNames() });
    if (!(shop.reloadMode && reloads)) await settle();
    const ms = await waitForTools(page, toolNames());
    expect.soft(loads - before, `${label}: page loads`).toBe(shop.reloadMode && reloads ? 1 : 0);
    expect.soft((await page.webmcp.tools()).length, `${label}: tools registered again (${ms} ms)`).toBe(toolNames().length);
    return r;
  };

  await step('create_cart (success)', 'create_cart', { cart: { line_items: [{ item: { id: NOVA }, quantity: 1 }] } }, true);
  await step('create_cart (error: cart_not_empty)', 'create_cart', { cart: { line_items: [{ item: { id: LITE }, quantity: 1 }] } }, false);
  await step('get_cart (read-only)', 'get_cart', {}, false);
  await step('search_catalog (read-only)', 'search_catalog', { catalog: { query: 'nova' } }, false);
  await step('update_cart (success)', 'update_cart', { cart: { line_items: [{ item: { id: LITE }, quantity: 1 }] } }, true);
  await step('cancel_cart (success)', 'cancel_cart', {}, true);

  if (shop.reloadMode) await expect(page.getByTestId('webmcp-status')).toContainText('reload mode on');
  else await expect(page.getByTestId('webmcp-status')).not.toContainText('reload mode on');
});
