// Renders the on-screen type as a transparent 1080x1920 PNG, using the site's own font files.
// Usage: node scripts/render-type.mjs  (from the reel folder)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

// Playwright is resolved via NODE_PATH (e.g. the globally installed copy), which ESM imports ignore.
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Fonts are inlined as data URLs: a page made with setContent can't read file:// URLs.
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(root, 'assets/fonts', f)).toString('base64')}`;

// Baselines in px on the 1080x1920 frame (see README for the layout).
const TITLE = { text: 'Christmas in Stone', baseline: 556, size: 92, tracking: 0.01 };
const LINE2 = { text: 'Only two made', baseline: 1390, size: 30, tracking: 0.2 };
const IVORY = '#F2EADB';

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Cormorant Garamond'; font-weight: 300; src: url('${font('cormorant-garamond-latin-300-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Inter Tight'; font-weight: 400; src: url('${font('inter-tight-latin-400-normal.woff2')}') format('woff2'); }
html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; }
.line { position: absolute; left: 0; width: 1080px; text-align: center; line-height: 1; color: ${IVORY}; white-space: nowrap;
        -webkit-font-smoothing: antialiased; font-kerning: normal; }
#t { font-family: 'Cormorant Garamond'; font-weight: 300; font-size: ${TITLE.size}px; letter-spacing: ${TITLE.tracking}em; padding-left: ${TITLE.tracking}em; box-sizing: border-box; }
#s { font-family: 'Inter Tight'; font-weight: 400; font-size: ${LINE2.size}px; letter-spacing: ${LINE2.tracking}em; padding-left: ${LINE2.tracking}em; box-sizing: border-box; text-transform: uppercase; }
.b { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
</style></head><body>
<div class="line" id="t">${TITLE.text}<span class="b"></span></div>
<div class="line" id="s">${LINE2.text}<span class="b"></span></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(async () => { await Promise.all([...document.fonts].map(f => f.load())); });
const ok = await page.evaluate(() => [...document.fonts].map(f => `${f.family} ${f.weight} ${f.status}`));
console.log('fonts:', ok.join(', '));
if (ok.some(s => !s.endsWith('loaded'))) throw new Error('a font failed to load');
await page.evaluate(([a, b]) => {
  for (const [id, baseline] of [['t', a], ['s', b]]) {
    const el = document.getElementById(id);
    el.style.top = '0px';
    const y = el.querySelector('.b').getBoundingClientRect().top;
    el.style.top = `${baseline - y}px`;
  }
}, [TITLE.baseline, LINE2.baseline]);
const out = path.join(root, 'build/type.png');
await page.screenshot({ path: out, omitBackground: true });
await browser.close();
console.log('wrote', out);
