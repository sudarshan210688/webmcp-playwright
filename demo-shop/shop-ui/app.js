// What a person sees and clicks: the product grid, the "Bag (n)" button and the cart drawer.
// It uses the same server calls as the WebMCP tools.
{
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = a => '₹' + (a / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let cart = null;

  // ---------- products ----------
  async function renderGrid(q = '') {
    const { products } = await Shop.search(q, 10);
    const details = await Promise.all(products.map(p => Shop.product(p.handle)));
    $('#grid').innerHTML = details.length
      ? details.map(cardHtml).join('')
      : `<p class="empty">No products match “${esc(q)}”.</p>`;
  }

  function cardHtml(p) {
    const avail = p.variants.filter(v => v.available);
    const single = p.variants.length === 1;
    const options = p.variants
      .map((v, i) => `<option value="${esc(v.id)}" ${v.available ? '' : 'disabled'} ${!avail.length && i === 0 ? 'selected' : ''}>${esc(v.title)} — ${esc(v.price.display)}${v.available ? '' : ' (sold out)'}</option>`)
      .join('');
    return `
      <article class="card" data-testid="product-card" data-handle="${esc(p.handle)}" id="p-${esc(p.handle)}">
        <img src="${esc(p.image)}" alt="${esc(p.title)}">
        <div class="body">
          <span class="meta">${esc(p.product_type)}</span>
          <h3>${esc(p.title)}</h3>
          <span class="price">${esc((avail[0] || p.variants[0]).price.display)}</span>
          ${single ? `<input type="hidden" value="${esc(p.variants[0].id)}">` : `<select aria-label="Choose ${esc(p.title)} option" data-testid="variant-select">${options}</select>`}
          <button class="add" type="button" data-testid="add-to-bag" ${avail.length ? '' : 'disabled'}>${avail.length ? 'Add to bag' : 'Sold out'}</button>
        </div>
      </article>`;
  }

  // The buttons follow the same rules an agent must: create the cart if it's empty,
  // otherwise send the whole new list of lines.
  async function addToBag(variantId) {
    const current = await Shop.cart();
    if (!current.line_items.length) return Shop.create({ cart: { line_items: [{ item: { id: variantId }, quantity: 1 }] } });
    const existing = current.line_items.find(l => l.item.id === variantId);
    const lines = current.line_items.map(l => ({ id: l.id, item: { id: l.item.id }, quantity: l === existing ? l.quantity + 1 : l.quantity }));
    if (!existing) lines.push({ item: { id: variantId }, quantity: 1 });
    return Shop.update({ cart: { line_items: lines } });
  }

  async function setQuantity(lineId, qty) {
    const current = await Shop.cart();
    const lines = current.line_items
      .map(l => ({ id: l.id, item: { id: l.item.id }, quantity: l.id === lineId ? qty : l.quantity }))
      .filter(l => l.quantity > 0);
    return lines.length ? Shop.update({ cart: { line_items: lines } }) : Shop.cancel();
  }

  // ---------- cart drawer + header ----------
  function renderCart(c) {
    cart = c;
    $('#bagCount').textContent = String(c?.item_count ?? 0);
    $('#cartTotal').textContent = c?.total_price?.display ?? inr(0);
    const lines = c?.line_items ?? [];
    $('#lines').innerHTML = lines.length
      ? lines.map(l => `
        <li data-testid="cart-line" data-variant-id="${esc(l.item.id)}" data-line-id="${esc(l.id)}">
          <img src="${esc(l.item.image)}" alt="">
          <div>
            <div class="t">${esc(l.item.title)}</div>
            <div class="v">${esc(l.item.variant_title)} · ${esc(l.item.unit_price.display)}</div>
            <div class="qty">
              <button type="button" data-step="-1" aria-label="Decrease">−</button>
              <span data-testid="line-qty">${l.quantity}</span>
              <button type="button" data-step="1" aria-label="Increase">+</button>
            </div>
          </div>
          <div>
            <div data-testid="line-price">${esc(l.line_price.display)}</div>
            <button type="button" class="rm" data-testid="remove-line">Remove</button>
          </div>
        </li>`).join('')
      : '<li class="empty" data-testid="cart-empty">Your bag is empty.</li>';
  }

  const openDrawer = open => {
    const d = $('#drawer');
    if (!open && d.contains(document.activeElement)) $('#bagBtn').focus(); // move focus out before hiding the drawer, so keyboard users don't get lost
    d.classList.toggle('open', open);
    $('#scrim').classList.toggle('open', open);
    d.inert = !open;
    d.setAttribute('aria-hidden', String(!open));
    if (open) $('#closeDrawer').focus();
  };

  // ---------- "Agent called …" messages, so you can see tool calls happen ----------
  window.addEventListener('webmcp:call', e => {
    const { name, ok, ms } = e.detail;
    const li = document.createElement('li');
    if (!ok) li.className = 'err';
    li.innerHTML = `Agent called <b>${esc(name)}</b> · ${ok ? 'ok' : 'error'} · ${ms} ms`;
    $('#activity').append(li);
    setTimeout(() => li.remove(), 6000);
  });

  // ---------- events ----------
  window.addEventListener('cart:changed', e => renderCart(e.detail));
  $('#grid').addEventListener('click', async e => {
    const btn = e.target.closest('.add');
    if (!btn) return;
    const card = btn.closest('.card');
    const variantId = card.querySelector('select, input[type=hidden]').value;
    btn.disabled = true;
    await addToBag(variantId);
    btn.disabled = false;
    openDrawer(true);
  });
  $('#lines').addEventListener('click', async e => {
    const li = e.target.closest('[data-testid=cart-line]');
    if (!li) return;
    const line = cart.line_items.find(l => l.id === li.dataset.lineId);
    if (e.target.matches('[data-step]')) await setQuantity(line.id, line.quantity + Number(e.target.dataset.step));
    if (e.target.matches('.rm')) await setQuantity(line.id, 0);
  });
  $('#emptyBag').addEventListener('click', () => Shop.cancel());
  $('#bagBtn').addEventListener('click', () => openDrawer(true));
  $('#closeDrawer').addEventListener('click', () => openDrawer(false));
  $('#scrim').addEventListener('click', () => openDrawer(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') openDrawer(false); });
  $('#searchForm').addEventListener('submit', e => { e.preventDefault(); renderGrid($('#q').value.trim()); });
  $('#filters').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === chip));
    renderGrid(chip.dataset.q);
  });

  // ---------- start ----------
  $('#drawer').inert = true;
  Shop.cart().then(renderCart);
  renderGrid().then(() => {
    const handle = location.pathname.match(/^\/products\/([\w-]+)/)?.[1];
    if (handle) {
      const card = document.getElementById(`p-${handle}`);
      card?.scrollIntoView({ block: 'center' });
      card?.classList.add('flash');
    }
  });
  if (location.pathname.startsWith('/cart')) openDrawer(true);
}
