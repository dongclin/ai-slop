import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const tmpOutDir = path.join(rootDir, 'dist-sandbox');

let cardsFile = '';
let outputArg = '';
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--') continue;
  if (arg === '--cards') {
    cardsFile = args[i + 1] ?? '';
    if (!cardsFile) {
      throw new Error('Missing file path after --cards');
    }
    i += 1;
  } else if (arg.startsWith('--cards=')) {
    cardsFile = arg.slice('--cards='.length);
  } else if (!outputArg) {
    outputArg = arg;
  }
}

let injectedCardsJson = '';
if (cardsFile) {
  const resolvedCards = path.resolve(cardsFile);
  const parsed = JSON.parse(fs.readFileSync(resolvedCards, 'utf8'));
  const cards = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray(parsed.cards)
      ? parsed.cards
      : null;

  if (!cards || cards.length === 0) {
    throw new Error(`Invalid cards file (${resolvedCards}): expected a non-empty JSON array or { "cards": [...] }`);
  }
  for (let idx = 0; idx < cards.length; idx += 1) {
    const c = cards[idx];
    if (!c || typeof c !== 'object' || !c.id || !c.scenarioZh || !c.answerPhrase || !c.fullSentenceEn) {
      throw new Error(
        `Card #${idx + 1} in ${resolvedCards} is missing required fields (id, scenarioZh, answerPhrase, fullSentenceEn)`
      );
    }
  }
  // Escape '<' to prevent any '</script>' or HTML parser breakout inside inline <script>.
  injectedCardsJson = JSON.stringify(cards).replace(/</g, '\\u003c');
}

const targetFile = outputArg
  ? path.resolve(outputArg)
  : path.join(rootDir, 'dist-sandbox', 'domain_lingo_sandbox.html');

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-sandbox'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, SANDBOX_BUILD: '1' },
});

const indexPath = path.join(tmpOutDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

// Remove external manifest/icons/gsi script not needed in offline single-file sandbox
html = html.replace(/<script[^>]*accounts\.google\.com\/gsi\/client[^>]*><\/script>\s*/g, '');
html = html.replace(/<link[^>]*rel="(manifest|icon|apple-touch-icon)"[^>]*>\s*/g, '');

// Inline stylesheet(s) in <head>
html = html.replace(
  /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
  (_match, href) => {
    const rel = href.replace(/^\//, '');
    const css = fs.readFileSync(path.join(tmpOutDir, rel), 'utf8');
    return `<style>\n${css}\n</style>`;
  }
);

// Extract script bundle(s) from <head> and inject AFTER <div id="root"></div> in <body> as classic IIFE <script>
const inlineScripts = [];
html = html.replace(
  /<script[^>]*src="([^"]+)"[^>]*><\/script>\s*/g,
  (_match, src) => {
    const rel = src.replace(/^\//, '');
    const js = fs.readFileSync(path.join(tmpOutDir, rel), 'utf8');
    const safeJs = js.replace(/<\/script>/gi, '<\\/script>');
    inlineScripts.push(safeJs);
    return '';
  }
);

if (inlineScripts.length === 0) {
  throw new Error('Failed to locate built JS bundle in dist-sandbox/index.html');
}

const initialCardsLine = injectedCardsJson
  ? `\n      window.__DOMAIN_LINGO_INITIAL_CARDS__ = ${injectedCardsJson};`
  : '';

const bootBlock = `
    <script>
      window.__DOMAIN_LINGO_SANDBOX__ = true;${initialCardsLine}
      window.addEventListener('error', function (e) {
        var el = document.getElementById('root');
        if (el && !el.innerHTML.trim()) {
          el.innerHTML = '<div style="padding:24px;font-family:sans-serif;color:#b91c1c;">Sandbox Error: ' + (e.message || e.error) + '</div>';
        }
      });
    </script>
    <script>
${inlineScripts.join('\n')}
    </script>
  </body>`;

html = html.replace('</body>', () => bootBlock);

fs.mkdirSync(path.dirname(targetFile), { recursive: true });
fs.writeFileSync(targetFile, html, 'utf8');

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built standalone Domain Lingo Sandbox HTML: ${targetFile} (${kb} KB)`);
