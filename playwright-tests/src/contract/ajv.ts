// Ajv checks data against the contract's JSON schemas. Set up once here and reused by every test.
// Output checks follow the contract's references to shared shapes (Money, Cart, …) automatically.

import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { loadContract, type JsonSchema } from './load';

const ajv = new Ajv2020({ strict: false, allErrors: true }); // don't fail on schema keywords Ajv doesn't recognise
addFormats(ajv);

let registered = false;
function registerContract(): void {
  if (registered) return;
  const { $schema, ...doc } = loadContract() as unknown as Record<string, unknown>; // $schema names our own contract format, which Ajv doesn't know
  ajv.addSchema({ ...doc, $id: 'contract' });
  registered = true;
}

const cache = new Map<string, ValidateFunction>();

function compileRef(key: string, ref: string): ValidateFunction {
  registerContract();
  let v = cache.get(key);
  if (!v) {
    v = ajv.compile({ $ref: ref });
    cache.set(key, v);
  }
  return v;
}

/** Checks a tool's result against the shape the contract promises (or its error shape, for errors). */
export function outputValidator(toolName: string, isError = false): ValidateFunction {
  const contract = loadContract();
  const index = contract.tools.findIndex(t => t.name === toolName);
  if (index < 0) throw new Error(`Tool "${toolName}" is not in the contract`);
  const field = isError ? 'errorOutputSchema' : 'outputSchema';
  if (!contract.tools[index][field]) throw new Error(`Tool "${toolName}" has no ${field} in the contract`);
  return compileRef(`${toolName}:${field}`, `contract#/tools/${index}/${field}`);
}

/** Checks an input against the tool's input schema in the contract. */
export function contractInputValidator(toolName: string): ValidateFunction {
  const index = loadContract().tools.findIndex(t => t.name === toolName);
  if (index < 0) throw new Error(`Tool "${toolName}" is not in the contract`);
  return compileRef(`${toolName}:inputSchema`, `contract#/tools/${index}/inputSchema`);
}

/** Checks data against any schema, for example one the live page reports. */
export function schemaValidator(schema: JsonSchema): ValidateFunction {
  return ajv.compile(schema);
}

/** Ajv's errors in one readable line, for test failure messages. */
export function formatErrors(errors: ErrorObject[] | null | undefined, max = 5): string {
  return (errors ?? [])
    .slice(0, max)
    .map(e => `${e.instancePath || '/'} ${e.message}${e.params && 'allowedValue' in e.params ? ` (${JSON.stringify(e.params.allowedValue)})` : ''}`)
    .join('; ');
}
