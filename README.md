# WebMCP Playground × Playwright

![WebMCP Playground × Playwright](./WebMCP-Playground-banner.png)

![TypeScript](https://img.shields.io/badge/TypeScript-26282B?style=flat-square) ![6 WebMCP tools](https://img.shields.io/badge/6%20WebMCP%20tools-934A25?style=flat-square) ![77 tests](https://img.shields.io/badge/77%20tests-16645D?style=flat-square)

**A local shop where you can test what an AI agent can do in a browser.**

Six WebMCP tools let an agent search products and manage a cart. Playwright calls the tools directly, checks their responses against a shared contract and compares them with what a shopper sees. The tests run without an AI agent.

[Setup guide](INSTALLATION.md) · [Contract v1.1.0 (PDF)](docs/contract/WebMCP-Playground-Contract-v1.1.0.pdf) · [Saved test report](docs/report/)

## Run the suite

Use Google Chrome 149+ and Node.js 20+. The tests start the demo shop automatically.

```sh
git clone https://github.com/sudarshan210688/webmcp-playwright.git
cd webmcp-playwright/playwright-tests
npm install
npm test
npm run report
```

The repository’s recorded run shows **77 passing tests in about 90 seconds**. Compare your report with the [saved run](docs/report/) if you see a difference.

## Follow one cart journey

Search for a product, add it, change its quantity and empty the cart. After each step, compare the tool result with the bag count and cart drawer. The suite repeats the journey with a page refresh after adding an item to check that the tools remain usable.

```mermaid
flowchart TD
  A[Tool contract] --> B[Call a tool in Playwright]
  B --> C[Read the returned cart]
  B --> D[Inspect the visible cart]
  C --> E[Compare items and totals]
  D --> E
```

| Check | What a failure can reveal |
| --- | --- |
| Tool discovery | A missing tool or a change to its description, inputs or hints |
| Contract examples | An unexpected response or an incorrect total |
| Invalid input | A rejected request that still changes the cart |
| UI parity | A visible quantity that disagrees with the tool result |

## What the tests caught

Two tools accepted invalid input. One also changed the cart. Both now reject the invalid requests. When writing a negative test, capture the cart before the call and confirm it stays unchanged afterwards.

Cart changes in this local demo happen without a confirmation prompt. The suite reports that behaviour. Use the included fictional shop for repeatable runs.

## Explore the code

- [Demo shop](demo-shop/) and [manual setup (PDF)](demo-shop/INSTALLATION.pdf) for trying the tools yourself.
- [Contracts](contracts/) for the editable JSON, YAML copy and schema.
- [Playwright tests](playwright-tests/) for the tool object and UI page objects.
- [Documentation](docs/) for screenshots, the contract and test evidence.

To record a journey on another WebMCP-enabled application, see [ParityWright QA](https://github.com/sudarshan210688/paritywright).

© 2026 Sudarshan Ramanujam
