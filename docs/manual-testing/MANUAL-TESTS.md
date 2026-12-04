# WebMCP Playground: Manual test cases

Step-by-step test cases for checking the shop by hand: its page, its 6 WebMCP tools, and that the two
always agree. Each case says what to do, what to type, and exactly what you should see.

The automated Playwright suite checks the same behaviour. Use these cases to explore, to demo, or to
check a change before writing an automated test for it.

## How to use this document

**Setup (once):**

1. Google Chrome (tested on 158). Open `chrome://flags/#enable-webmcp-testing`, set it to **Enabled**, then click **Relaunch**.
2. Start the shop: `cd demo-shop`, then `npm start`.
3. Open http://localhost:4173. For the reload cases (section G), open http://localhost:4173/?reload=1.

**Calling a tool by hand:** press **F12** and open the **Console** tab. Paste the two helpers below and
press Enter. (The first time, Chrome blocks pasting: type `allow pasting`, press Enter, then paste again.)

```js
async function tool(name, input = {}) {
  const t = (await document.modelContext.getTools()).find(t => t.name === name);
  if (!t) return `Tool not found: ${name}`;
  const out = await document.modelContext.executeTool(t, input);
  const raw = typeof out === 'string' ? JSON.parse(out) : out;
  return { isError: !!raw.isError, ...(raw.structuredContent ?? JSON.parse(raw.content[0].text)) };
}
async function tools() {
  console.table((await document.modelContext.getTools()).map(t => ({
    name: t.name, readOnly: t.annotations?.readOnlyHint, confirm: t.annotations?.consequentialHint })));
}
```

Then each test case gives a command to paste, for example `await tool('get_cart')`. The result appears
right below it; click the ▶ arrow to expand it. A short "Agent called …" message also appears at the
bottom left of the page.

Reloading the page (or opening a new window) clears the helpers, so paste them again afterwards.

You can also watch calls in **Application → WebMCP**: it lists the tools, and **Invoked tools** shows
each call with its input and output.

**Reading a result:**
- `isError` true means the tool refused the request.
- `messages[].code` says why (for example `cart_not_empty`).
- Cart results show `item_count` (number of units), `line_items` and `total_price.display`.

**Starting with an empty cart:** run `await tool('cancel_cart')`, click **Empty bag**, or open a new
private window (a cart that was never created). Every case below says which cart it starts from.

**Recording results:** write Pass or Fail, and what you saw if it failed, in the log at the end.

## Test data

| Name used below | Variant id | Price |
|---|---|---|
| **A**: Nova X1 5G, Midnight Blue / 128 GB | `gid://shopify/ProductVariant/50000000000101` | ₹24,999.00 |
| **B**: Stride Runner, Navy / UK 7 | `gid://shopify/ProductVariant/50000000000501` | ₹4,499.00 |
| **C**: Nova Lite 4G, Black | `gid://shopify/ProductVariant/50000000000201` | ₹12,999.00 |
| **D**: Orbit Pro Max, Graphite / 256 GB | `gid://shopify/ProductVariant/50000000000301` | ₹64,999.00 |
| **SOLD**: Pixelo A3, Coral (sold out) | `gid://shopify/ProductVariant/50000000000402` | ₹17,999.00 |
| **PRODUCT**: Nova X1 5G product id (not a variant) | `gid://shopify/Product/9100000000001` | |

Rule ids (R1, R2…) refer to the contract: `docs/contract/WebMCP-Playground-Contract-v1.1.0.pdf`.

---

## A. Setup and smoke

### MT-01 · The shop starts

**Steps:** In `demo-shop`, run `npm start`.

**Expected:** The terminal shows `WebMCP Playground on http://localhost:4173`.

### MT-02 · All tools are registered

**Steps:** Open http://localhost:4173 in Chrome.

**Expected:** The blue bar under the header reads **WebMCP: 6 of 6 tools registered · contract webmcp-playground 1.1.0.** The header shows **Bag (0)**.

### MT-03 · The page lists the 6 tools

**Steps:** In the Console, run:
```js
await tools()
```

**Expected:** A table with exactly these tools: `search_catalog`, `get_product`, `get_cart`, `create_cart`, `update_cart`, `cancel_cart`. (Application → WebMCP lists the same 6.)

### MT-04 · Tool hints say which tools change the cart

**Steps:** Look at the table from MT-03.

**Expected:** `readOnly` is true for `search_catalog`, `get_product` and `get_cart`, and false for `create_cart`, `update_cart` and `cancel_cart`. `confirm` is false for all 6.

**Note:** None of the three cart-changing tools asks the agent to confirm first (no consequential hint). This is expected, not a failure: real shops ship their cart tools the same way.

---

## B. The page, as a shopper uses it

### MT-05 · Search finds products

**Steps:** Type `shoes` in the search box and press Enter.

**Expected:** 3 products: Stride Runner, Court Classic Sneaker, Trail Grip Hiker.

### MT-06 · Search ignores filler words

**Steps:** Search for `show me shoes`.

**Expected:** The same 3 shoes as MT-05.

### MT-07 · No match

**Steps:** Search for `xyz`.

**Expected:** The grid shows **No products match “xyz”.**

### MT-08 · Filter chips

**Steps:** Click **Mobiles**, then **Shoes**, then **Mobile covers**, then **All**.

**Expected:** **Mobiles** shows 4 products, **Shoes** 3, **Mobile covers** 3, and **All** all 10.

### MT-09 · Sold-out product can't be added

**Steps:** Find **Silicone Grip Cover**.

**Expected:** Its button reads **Sold out** and can't be clicked.

### MT-10 · Add to bag

**Start:** empty cart.

**Steps:** On the **Nova X1 5G** phone card (not the covers, which also mention it), keep the first option (Midnight Blue / 128 GB) and click **Add to bag**.

**Expected:** The cart drawer opens. One line: Nova X1 5G, Midnight Blue / 128 GB, quantity 1. Total **₹24,999.00**. Header **Bag (1)**.

### MT-11 · Adding the same item again raises the quantity

**Start:** after MT-10.

**Steps:** Close the drawer and click **Add to bag** on Nova X1 5G again.

**Expected:** Still one line, now quantity 2. Total **₹49,998.00**. Header **Bag (2)**.

### MT-12 · Change quantity in the drawer

**Start:** after MT-11.

**Steps:** Click **−** once.

**Expected:** Quantity 1, total **₹24,999.00**, **Bag (1)**.

### MT-13 · Remove a line

**Start:** after MT-12.

**Steps:** Click **Remove** on the line.

**Expected:** The drawer shows **Your bag is empty.** Total **₹0.00**. **Bag (0)**.

### MT-14 · Empty bag

**Start:** add any two different products.

**Steps:** Open the drawer and click **Empty bag**.

**Expected:** **Your bag is empty.**, total **₹0.00**, **Bag (0)**.

### MT-15 · Close the drawer

**Steps:** Open the drawer, then press **Escape**. Open it again and click outside it.

**Expected:** It closes both times.

---

## C. Reading with the tools

### MT-16 · Search by keywords (R11)

**Start:** any cart.

**Steps:** In the Console, run:
```js
await tool('search_catalog', { catalog: { query: 'search mobile', pagination: { limit: 4 } } })
```

**Expected:** `isError` false, 4 products. The first is **Nova X1 5G** with `variant_id` `gid://shopify/ProductVariant/50000000000101`.

### MT-17 · Plural search

**Steps:** In the Console, run:
```js
await tool('search_catalog', { catalog: { query: 'shoes', pagination: { limit: 10 } } })
```

**Expected:** 3 products.

### MT-18 · No match

**Steps:** In the Console, run:
```js
await tool('search_catalog', { catalog: { query: 'xyz' } })
```

**Expected:** `isError` false, `products` is an empty list.

### MT-19 · Sold-out product is listed as unavailable

**Steps:** In the Console, run:
```js
await tool('search_catalog', { catalog: { query: 'silicone grip cover' } })
```

**Expected:** First product **Silicone Grip Cover** with `available` false.

### MT-20 · One product with all its variants

**Steps:** In the Console, run:
```js
await tool('get_product', { catalog: { id: 'gid://shopify/Product/9100000000001' } })
```

**Expected:** Title **Nova X1 5G**, 4 variants, `selected_variant` null.

### MT-21 · Pick a variant by its options

**Steps:** In the Console, run:
```js
await tool('get_product', { catalog: { id: 'pixelo-a3', selected_options: [{ name: 'Color', value: 'Coral' }] } })
```

**Expected:** `selected_variant.id` is `gid://shopify/ProductVariant/50000000000402`, with `available` false.

### MT-22 · Unknown product

**Steps:** In the Console, run:
```js
await tool('get_product', { catalog: { id: 'no-such-product' } })
```

**Expected:** `isError` true, message code `product_not_found`.

### MT-23 · Read an empty cart

**Start:** a new private window (a cart that was never created).

**Steps:** Paste the helpers, then run:
```js
await tool('get_cart')
```

**Expected:** `id` is `""`, `item_count` 0, `total_price` null, message code `empty_cart`.

### MT-24 · Reading never changes the cart (R9)

**Start:** cart with A.

**Steps:** Run the MT-16 and MT-20 commands, then `await tool('get_cart')`.

**Expected:** The cart is unchanged: **Bag (1)**, same line, same total.

---

## D. Cart CRUD with the tools

Run MT-25 to MT-31 in order, in one tab, starting from an empty cart (later steps use `cart` and `aLine` from MT-25). Check the page after every step (section F).

### MT-25 · Create (R1)

**Steps:** In the Console, run:
```js
cart = await tool('create_cart', { cart: { line_items: [{ item: { id: 'gid://shopify/ProductVariant/50000000000101' }, quantity: 1 }] } })
aLine = cart.line_items[0].id
```

**Expected:** `isError` false, message code `applied`, `item_count` 1, `currency` INR, total **₹24,999.00**. The second line saves A's line id (it starts with `gid://shopify/CartLine/`) as `aLine` for MT-27 and MT-28.

### MT-26 · Read

**Steps:** In the Console, run:
```js
await tool('get_cart')
```

**Expected:** The same cart: same `id`, one line with item A, `item_count` 1, total **₹24,999.00**.

### MT-27 · Update: keep A, add B (R2, R3)

**Steps:** In the Console, run:
```js
await tool('update_cart', { cart: { line_items: [{ id: aLine, item: { id: 'gid://shopify/ProductVariant/50000000000101' }, quantity: 1 }, { item: { id: 'gid://shopify/ProductVariant/50000000000501' }, quantity: 1 }] } })
```

**Expected:** message code `applied`, 2 lines, `item_count` 2, total **₹29,498.00**. A keeps the **same** line id. B is a new line and is listed **first**.

### MT-28 · Quantity means "this many", not "this many more" (R4)

**Steps:** In the Console, run:
```js
await tool('update_cart', { cart: { line_items: [{ id: aLine, item: { id: 'gid://shopify/ProductVariant/50000000000101' }, quantity: 2 }] } })
```

**Expected:** One line (B is gone, because the list replaces the whole cart), A with quantity 2, `item_count` 2, total **₹49,998.00**.

### MT-29 · Totals add up (R6)

**Steps:** In the Console, run:
```js
await tool('update_cart', { cart: { line_items: [{ item: { id: 'gid://shopify/ProductVariant/50000000000301' }, quantity: 2 }] } })
```

**Expected:** One line, D × 2, `item_count` 2, total **₹1,29,998.00** (2 × ₹64,999.00).

### MT-30 · Sending no lines changes nothing (R5)

**Steps:** In the Console, run:
```js
await tool('update_cart', { cart: {} })
```

**Expected:** `isError` false, message code `unchanged`, cart exactly as after MT-29.

### MT-31 · Delete (R7)

**Steps:** In the Console, run these one at a time:
```js
await tool('cancel_cart')
await tool('get_cart')
```

**Expected:** `cancel_cart` returns `cleared` true, `previous_item_count` 2. Then `get_cart` shows `item_count` 0, no lines, total ₹0.00, message code `empty_cart`, and the **same cart id** as `cart.id` from MT-25.

### MT-32 · An empty list empties the cart (R5)

**Start:** cart with A.

**Steps:** In the Console, run:
```js
await tool('update_cart', { cart: { line_items: [] } })
```

**Expected:** `isError` false, message code `empty_cart`, `item_count` 0.

### MT-33 · Cancel an empty cart

**Start:** a new private window.

**Steps:** Paste the helpers, then run:
```js
await tool('cancel_cart')
```

**Expected:** `cleared` true, `previous_item_count` 0.

---

## E. Errors never change the cart (R8, R13)

For every case: note the cart before, run the command, then check with `await tool('get_cart')` that **nothing changed**.

### MT-34 · Create when the cart already has items (R1)

**Start:** cart with A.

**Steps:** In the Console, run:
```js
await tool('create_cart', { cart: { line_items: [{ item: { id: 'gid://shopify/ProductVariant/50000000000201' }, quantity: 1 }] } })
```

**Expected:** `isError` true, code `cart_not_empty`, message "The cart already has items. Use update_cart to change it." Cart still holds only A.

### MT-35 · Product id instead of variant id

**Start:** empty cart.

**Steps:** In the Console, run:
```js
await tool('create_cart', { cart: { line_items: [{ item: { id: 'gid://shopify/Product/9100000000001' }, quantity: 1 }] } })
```

**Expected:** `isError` true, code `invalid_variant`. The message names the product and suggests a variant id to use instead. Cart still empty.

### MT-36 · Sold-out variant

**Start:** empty cart.

**Steps:** In the Console, run:
```js
await tool('create_cart', { cart: { line_items: [{ item: { id: 'gid://shopify/ProductVariant/50000000000402' }, quantity: 1 }] } })
```

**Expected:** `isError` true, code `sold_out`. Cart still empty.

### MT-37 · Quantity zero

**Start:** cart with A.

**Steps:** In the Console, run:
```js
await tool('update_cart', { cart: { line_items: [{ item: { id: 'gid://shopify/ProductVariant/50000000000201' }, quantity: 0 }] } })
```

**Expected:** `isError` true, code `invalid_quantity`. Cart still holds A.

### MT-38 · Wrong cart id

**Start:** cart with A.

**Steps:** In the Console, run:
```js
aLine = (await tool('get_cart')).line_items[0].id
await tool('update_cart', { id: aLine, cart: { line_items: [] } })
```

**Expected:** The first line reads A's line id; the second puts it in the top-level `id` by mistake. `isError` true, code `cart_mismatch`, with a hint that a line id was used. Cart still holds A.

### MT-39 · Bad input is refused: search (R13)

**Steps:** In the Console, run:
```js
await tool('search_catalog', { catalog: { query: 'phone', pagination: { limit: 11 } } })
```

**Expected:** `isError` true, code `invalid_input` (the limit must be 1 to 10).

### MT-40 · Bad input is refused: update (R13)

**Start:** cart with A.

**Steps:** In the Console, run:
```js
await tool('update_cart', { cart: 'A' })
```

**Expected:** `isError` true, code `invalid_input`. Cart still holds A.

---

## F. What you see matches the tools (R12)

### MT-41 · After every tool call

**When:** after each of MT-25 to MT-40.

**Check:**
- A message like **Agent called update_cart · ok · 4 ms** (or **· error ·**) appears at the bottom left.
- The header **Bag (n)** shows the cart's `item_count`.
- The drawer lists the same lines as `line_items`, in the same order, with the same quantities.
- The drawer total equals `total_price.display`.
- After an error (section E), the bag and drawer don't change.

### MT-42 · After using the page

**Start:** add any two products with the buttons.

**Steps:** In the Console, run:
```js
await tool('get_cart')
```

**Expected:** `line_items` match the drawer (same products, quantities and total), and `item_count` matches **Bag (n)**.

---

## G. Page refresh after cart changes (R10)

Open http://localhost:4173/?reload=1 for this section.

### MT-43 · Reload mode is on

**Expected:** The blue bar ends with **reload mode on (page reloads after cart changes).**

### MT-44 · A successful cart change refreshes the page

**Start:** empty cart.

**Steps:** Paste the helpers, then run the MT-25 command.

**Expected:** The page refreshes about a third of a second later. Afterwards the blue bar shows **6 of 6 tools registered** again, and the header shows **Bag (1)**.

### MT-45 · Errors and reads don't refresh the page

**Start:** cart with A.

**Steps:** Paste the helpers again (the page refreshed), then run these one at a time:
```js
await tool('create_cart', { cart: { line_items: [{ item: { id: 'gid://shopify/ProductVariant/50000000000201' }, quantity: 1 }] } })
await tool('get_cart')
await tool('search_catalog', { catalog: { query: 'nova' } })
```
(The first is an error, like MT-34.)

**Expected:** The page does not refresh for any of them.

### MT-46 · Tools come back after a refresh

**Steps:** Right after MT-44, wait one second, paste the helpers and run `await tool('get_cart')`.

**Expected:** It works and shows A. (Called in the split second during the refresh, a tool may briefly be "not found"; that's expected.)

---

## Execution log

| ID | Result (Pass / Fail) | Notes |
|---|---|---|
| MT-01 | | |
| MT-02 | | |
| MT-03 | | |
| MT-04 | | |
| MT-05 | | |
| MT-06 | | |
| MT-07 | | |
| MT-08 | | |
| MT-09 | | |
| MT-10 | | |
| MT-11 | | |
| MT-12 | | |
| MT-13 | | |
| MT-14 | | |
| MT-15 | | |
| MT-16 | | |
| MT-17 | | |
| MT-18 | | |
| MT-19 | | |
| MT-20 | | |
| MT-21 | | |
| MT-22 | | |
| MT-23 | | |
| MT-24 | | |
| MT-25 | | |
| MT-26 | | |
| MT-27 | | |
| MT-28 | | |
| MT-29 | | |
| MT-30 | | |
| MT-31 | | |
| MT-32 | | |
| MT-33 | | |
| MT-34 | | |
| MT-35 | | |
| MT-36 | | |
| MT-37 | | |
| MT-38 | | |
| MT-39 | | |
| MT-40 | | |
| MT-41 | | |
| MT-42 | | |
| MT-43 | | |
| MT-44 | | |
| MT-45 | | |
| MT-46 | | |

Tested by: ______________ Date: ______________ Chrome version: ______________

---

© 2026 Sudarshan Ramanujam
