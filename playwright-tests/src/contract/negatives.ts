// Makes bad inputs on purpose, to check that a tool refuses them. Start from a good input and break
// it in exactly one place, so a failure points at one problem:
//   missing     leave out a required field
//   type        send the wrong kind of value (a number where text is expected, and so on)
//   minimum     go one below the smallest allowed number
//   maximum     go one above the largest allowed number
//   minItems    send one item fewer than allowed
//   maxItems    send one item more than allowed
// Only fields that are in the good input get changed.

import type { JsonSchema } from './load';

export interface NegativeCase {
  name: string;
  kind: 'missing' | 'type' | 'minimum' | 'maximum' | 'minItems' | 'maxItems';
  path: string;
  input: Record<string, unknown>;
}

type Json = any;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function wrongTypeFor(schema: JsonSchema): Json {
  switch (schema.type) {
    case 'string': return 12345;
    case 'integer':
    case 'number': return 'not-a-number';
    case 'boolean': return 'yes';
    case 'array': return 'not-an-array';
    case 'object': return 'not-an-object';
    default: return undefined;
  }
}

/** Change (or remove) one field deep inside a copy of the input, leaving the original alone. */
function withChange(root: Json, keys: (string | number)[], value: Json | undefined): Json {
  const copy = clone(root);
  let node = copy;
  for (const k of keys.slice(0, -1)) node = node[k];
  const last = keys[keys.length - 1];
  if (value === undefined) delete node[last];
  else node[last] = value;
  return copy;
}

const label = (keys: (string | number)[]) => keys.length ? keys.map(k => (typeof k === 'number' ? `[${k}]` : `.${k}`)).join('').slice(1) : '(root)';

export function generateNegatives(inputSchema: JsonSchema, validInput: Record<string, unknown>): NegativeCase[] {
  const cases: NegativeCase[] = [];

  const walk = (schema: JsonSchema, value: Json, keys: (string | number)[]) => {
    if (!schema || typeof schema !== 'object') return;

    if (keys.length) {
      const wrong = wrongTypeFor(schema);
      if (wrong !== undefined) cases.push({ name: `${label(keys)} has the wrong type`, kind: 'type', path: label(keys), input: withChange(validInput, keys, wrong) });
    }

    if ((schema.type === 'integer' || schema.type === 'number') && typeof value === 'number') {
      if (typeof schema.minimum === 'number')
        cases.push({ name: `${label(keys)} below minimum ${schema.minimum}`, kind: 'minimum', path: label(keys), input: withChange(validInput, keys, (schema.minimum as number) - 1) });
      if (typeof schema.maximum === 'number')
        cases.push({ name: `${label(keys)} above maximum ${schema.maximum}`, kind: 'maximum', path: label(keys), input: withChange(validInput, keys, (schema.maximum as number) + 1) });
    }

    if (schema.type === 'array' && Array.isArray(value)) {
      if (typeof schema.minItems === 'number' && (schema.minItems as number) > 0)
        cases.push({ name: `${label(keys)} with fewer than ${schema.minItems} item(s)`, kind: 'minItems', path: label(keys), input: withChange(validInput, keys, value.slice(0, (schema.minItems as number) - 1)) });
      if (typeof schema.maxItems === 'number' && value.length > 0)
        cases.push({ name: `${label(keys)} with more than ${schema.maxItems} items`, kind: 'maxItems', path: label(keys), input: withChange(validInput, keys, Array.from({ length: (schema.maxItems as number) + 1 }, () => clone(value[0]))) });
      if (schema.items && value.length > 0) walk(schema.items as JsonSchema, value[0], [...keys, 0]);
    }

    if (schema.type === 'object' && value && typeof value === 'object') {
      for (const req of (schema.required as string[] | undefined) ?? []) {
        if (req in value) cases.push({ name: `${label([...keys, req])} is missing`, kind: 'missing', path: label([...keys, req]), input: withChange(validInput, [...keys, req], undefined) });
      }
      const props = (schema.properties as Record<string, JsonSchema> | undefined) ?? {};
      for (const [k, sub] of Object.entries(props)) if (k in value) walk(sub, value[k], [...keys, k]);
    }
  };

  walk(inputSchema, validInput, []);
  return cases;
}
