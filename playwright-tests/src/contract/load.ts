// Reads the contract once and makes sure it's well formed before any test uses it.
// Tests take tools, rules and examples from here, so they always match the current contract.

import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

// The contracts/ folder is shared by the shop and the tests. To try the tests against a changed copy
// of the contract (to see what fails), set WEBMCP_CONTRACT to that file.
const CONTRACTS_DIR = fileURLToPath(new URL('../../../contracts/', import.meta.url));
export const CONTRACT_PATH = process.env.WEBMCP_CONTRACT ? path.resolve(process.env.WEBMCP_CONTRACT) : path.join(CONTRACTS_DIR, 'webmcp-playground.contract.json');
export const CONTRACT_SCHEMA_PATH = path.join(CONTRACTS_DIR, 'contract.schema.json');

export type JsonSchema = Record<string, unknown>;

export interface CartLineInput {
  id?: string;
  item: { id: string };
  quantity: number;
}

export interface Example {
  name: string;
  given: { cart: CartLineInput[] };
  input: Record<string, unknown>;
  expect: {
    isError: boolean;
    match?: unknown;
    lengths?: Record<string, number>;
    messages?: string[];
    cartUnchanged?: boolean;
    keepsLineIds?: string[];
    then?: { tool: string; match?: unknown; keepsCartId?: boolean };
  };
}

export interface ToolDef {
  name: string;
  description: string;
  annotations: { readOnlyHint?: boolean; consequentialHint?: boolean; untrustedContentHint?: boolean };
  mutating: boolean;
  inputSchema: JsonSchema;
  outputSchema: JsonSchema;
  errorOutputSchema?: JsonSchema;
  errors: { code: string; when: string }[];
  rules: string[];
  examples: Example[];
}

export interface Rule {
  id: string;
  text: string;
  tools: string[];
}

export interface Contract {
  contract: string;
  version: string;
  page: string;
  rules: Rule[];
  tools: ToolDef[];
  $defs: Record<string, JsonSchema>;
}

let cached: Contract | undefined;

/** The contract, checked. If it's malformed, this throws and says what's wrong. */
export function loadContract(): Contract {
  if (cached) return cached;
  const contract = JSON.parse(fs.readFileSync(CONTRACT_PATH, 'utf8')) as Contract;
  const schema = JSON.parse(fs.readFileSync(CONTRACT_SCHEMA_PATH, 'utf8'));
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  if (!ajv.validate(schema, contract)) {
    const why = (ajv.errors ?? []).map(e => `${e.instancePath || '/'} ${e.message}`).join('; ');
    throw new Error(`Contract ${CONTRACT_PATH} is invalid: ${why}`);
  }
  cached = contract;
  return contract;
}

/** One tool, as the contract describes it. */
export function toolDef(name: string): ToolDef {
  const def = loadContract().tools.find(t => t.name === name);
  if (!def) throw new Error(`Tool "${name}" is not in the contract`);
  return def;
}

export const toolNames = (): string[] => loadContract().tools.map(t => t.name);
