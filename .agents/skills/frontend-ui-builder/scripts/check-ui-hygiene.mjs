#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const targetDir = path.resolve(process.cwd(), 'frontend', 'src');
if (!fs.existsSync(targetDir)) {
  console.log('frontend/src does not exist yet — skipping UI hygiene scan.');
  process.exit(0);
}

const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
let violations = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx|ts)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (emojiRegex.test(line)) {
          console.error(`[EMOJI_FORBIDDEN] ${full}:${idx + 1}`);
          violations++;
        }
      });
    }
  }
}

walk(targetDir);
if (violations > 0) {
  console.error(`Found ${violations} UI hygiene violation(s).`);
  process.exit(1);
}
console.log('UI hygiene check passed (0 emoji violations).');
