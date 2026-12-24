import fs from 'node:fs';
import path from 'node:path';

/**
 * Post-build production bundle audit:
 * Ensures compile-time dead-code elimination removed all Local Staging dev tokens/UI
 * and that no YouTube scraping endpoints, static API keys, or personal emails leaked into dist/.
 */
const distDir = path.resolve(process.cwd(), 'dist');
const indexHtml = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtml)) {
  console.error('❌ verify-dist failed: dist/index.html not found. Run `bun run build` first.');
  process.exit(1);
}

const forbidden = [
  { label: 'Local Staging dev token', regex: /dev-token-owner/ },
  { label: 'Local Staging UI banner', regex: /Local Staging \(Zero-GCP/ },
  { label: 'Undocumented YouTube InnerTube API', regex: /youtubei\/v1/i },
  { label: 'Static Google API Key literal', regex: /AIza[0-9A-Za-z_-]{35}/ },
  { label: 'Personal Gmail address (Zero-PII)', regex: /[a-z0-9._%+-]+@gmail\.com/i },
];

function walk(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (/\.(js|html|css|json|webmanifest)$/.test(entry.name)) files.push(full);
  }
  return files;
}

const files = walk(distDir);
const violations = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(process.cwd(), file);
  for (const rule of forbidden) {
    if (rule.regex.test(content)) {
      violations.push(`${rel}: ${rule.label}`);
    }
  }
}

if (violations.length > 0) {
  console.error('❌ verify-dist detected forbidden content in production bundle:');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(`✅ verify-dist passed (${files.length} production assets clean; zero dev tokens, scraping, or PII)`);
