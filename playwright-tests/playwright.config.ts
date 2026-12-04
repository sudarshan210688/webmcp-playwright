import { defineConfig } from '@playwright/test';
import type { ShopOptions } from './src/fixtures';

// Tests open the shop as localhost, because WebMCP only works on secure pages and browsers treat
// localhost as secure. The "is the shop up?" check uses 127.0.0.1, the only address the shop listens on.
const BASE_URL = 'http://localhost:4173';

export default defineConfig<ShopOptions>({
  testDir: './tests',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4, // each test has its own browser context, so its own cart
  retries: 0, // a flaky test should show up, not be hidden by a retry
  timeout: 30_000,
  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: BASE_URL,
    channel: 'chrome', // your installed Google Chrome (149+ has WebMCP)
    launchOptions: { args: ['--enable-features=WebMCP'] },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  webServer: {
    command: 'node ../demo-shop/server.js',
    url: 'http://127.0.0.1:4173/api/cart',
    reuseExistingServer: true,
    timeout: 20_000,
  },

  projects: [
    { name: 'normal', use: { reloadMode: false } },
    // The same tests again, with the page refreshing after every cart change (as some shops do).
    // Only behaviour can change because of a refresh, so this run covers the rules and the journey.
    { name: 'reload', use: { reloadMode: true }, testMatch: /(rules|journeys)[\\/].*\.spec\.ts$/ },
  ],
});
