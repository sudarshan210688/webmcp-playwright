// Checks the contract itself before any test uses it. Run: npm run check:contract (after npm run probe).
//
// 1. The contract has the right structure (contracts/contract.schema.json).
// 2. It agrees with itself: tool names are unique, every rule and error code it mentions exists.
// 3. Every schema in it works, and every example input is valid input.
// 4. The real responses the probe saved match the shapes the contract promises.
// 5. The YAML copy still matches the JSON (regenerate it with npm run contract:export).
// Any failure ends with exit code 1.

import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import YAML from 'yaml';

const HERE = path.dirname(fileURLToPath(import.meta.url)); // playwright-tests/scripts
const CONTRACT = path.join(HERE, '../../contracts/webmcp-playground.contract.json');
const SCHEMA = path.join(HERE, '../../contracts/contract.schema.json');
const PROBE = path.join(HERE, '../probe/output/calls.json');
const YAML_FILE = path.join(HERE, '../../contracts/webmcp-playground.contract.yaml');

let failures = 0;
const ok = msg => console.log(`  ok    ${msg}`);
const fail = (msg, detail) => { failures++; console.log(`  FAIL  ${msg}`); if (detail) console.log(`        ${detail}`); };
const errText = errors => (errors || []).slice(0, 3).map(e => `${e.instancePath || '/'} ${e.message}`).join('; ');

const contract = JSON.parse(fs.readFileSync(CONTRACT, 'utf8'));
const metaSchema = JSON.parse(fs.readFileSync(SCHEMA, 'utf8'));

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);

// ---------- 1. contract shape ----------
console.log('\n1. Contract file against contract.schema.json');
const validContract = ajv.validate(metaSchema, contract);
validContract ? ok(`${contract.contract} v${contract.version}: ${contract.tools.length} tools, ${contract.rules.length} rules`)
              : fail('contract does not match contract.schema.json', errText(ajv.errors));

// ---------- 2. consistency ----------
console.log('\n2. Internal consistency');
const names = contract.tools.map(t => t.name);
new Set(names).size === names.length ? ok('tool names are unique') : fail('duplicate tool names', names.join(', '));
const ruleIds = new Set(contract.rules.map(r => r.id));
for (const r of contract.rules) {
  const unknown = r.tools.filter(n => !names.includes(n));
  if (unknown.length) fail(`rule ${r.id} names unknown tools`, unknown.join(', '));
}
const knownCodes = new Set(contract.$defs.Message.properties.code.enum);
for (const t of contract.tools) {
  const badRules = t.rules.filter(id => !ruleIds.has(id));
  if (badRules.length) fail(`${t.name}: unknown rule ids`, badRules.join(', '));
  const badCodes = t.errors.map(e => e.code).filter(c => !knownCodes.has(c));
  if (badCodes.length) fail(`${t.name}: error codes missing from Message.code enum`, badCodes.join(', '));
  for (const ex of t.examples) {
    const bad = (ex.expect.messages || []).filter(c => !knownCodes.has(c));
    if (bad.length) fail(`${t.name} / "${ex.name}": unknown message codes`, bad.join(', '));
    if (ex.expect.isError && !(ex.expect.messages || []).some(c => t.errors.some(e => e.code === c)))
      fail(`${t.name} / "${ex.name}": error example expects no documented error code`);
  }
  if (t.mutating !== t.rules.includes('R10')) fail(`${t.name}: mutating=${t.mutating} but R10 link is ${t.rules.includes('R10')}`);
}
if (!failures) ok('rule ids, error codes, example codes and R10 links are consistent');

// ---------- 3. schemas compile; example inputs are valid ----------
console.log('\n3. Schemas compile; example inputs are valid input');
const { $schema, ...contractDoc } = contract; // $schema names our own contract format, which Ajv doesn't know
ajv.addSchema({ ...contractDoc, $id: 'contract' });
const outputValidator = {};
const placeholders = {
  '{{lines[0].id}}': 'gid://shopify/CartLine/00000000-0000-0000-0000-000000000000?cart=example',
  '{{cart.id}}': 'gid://shopify/Cart/example?key=00000000000000000000000000000000',
};
const fill = v => JSON.parse(Object.entries(placeholders).reduce((s, [k, r]) => s.split(k).join(r), JSON.stringify(v)));

contract.tools.forEach((t, i) => {
  let inputV;
  try {
    inputV = ajv.compile(t.inputSchema);
    outputValidator[t.name] = {
      ok: ajv.compile({ $ref: `contract#/tools/${i}/outputSchema` }),
      err: t.errorOutputSchema ? ajv.compile({ $ref: `contract#/tools/${i}/errorOutputSchema` }) : null,
    };
  } catch (e) {
    return fail(`${t.name}: schema does not compile`, e.message);
  }
  const badExamples = t.examples.filter(ex => !inputV(fill(ex.input)));
  badExamples.length
    ? badExamples.forEach(ex => fail(`${t.name} / "${ex.name}": input is not valid against inputSchema`, errText(inputV.errors)))
    : ok(`${t.name}: schemas compile, ${t.examples.length} example inputs valid`);
});

// ---------- 4. real responses from the probe ----------
console.log('\n4. Real responses (probe/output/calls.json) against outputSchema');
if (!fs.existsSync(PROBE)) {
  fail('no probe output found', 'run "npm run probe" first');
} else {
  const calls = JSON.parse(fs.readFileSync(PROBE, 'utf8'));
  for (const [n, c] of calls.entries()) {
    const label = `#${String(n + 1).padStart(2, '0')} ${c.tool}`;
    if (c.error) { fail(`${label}: call failed in the probe`, c.error); continue; }
    const v = outputValidator[c.tool];
    if (!v) { fail(`${label}: tool not in contract`); continue; }
    const isErr = !!c.raw?.isError;
    const check = isErr ? v.err : v.ok;
    if (!check) { fail(`${label}: isError result but no errorOutputSchema`); continue; }
    check(c.parsed) ? ok(`${label}${isErr ? ' (error result)' : ''}`) : fail(`${label}: response does not match`, errText(check.errors));
  }
}

// ---------- 5. YAML copy ----------
console.log('\n5. YAML copy (contracts/webmcp-playground.contract.yaml) matches the JSON');
if (!fs.existsSync(YAML_FILE)) fail('YAML copy missing', 'run "npm run contract:export"');
else {
  const same = JSON.stringify(YAML.parse(fs.readFileSync(YAML_FILE, 'utf8'))) === JSON.stringify(contract);
  same ? ok('YAML matches the JSON') : fail('YAML is out of date', 'run "npm run contract:export" after every contract change');
}

console.log(failures ? `\n${failures} check(s) FAILED\n` : '\nAll contract checks passed\n');
process.exit(failures ? 1 : 0);
