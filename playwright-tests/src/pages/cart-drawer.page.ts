// The cart drawer that slides in from the right, as a person sees it.

import { test, expect, type Page } from '@playwright/test';

/** One line in the drawer. Each should match a line in the cart the tools return (rule R12). */
export interface DrawerLine {
  variantId: string;
  lineId: string;
  title: string;
  quantity: number;
}

export class CartDrawerPage {
  constructor(readonly page: Page) {}

  private get root() {
    return this.page.getByTestId('cart-drawer');
  }

  async isOpen(): Promise<boolean> {
    return this.root.evaluate(d => d.classList.contains('open'));
  }

  async open(): Promise<void> {
    if (!(await this.isOpen())) await this.page.getByTestId('bag-button').click();
    await expect(this.root).toHaveClass(/open/);
  }

  async close(): Promise<void> {
    await this.page.keyboard.press('Escape');
    await expect(this.root).not.toHaveClass(/open/);
  }

  /** The lines in the drawer, top to bottom. */
  async lines(): Promise<DrawerLine[]> {
    return this.page.getByTestId('cart-line').evaluateAll(items =>
      items.map(li => ({
        variantId: (li as HTMLElement).dataset.variantId ?? '',
        lineId: (li as HTMLElement).dataset.lineId ?? '',
        title: li.querySelector('.t')?.textContent?.trim() ?? '',
        quantity: Number(li.querySelector('[data-testid="line-qty"]')?.textContent ?? 0),
      })),
    );
  }

  /** The total at the bottom, e.g. "₹24,999.00". It should equal the cart's total_price.display (R12). */
  async total(): Promise<string> {
    return (await this.page.getByTestId('cart-total').innerText()).trim();
  }

  /** Add a picture of the drawer to the test report, then leave the drawer open or closed as it was. */
  async attachScreenshot(name: string): Promise<void> {
    const wasOpen = await this.isOpen();
    if (!wasOpen) await this.open();
    await test.info().attach(`cart: ${name}`, { body: await this.root.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    if (!wasOpen) await this.close();
  }
}
