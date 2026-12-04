# WebMCP Playground: Installing the shop

WebMCP Playground is a small practice shop (mobiles, shoes and mobile covers, all made up) that offers
6 WebMCP tools. An AI agent, or you in Chrome's DevTools, can call these tools to search products and
fill a cart instead of clicking buttons.

This guide covers the shop only. To run the Playwright tests, see `INSTALLATION.md` at the top of the project.

## 1. What you need

| What | Version | Check |
|---|---|---|
| Node.js | 20 or newer | `node -v` |
| Google Chrome | 149 or newer | `chrome://version` |

The shop has no packages to install: there is no `npm install` step.

## 2. Turn on WebMCP in Chrome

1. Open `chrome://flags/#enable-webmcp-testing`
2. Set the flag to **Enabled**
3. Click **Relaunch**

You only need to do this once.

## 3. Start the shop

```
cd demo-shop
npm start
```

You should see:

```
WebMCP Playground on http://localhost:4173
```

Leave this window open while you use the shop. Press **Ctrl+C** to stop it.

## 4. Open the shop

Open **http://localhost:4173** in Chrome.

The blue bar under the header should say:

**WebMCP: 6 of 6 tools registered · contract webmcp-playground 1.1.0.**

If it's red instead, see section 8.

## 5. See and call the tools

1. Press **F12** to open DevTools.
2. Go to **Application → WebMCP**.
3. You'll see the 6 tools: `search_catalog`, `get_product`, `get_cart`, `create_cart`, `update_cart`, `cancel_cart`.
4. Pick a tool, type its input, and run it. For example, `search_catalog` with:

```
{ "catalog": { "query": "phone" } }
```

Each call shows a short "Agent called …" message at the bottom left of the page, and cart tools
update the bag and the cart drawer, just as if you had clicked.

A good first round trip:

1. `search_catalog` with `{ "catalog": { "query": "phone" } }`, and copy a `variant_id` from the result.
2. `create_cart` with `{ "cart": { "line_items": [ { "item": { "id": "<variant_id>" }, "quantity": 1 } ] } }`
3. `get_cart` with `{}`
4. `cancel_cart` with `{}`

The full description of every tool (inputs, results, errors, rules) is in the contract PDF:
`docs/contract/WebMCP-Playground-Contract-v1.1.0.pdf`.

## 6. Page refresh after cart changes

Open **http://localhost:4173/?reload=1** to make the page refresh after every cart change, as some real
shops do. The tools disappear for a moment and come back. The blue bar then ends with
"reload mode on".

## 7. Settings

| Setting | Default | How to change |
|---|---|---|
| Port | 4173 | Start with a different port, e.g. PowerShell: `$env:PORT=5000; npm start` |
| Who can reach it | This computer only (127.0.0.1) | Leave as is. The shop is for local practice, not for a network. |

Each browser window session has its own cart. To start again with an empty cart, use `cancel_cart`,
click **Empty bag**, or open a new private window. Stopping the shop clears every cart.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| `node` is not recognised | Install Node.js 20+ and open a new terminal. |
| `Error: listen EADDRINUSE :4173` | The shop is already running (perhaps started by the tests). Use that one, or stop it and start again. |
| The bar is red: "WebMCP is not available in this browser" | Chrome is older than 149, or the flag in section 2 is off. Update Chrome or turn the flag on and relaunch. |
| The bar says "contract mismatch … No tools registered" | The shop's tools and the contract file disagree. Undo the last change to `contracts/webmcp-playground.contract.json` or to `shop-ui/webmcp-tools.js`. |
| No WebMCP section in DevTools | Turn on the flag in section 2 and relaunch Chrome. |
| A tool is "not found" right after a cart change | You're on `?reload=1` and the page is refreshing. Wait a second and try again. |
| The page doesn't load | Check the shop window is still running and the address is http://localhost:4173. |

---

© 2026 Sudarshan Ramanujam
