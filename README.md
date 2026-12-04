# WebMCP Playground × Playwright

Testing the tools an AI agent can call on a web page, with Playwright and TypeScript.

![An agent's tool calls fill and empty the shop's cart](docs/images/crud-run.gif)

## What it does

- **A small shop** (`demo-shop/`) offers 6 WebMCP tools: an AI agent can search products and fill a
  cart by calling them, instead of clicking buttons.
- **A contract** (`contracts/`) describes every tool: its inputs, what it returns, its errors and its rules.
  Read it as a PDF: [WebMCP-Playground-Contract-v1.1.0.pdf](docs/contract/WebMCP-Playground-Contract-v1.1.0.pdf).
- **Playwright tests** (`playwright-tests/`) check that the shop does exactly what the contract says.

## Run it

You need Google Chrome 149+ and Node.js 20+.

```
cd playwright-tests
npm install
npm test
```

The tests start the shop for you. Expect **77 passed**. See the report with `npm run report`.

Everything else (trying the tools by hand, all commands, troubleshooting) is in [INSTALLATION.md](INSTALLATION.md).

## Folders

| Folder | What's in it |
|---|---|
| `demo-shop/` | The shop: mobiles, shoes and mobile covers, all made up. Start it with `npm start`. Its own install guide: [INSTALLATION.pdf](demo-shop/INSTALLATION.pdf). |
| `contracts/` | The contract: JSON (the file you edit), a YAML copy, and the schema the contract follows. |
| `playwright-tests/` | The tests. |
| `docs/` | The contract PDF, screenshots and a copy of the test report. |

## How the tests work

- **Contract checks:** the shop offers exactly the tools the contract describes, with the same
  descriptions, inputs and hints.
- **Behaviour checks:** every example in the contract runs as a test, bad input is refused, and the
  totals add up.
- **Journey:** search, add, update and empty the cart, checking after every step that the bag on
  screen matches what the tools say.

Tests use page objects for what a person sees (the bag count, the cart drawer) and one tool object
for what an agent calls. Checking that the two agree is then a single line.

**Two runs.** Some shops refresh the page after you add something to the cart. So the tests run twice:
once without the refresh and once with it, to prove the tools still work after the page reloads.

## Results

77 tests pass in about a minute and a half.

![Test report](docs/images/report.png)

A copy of the full report is in [docs/report/](docs/report/index.html).

## What testing found

- **Tools must check their own input.** The tests caught two tools accepting bad input; one even
  changed the cart. Both now refuse it.
- **Nothing asks the agent to confirm before changing the cart.** Real shops' cart tools work this way
  too, so the shop does the same and the tests report it.
- **Live shops block automated test runs** with a "verify you are human" check after a few tries.
  That's why this project tests its own local shop.

---

© 2026 Sudarshan Ramanujam
