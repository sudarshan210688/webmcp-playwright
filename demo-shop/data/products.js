// The shop's products: mobiles, shoes and mobile covers. Every brand and model is made up.
// Prices are in paise (2499900 = ₹24,999.00), so money is never a rounding problem.
// IDs look like Shopify's (gid://shopify/...), so the same tests would read naturally against a real store.

const VENDOR = 'WebMCP Playground';

const raw = [
  // ---------- Mobiles ----------
  { n: 1, title: 'Nova X1 5G', handle: 'nova-x1-5g', type: 'Mobiles', kind: 'phone', price: 2499900, color: '#2f4fc2',
    tags: 'mobile phone smartphone 5g',
    options: [{ name: 'Color', values: ['Midnight Blue', 'Silver'] }, { name: 'Storage', values: ['128 GB', '256 GB'] }],
    priceAdd: { '256 GB': 300000 } },
  { n: 2, title: 'Nova Lite 4G', handle: 'nova-lite-4g', type: 'Mobiles', kind: 'phone', price: 1299900, color: '#3aa57a',
    tags: 'mobile phone smartphone 4g budget',
    options: [{ name: 'Color', values: ['Black', 'Mint'] }] },
  { n: 3, title: 'Orbit Pro Max', handle: 'orbit-pro-max', type: 'Mobiles', kind: 'phone', price: 6499900, color: '#1f2937',
    tags: 'mobile phone smartphone flagship',
    options: [{ name: 'Color', values: ['Graphite'] }, { name: 'Storage', values: ['256 GB', '512 GB'] }],
    priceAdd: { '512 GB': 1000000 }, soldOut: ['Graphite / 512 GB'] },
  { n: 4, title: 'Pixelo A3', handle: 'pixelo-a3', type: 'Mobiles', kind: 'phone', price: 1799900, color: '#4a63e7',
    tags: 'mobile phone smartphone camera',
    options: [{ name: 'Color', values: ['Blue', 'Coral'] }], soldOut: ['Coral'] },

  // ---------- Shoes ----------
  { n: 5, title: 'Stride Runner', handle: 'stride-runner', type: 'Shoes', kind: 'shoe', price: 449900, color: '#2f4fc2',
    tags: 'shoes running sports trainers',
    options: [{ name: 'Color', values: ['Navy', 'White'] }, { name: 'Size', values: ['UK 7', 'UK 8', 'UK 9', 'UK 10'] }],
    soldOut: ['Navy / UK 10'] },
  { n: 6, title: 'Court Classic Sneaker', handle: 'court-classic-sneaker', type: 'Shoes', kind: 'shoe', price: 399900, color: '#e5e7eb',
    tags: 'shoes sneakers casual',
    options: [{ name: 'Size', values: ['UK 6', 'UK 7', 'UK 8', 'UK 9'] }] },
  { n: 7, title: 'Trail Grip Hiker', handle: 'trail-grip-hiker', type: 'Shoes', kind: 'shoe', price: 599900, color: '#b7791f',
    tags: 'shoes hiking trekking outdoor',
    options: [{ name: 'Size', values: ['UK 8', 'UK 9', 'UK 10'] }] },

  // ---------- Mobile covers ----------
  { n: 8, title: 'Clear Armor Case', handle: 'clear-armor-case', type: 'Mobile covers', kind: 'cover', price: 79900, color: '#9db4ff',
    tags: 'mobile cover case back cover clear',
    options: [{ name: 'Model', values: ['Nova X1 5G', 'Pixelo A3', 'Orbit Pro Max'] }] },
  { n: 9, title: 'Leather Flip Cover', handle: 'leather-flip-cover', type: 'Mobile covers', kind: 'cover', price: 149900, color: '#a0612e',
    tags: 'mobile cover case flip leather',
    options: [{ name: 'Model', values: ['Nova X1 5G', 'Orbit Pro Max'] }, { name: 'Color', values: ['Tan', 'Black'] }] },
  { n: 10, title: 'Silicone Grip Cover', handle: 'silicone-grip-cover', type: 'Mobile covers', kind: 'cover', price: 59900, color: '#f2b84b',
    tags: 'mobile cover case silicone',
    options: [{ name: 'Model', values: ['Nova Lite 4G', 'Pixelo A3'] }], soldOutAll: true },
];

// Every combination of options (colour × storage, colour × size) becomes one variant you can buy.
function combos(options) {
  return options.reduce((acc, o) => acc.flatMap(a => o.values.map(v => [...a, v])), [[]]);
}

export const products = raw.map(p => {
  const variants = combos(p.options).map((vals, i) => {
    const title = vals.length ? vals.join(' / ') : 'Default Title';
    return {
      id: `gid://shopify/ProductVariant/${50000000000000 + p.n * 100 + i + 1}`,
      title,
      selected_options: p.options.map((o, k) => ({ name: o.name, value: vals[k] })),
      price: p.price + vals.reduce((s, v) => s + (p.priceAdd?.[v] ?? 0), 0),
      available: !(p.soldOutAll || (p.soldOut || []).includes(title)),
    };
  });
  return {
    id: `gid://shopify/Product/${9100000000000 + p.n}`,
    title: p.title,
    handle: p.handle,
    url: `/products/${p.handle}`,
    image: `/img/${p.handle}.svg`,
    color: p.color,
    kind: p.kind,
    tags: p.tags,
    product_type: p.type,
    vendor: VENDOR,
    options: p.options,
    variants,
  };
});

export function findProduct(idOrHandle = '') {
  const key = String(idOrHandle).replace(/^\/?products\//, '');
  return products.find(p => p.id === idOrHandle || p.handle === key) || null;
}

export function findVariant(variantId) {
  for (const p of products) {
    const v = p.variants.find(x => x.id === variantId);
    if (v) return { product: p, variant: v };
  }
  return null;
}
