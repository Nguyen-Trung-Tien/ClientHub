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

// 1. Load manifest & canonical errorCodes
const manifestPath = path.join(root, '.agents/skills/i18n-sync-manager/resources/audit-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const errorCodesPath = path.join(root, '.agents/skills/backend-module-builder/resources/error-codes.json');
const { errorCodes } = JSON.parse(fs.readFileSync(errorCodesPath, 'utf8'));

// 2. Verify required docs, rules, and skill structure
for (const rel of [...manifest.requiredDocs, ...manifest.requiredRules]) {
  if (!fs.existsSync(path.join(root, rel))) {
    fail(`Missing required governance file: ${rel}`);
  }
}

for (const skill of manifest.requiredSkills) {
  const skillDir = path.join(root, '.agents/skills', skill);
  if (!fs.existsSync(path.join(skillDir, 'SKILL.md'))) {
    fail(`Missing SKILL.md in .agents/skills/${skill}`);
  }
  for (const sub of manifest.requiredSkillSubdirs) {
    const subDir = path.join(skillDir, sub);
    if (!fs.existsSync(subDir) || fs.readdirSync(subDir).length === 0) {
      fail(`Missing or empty "${sub}/" in .agents/skills/${skill}`);
    }
  }
}

// 3. Verify docs/04-api-contract.md contains every errorCode
const apiContractPath = path.join(root, 'docs/04-api-contract.md');
const apiContract = fs.readFileSync(apiContractPath, 'utf8');
for (const code of errorCodes) {
  if (!apiContract.includes(`\`${code}\``)) {
    fail(`Missing errorCode "${code}" in docs/04-api-contract.md`);
  }
}

// 4. Verify docs/03-database-design.md contains all 11 tables
const dbDesignPath = path.join(root, 'docs/03-database-design.md');
const dbDesign = fs.readFileSync(dbDesignPath, 'utf8');
for (const table of manifest.requiredTables) {
  if (!dbDesign.includes(`\`${table}\``)) {
    fail(`Missing table "${table}" in docs/03-database-design.md`);
  }
}

// 5. Verify i18n-template.json has 1-1 errorCode mapping in both vi and en
const templatePath = path.join(root, '.agents/skills/frontend-ui-builder/resources/i18n-template.json');
const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
for (const code of errorCodes) {
  if (!template.vi?.errors?.[code]) fail(`Missing vi.errors.${code} in i18n-template.json`);
  if (!template.en?.errors?.[code]) fail(`Missing en.errors.${code} in i18n-template.json`);
}

// 6. If frontend/messages/{vi,en}.json exist, verify full parity + errorCodes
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

// 7. Scan for TODO / TBD / FIXME and Emoji in docs/, AGENTS.md, .agents/rules/, .agents/skills/*/SKILL.md
const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const filesToScan = [
  path.join(root, 'AGENTS.md'),
  ...fs.readdirSync(path.join(root, 'docs')).map((f) => path.join(root, 'docs', f)),
  ...fs.readdirSync(path.join(root, '.agents/rules')).map((f) => path.join(root, '.agents/rules', f)),
  ...manifest.requiredSkills.map((s) => path.join(root, '.agents/skills', s, 'SKILL.md')),
];

for (const file of filesToScan) {
  const text = fs.readFileSync(file, 'utf8');
  if (/\b(TODO|TBD|FIXME)\b/.test(text)) {
    fail(`Found forbidden placeholder (TODO/TBD/FIXME) in ${path.relative(root, file)}`);
  }
  if (emojiRegex.test(text)) {
    fail(`Found forbidden Emoji in ${path.relative(root, file)}`);
  }
}

// 8. Cross-check referenced .agents/skills/... and docs/... paths in AGENTS.md and docs/06-implementation-plan.md
const pathRefFiles = [
  path.join(root, 'AGENTS.md'),
  path.join(root, 'docs/06-implementation-plan.md'),
];
const refRegex = /(?:\.agents\/skills\/[a-z0-9-]+\/[a-z0-9\-./]+|docs\/[0-9]{2}-[a-z0-9-]+\.md)/g;
for (const file of pathRefFiles) {
  const text = fs.readFileSync(file, 'utf8');
  const matches = text.match(refRegex) ?? [];
  for (const ref of matches) {
    if (!fs.existsSync(path.join(root, ref))) {
      fail(`Broken path reference "${ref}" in ${path.relative(root, file)}`);
    }
  }
}

if (hasError) {
  process.exit(1);
}
console.log(
  `[PASS] Cross-check & i18n audit passed (${errorCodes.length} errorCodes, ${manifest.requiredTables.length} tables, ${manifest.requiredSkills.length} skills, 0 broken paths, 0 placeholders).`,
);
