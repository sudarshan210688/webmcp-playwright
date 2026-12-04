// The top bar of the shop, as a person sees it.

import type { Page } from '@playwright/test';

export class HeaderPage {
  constructor(readonly page: Page) {}

  /** The number in "Bag (n)". It should always equal the cart's item_count (rule R12). */
  async bagCount(): Promise<number> {
    return Number(await this.page.getByTestId('bag-count').innerText());
  }

  /** Opens the cart drawer. */
  async openBag(): Promise<void> {
    await this.page.getByTestId('bag-button').click();
  }
}
