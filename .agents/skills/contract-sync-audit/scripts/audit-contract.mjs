#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
let hasError = false;

function fail(msg) {
  console.error(`[FAIL] ${msg}`);
  hasError = true;
}

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, next));
    } else {
      keys.push(next);
    }
  }
  return keys;
}

// 1. Load canonical errorCodes
const errorCodesPath = path.join(root, '.agents/skills/nestjs-drizzle-module/resources/error-codes.json');
const { errorCodes } = JSON.parse(fs.readFileSync(errorCodesPath, 'utf8'));

// 2. Verify docs/04-api-contract.md contains every errorCode
const apiContractPath = path.join(root, 'docs/04-api-contract.md');
const apiContract = fs.readFileSync(apiContractPath, 'utf8');
for (const code of errorCodes) {
  if (!apiContract.includes(`\`${code}\``)) {
    fail(`Missing errorCode "${code}" in docs/04-api-contract.md`);
  }
}

// 3. Verify i18n-template.json has 1-1 errorCode mapping in both vi and en
const templatePath = path.join(root, '.agents/skills/nextjs-ui-feature/resources/i18n-template.json');
const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
for (const code of errorCodes) {
  if (!template.vi?.errors?.[code]) fail(`Missing vi.errors.${code} in i18n-template.json`);
  if (!template.en?.errors?.[code]) fail(`Missing en.errors.${code} in i18n-template.json`);
}

// 4. If frontend/messages/{vi,en}.json exist, verify full parity + errorCodes
const viPath = path.join(root, 'frontend/messages/vi.json');
const enPath = path.join(root, 'frontend/messages/en.json');
if (fs.existsSync(viPath) && fs.existsSync(enPath)) {
  const viJson = JSON.parse(fs.readFileSync(viPath, 'utf8'));
  const enJson = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  const viKeys = new Set(flattenKeys(viJson));
  const enKeys = new Set(flattenKeys(enJson));

  for (const k of viKeys) if (!enKeys.has(k)) fail(`Key "${k}" exists in vi.json but missing in en.json`);
  for (const k of enKeys) if (!viKeys.has(k)) fail(`Key "${k}" exists in en.json but missing in vi.json`);
  for (const code of errorCodes) {
    if (!viJson.errors?.[code]) fail(`Missing errors.${code} in frontend/messages/vi.json`);
    if (!enJson.errors?.[code]) fail(`Missing errors.${code} in frontend/messages/en.json`);
  }
}

// 5. Check for TODO / TBD in docs/, AGENTS.md, .agents/rules/
const filesToScan = [
  path.join(root, 'AGENTS.md'),
  ...fs.readdirSync(path.join(root, 'docs')).map((f) => path.join(root, 'docs', f)),
  ...fs.readdirSync(path.join(root, '.agents/rules')).map((f) => path.join(root, '.agents/rules', f)),
];

for (const file of filesToScan) {
  const text = fs.readFileSync(file, 'utf8');
  if (/\b(TODO|TBD)\b/.test(text)) {
    fail(`Found forbidden placeholder (TODO/TBD) in ${path.relative(root, file)}`);
  }
}

if (hasError) {
  process.exit(1);
}
console.log(`[PASS] Contract & governance audit passed (${errorCodes.length} errorCodes verified, 0 placeholders).`);
