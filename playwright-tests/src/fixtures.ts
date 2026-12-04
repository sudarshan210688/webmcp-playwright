// What every test gets ready-made:
//   shop      the shop's tools, with the page already open and every tool registered
//   header    the "Bag (n)" button, as a person sees it
//   drawer    the cart drawer: its lines, total and screenshots
//   contract  the contract, already checked
// Each test runs in its own browser context, so it always starts with an empty cart.

import { test as base, expect } from '@playwright/test';
import { loadContract, type Contract } from './contract/load';
import { waitForTools } from './webmcp/client';
import { ShopTools } from './tools/shop.tools';
import { HeaderPage } from './pages/header.page';
import { CartDrawerPage } from './pages/cart-drawer.page';

export interface ShopOptions {
  /** Refresh the page after every cart change, as some shops do. */
  reloadMode: boolean;
}

export const test = base.extend<ShopOptions & { contract: Contract; shop: ShopTools; header: HeaderPage; drawer: CartDrawerPage }>({
  reloadMode: [false, { option: true }],

  contract: async ({}, use) => {
    await use(loadContract());
  },

  shop: async ({ page, reloadMode, contract }, use) => {
    await page.goto(reloadMode ? '/?reload=1' : '/');
    await waitForTools(page, contract.tools.map(t => t.name));
    const shop = new ShopTools(page, contract, reloadMode);
    await use(shop);
    // Empty the cart at the end, to leave the shop tidy.
    if (!page.isClosed()) await shop.call('cancel_cart').catch(() => {});
  },

  header: async ({ page }, use) => {
    await use(new HeaderPage(page));
  },

  drawer: async ({ page }, use) => {
    await use(new CartDrawerPage(page));
  },
});

export { expect };
export type { ShopTools } from './tools/shop.tools';
export type { DrawerLine } from './pages/cart-drawer.page';
