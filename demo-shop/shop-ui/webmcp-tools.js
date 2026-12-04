// The shop's WebMCP tools: what an AI agent can call instead of clicking.
//
// Everything an agent reads about a tool (name, description, inputs, outputs, hints) comes from the
// contract file. This file only says what each tool does. If the two ever disagree, no tools are
// registered and the status bar explains why, so a mismatch can't go unnoticed.
//
// Open the page with ?reload=1 and it refreshes after every cart change, as some real shops do.
// The tools disappear for a moment and come back, so tests have to wait for them.
{
  const CONTRACT_URL = '/contracts/webmcp-playground.contract.json';
  const mc = document.modelContext ?? navigator.modelContext; // older Chrome versions used navigator.modelContext
  const statusEl = document.getElementById('webmcpStatus');
  const RELOAD = new URLSearchParams(location.search).get('reload') === '1';

  const setStatus = (text, bad = false) => {
    statusEl.textContent = text;
    statusEl.classList.toggle('off', bad);
  };

  // Every result carries the data twice: as text for the AI model, and as structured data for code.
  const result = (data, isError = false) => ({
    content: [{ type: 'text', text: JSON.stringify(data) }],
    structuredContent: data,
    ...(isError ? { isError: true } : {}),
  });

  // ---------- what each tool does ----------
  const handlers = {
    search_catalog: async ({ catalog }) =>
      result(await Shop.search(catalog?.query ?? '', catalog?.pagination?.limit ?? 5)),

    get_product: async ({ catalog }) => {
      const p = await Shop.product(catalog.id);
      if (p.error) return result({ messages: [{ type: 'error', code: 'product_not_found', content: `No product "${catalog.id}"` }] }, true);
      const wanted = catalog.selected_options ?? [];
      const selected = wanted.length
        ? p.variants.find(v => wanted.every(w => v.selected_options.some(o => o.name === w.name && o.value === w.value))) ?? null
        : null;
      return result({ ...p, selected_variant: selected });
    },

    get_cart: async () => result(await Shop.cart()),
    create_cart: async input => { const r = await Shop.create(input); return result(r.body, r.isError); },
    update_cart: async input => { const r = await Shop.update(input); return result(r.body, r.isError); },
    cancel_cart: async () => { const r = await Shop.cancel(); return result(r.body, r.isError); },
  };

  // Check the input against the tool's own input schema before doing anything (rule R13).
  // Returns the first problem it finds, in plain words, or null when the input is fine.
  function checkInput(schema, value, path = 'input') {
    const t = schema.type;
    const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
    if (t === 'object') {
      if (!isObj(value)) return `${path} must be an object`;
      for (const k of schema.required ?? []) if (value[k] === undefined) return `${path}.${k} is required`;
      for (const [k, sub] of Object.entries(schema.properties ?? {})) {
        if (value[k] === undefined) continue;
        const why = checkInput(sub, value[k], `${path}.${k}`);
        if (why) return why;
      }
      return null;
    }
    if (t === 'array') {
      if (!Array.isArray(value)) return `${path} must be an array`;
      if (schema.minItems !== undefined && value.length < schema.minItems) return `${path} needs at least ${schema.minItems} item(s)`;
      if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path} allows at most ${schema.maxItems} items`;
      for (let i = 0; i < value.length && schema.items; i++) {
        const why = checkInput(schema.items, value[i], `${path}[${i}]`);
        if (why) return why;
      }
      return null;
    }
    if (t === 'string' && typeof value !== 'string') return `${path} must be a string`;
    if (t === 'integer' && !Number.isInteger(value)) return `${path} must be an integer`;
    if (t === 'number' && typeof value !== 'number') return `${path} must be a number`;
    if (t === 'boolean' && typeof value !== 'boolean') return `${path} must be true or false`;
    if (schema.minimum !== undefined && value < schema.minimum) return `${path} must be >= ${schema.minimum}`;
    if (schema.maximum !== undefined && value > schema.maximum) return `${path} must be <= ${schema.maximum}`;
    return null;
  }

  // Turn an input problem into an error the agent can act on. Cart tools also return the cart,
  // unchanged, so the agent can see nothing happened. A bad quantity gets its own error code.
  async function invalidInput(def, why) {
    const code = /\.quantity /.test(why) && def.errors.some(e => e.code === 'invalid_quantity') ? 'invalid_quantity' : 'invalid_input';
    const m = { type: 'error', code, content: `${why} (see the ${def.name} inputSchema). Nothing changed.` };
    if (!def.mutating) return result({ messages: [m] }, true);
    const cart = await Shop.cart();
    return result({ ...cart, messages: [...(cart.messages ?? []), m] }, true);
  }

  // The contract reuses shared shapes by reference. Put the full shape in place of each reference,
  // so an agent sees everything about a tool without needing the rest of the contract.
  function inline(schema, defs, seen = []) {
    if (Array.isArray(schema)) return schema.map(s => inline(s, defs, seen));
    if (!schema || typeof schema !== 'object') return schema;
    if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#/$defs/')) {
      const name = schema.$ref.slice('#/$defs/'.length);
      if (!defs[name]) throw new Error(`Contract $ref to missing definition: ${name}`);
      if (seen.includes(name)) throw new Error(`Circular $ref: ${[...seen, name].join(' -> ')}`);
      const { $ref, ...rest } = schema;
      return { ...inline(defs[name], defs, [...seen, name]), ...inline(rest, defs, seen) };
    }
    return Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, inline(v, defs, seen)]));
  }

  // After each call, tell the page (for the "Agent called …" message) and, in reload mode, refresh it.
  function build(def, contract) {
    const run = handlers[def.name];
    return {
      name: def.name,
      description: def.description,
      inputSchema: def.inputSchema,
      outputSchema: inline(def.outputSchema, contract.$defs),
      annotations: def.annotations,
      execute: async input => {
        const started = performance.now();
        let out;
        try {
          const why = checkInput(def.inputSchema, input ?? {});
          out = why ? await invalidInput(def, why) : await run(input ?? {});
        } catch (e) {
          out = result({ messages: [{ type: 'error', code: 'tool_failed', content: String(e?.message ?? e) }] }, true);
        }
        window.dispatchEvent(new CustomEvent('webmcp:call', {
          detail: { name: def.name, ok: !out.isError, ms: Math.round(performance.now() - started) },
        }));
        if (def.mutating && RELOAD && !out.isError) setTimeout(() => location.reload(), 300);
        return out;
      },
    };
  }

  async function register() {
    if (!mc?.registerTool) {
      setStatus('WebMCP is not available in this browser. Use Chrome 149+ with WebMCP enabled (chrome://flags/#enable-webmcp-testing or --enable-features=WebMCP).', true);
      return;
    }

    let contract;
    try {
      const res = await fetch(CONTRACT_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      contract = await res.json();
    } catch (e) {
      setStatus(`WebMCP: could not load the contract (${CONTRACT_URL}): ${e.message}. No tools registered.`, true);
      return;
    }

    // Register nothing at all unless every contract tool has exactly one matching handler.
    const inContract = contract.tools.map(t => t.name);
    const noHandler = inContract.filter(n => !handlers[n]);
    const notInContract = Object.keys(handlers).filter(n => !inContract.includes(n));
    if (noHandler.length || notInContract.length) {
      const why = [
        noHandler.length && `no handler for ${noHandler.join(', ')}`,
        notInContract.length && `handler not in contract: ${notInContract.join(', ')}`,
      ].filter(Boolean).join('; ');
      setStatus(`WebMCP: contract mismatch (${why}). No tools registered.`, true);
      console.error('[webmcp] contract mismatch:', why);
      return;
    }

    let ok = 0;
    const failed = [];
    for (const def of contract.tools) {
      try {
        await mc.registerTool(build(def, contract));
        ok++;
      } catch (e) {
        failed.push(def.name);
        console.error('[webmcp] register failed:', def.name, e);
      }
    }
    const label = `contract ${contract.contract} ${contract.version}`;
    setStatus(
      `WebMCP: ${ok} of ${contract.tools.length} tools registered · ${label}` +
      (failed.length ? ` · failed: ${failed.join(', ')}` : '') +
      (RELOAD ? ' · reload mode on (page reloads after cart changes)' : '') + '.',
      failed.length > 0,
    );
    console.log(`[webmcp] ${ok} tools registered from ${label}`);
  }

  register();
}
