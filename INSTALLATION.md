# Installation

## 1. Requirements

| What | Version | Check |
|---|---|---|
| Google Chrome | 149 or newer | `chrome://version` |
| Node.js | 20 or newer | `node -v` |

Playwright drives your installed Chrome (`channel: 'chrome'`), not a downloaded browser.

## 2. Enable WebMCP in Chrome (for manual checks)

1. Open `chrome://flags/#enable-webmcp-testing`
2. Set the flag to **Enabled**
3. Click **Relaunch**

The tests don't need this flag: Playwright starts Chrome with `--enable-features=WebMCP` itself.
You need it only to see and call the tools by hand.

## 3. Run the shop

The shop has its own, more detailed guide: `demo-shop/INSTALLATION.md` (also as `demo-shop/INSTALLATION.pdf`).

```
cd demo-shop
npm start
```

Open http://localhost:4173. The status bar should read
**"WebMCP: 6 of 6 tools registered · contract webmcp-playground 1.1.0"**.

In DevTools → Application → WebMCP you can see the 6 tools and call them.
Add `?reload=1` to the URL to make the page refresh after every cart change, as some real shops do.
The tools disappear for a moment and come back; the tests run once this way too.

The shop has no dependencies, so there is no `npm install` here. Stop it with Ctrl+C.

## 4. Install and run the tests

```
cd playwright-tests
npm install
npm test
```

No browser download is needed: the tests use your installed Chrome.
`npm test` starts the shop if it isn't running (or reuses the one from step 3).
Expect **77 passed**.

## 5. Commands

Run these in `playwright-tests/`.

| Command | What it does |
|---|---|
| `npm test` | All tests, both runs (with and without the page refresh) |
| `npm run test:normal` | Only the run without the page refresh |
| `npm run test:reload` | Only the run with the page refresh (behaviour tests and the journey) |
| `npm run report` | Open the HTML report of the last run |
| `npm run shop` | Start the shop from here |
| `npm run probe` | Walk through the CRUD flow once and save the real responses to `probe/output/` |
| `npm run check:contract` | Check the contract: its own schema, consistency, example inputs, the probe's real responses, the YAML copy (run `npm run probe` first) |
| `npm run contract:export` | Regenerate the YAML copy and the contract PDF after changing the contract |
| `npm run shop-guide:export` | Regenerate `demo-shop/INSTALLATION.pdf` after changing `demo-shop/INSTALLATION.md` |

Run one file or one test:

```
npx playwright test tests/journeys
npx playwright test -g "R6"
```

## 6. Changing the contract

1. Edit `contracts/webmcp-playground.contract.json` (the only file you edit).
2. `npm run contract:export` (updates the `.yaml` copy and the PDF in `docs/contract/`).
3. `npm run probe`, then `npm run check:contract`.
4. `npm test`.

The shop reads the contract when the page loads, so reload the page to see the change.

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| Status bar is red: "WebMCP is not available in this browser" | Chrome is older than 149, or the flag in step 2 is off (manual use only). |
| Status bar says "contract mismatch … No tools registered" | The shop's tool handlers and the contract disagree. Run `npm run check:contract` and fix the contract or the handler. |
| Tests fail with "Executable doesn't exist" for chrome | Install Google Chrome; Playwright uses the installed browser. |
| `Error: listen EADDRINUSE :4173` | Another shop is already running. Stop it, or just run the tests: they reuse it. |
| A tool is "not found" right after a cart change (`?reload=1`) | The page is still refreshing. In tests, call tools with `shop.call(...)`, which waits for them to come back; don't call `page.webmcp` directly. |
| `Cannot find module '@playwright/test'` (or `ajv`, `yaml`) | The packages aren't installed. Run `npm install` in `playwright-tests/`. |
| `check:contract` fails at step 4 | No probe output yet. Run `npm run probe` first. |
| `check:contract` says the YAML is out of date | Run `npm run contract:export`. |
| A test fails with ENOENT on a trace file | Two Playwright runs shared `test-results/`. Run one at a time. |

---

© 2026 Sudarshan Ramanujam
