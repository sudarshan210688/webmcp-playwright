// Talks to the shop's server. The page (app.js) and the WebMCP tools (webmcp-tools.js) both use it,
// so a person clicking and an agent calling tools always get the same rules.

window.Shop = (() => {
  const get = url => fetch(url, { credentials: 'same-origin' }).then(r => r.json());
  const post = (url, body) =>
    fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    }).then(r => r.json()); // gives back { isError, body }

  const changed = cart => window.dispatchEvent(new CustomEvent('cart:changed', { detail: cart }));

  async function mutate(op, body) {
    const r = await post(`/api/cart/${op}`, body);
    // Cancelling only says how many items were removed, so read the cart again to redraw the page.
    changed(op === 'cancel' ? await get('/api/cart') : r.body);
    return r;
  }

  return {
    search: (q = '', limit = 5) => get(`/api/products?q=${encodeURIComponent(q)}&limit=${limit}`),
    product: idOrHandle => get(`/api/products/${encodeURIComponent(idOrHandle)}`),
    cart: () => get('/api/cart'),
    create: body => mutate('create', body),
    update: body => mutate('update', body),
    cancel: () => mutate('cancel', {}),
  };
})();
