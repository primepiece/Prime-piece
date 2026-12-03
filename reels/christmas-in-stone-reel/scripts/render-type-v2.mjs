// v2 typography: renders each line as its own transparent 1080x1920 PNG (build/v2/type-*.png)
// so build-v2.py can fade them in one after another. Uses the site's own font files.
// Usage (from the reel folder): NODE_PATH=$(npm root -g) node scripts/render-type-v2.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

// Playwright is resolved via NODE_PATH (e.g. the globally installed copy), which ESM imports ignore.
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Fonts are inlined as data URLs: a page made with setContent can't read file:// URLs.
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(root, 'assets/fonts', f)).toString('base64')}`;

const INK = '#2B2520';    // warm near-black for the headline
const INK2 = '#4A4139';   // softer warm brown for secondary lines

// Baselines in px on the 1080x1920 frame. Layout: see README (v2).
export const LINES = [
  { id: 'brand', text: 'PRIME PIECE', baseline: 330, css: `font-family:'Inter Tight';font-weight:500;font-size:28px;letter-spacing:0.5em;word-spacing:0.35em;color:${INK2};` , track: 0.5 },
  { id: 'headline', text: 'Christmas in Stone.', baseline: 478, css: `font-family:'Cormorant Garamond';font-weight:500;font-size:108px;letter-spacing:0.005em;color:${INK};`, track: 0.005 },
  { id: 'italic', text: 'Only two ever made.', baseline: 1232, css: `font-family:'Cormorant Garamond';font-style:italic;font-weight:400;font-size:54px;color:${INK2};`, track: 0 },
  { id: 'available', text: 'AVAILABLE NOW', baseline: 1338, css: `font-family:'Inter Tight';font-weight:500;font-size:26px;letter-spacing:0.42em;word-spacing:0.3em;color:${INK2};`, track: 0.42 },
  { id: 'url', text: 'primepiece.co.nz', baseline: 1394, css: `font-family:'Inter Tight';font-weight:400;font-size:32px;letter-spacing:0.03em;color:${INK2};`, track: 0.03 },
];

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Cormorant Garamond'; font-weight: 500; src: url('${font('cormorant-garamond-latin-500-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Cormorant Garamond'; font-weight: 400; font-style: italic; src: url('${font('cormorant-garamond-latin-400-italic.woff2')}') format('woff2'); }
@font-face { font-family: 'Inter Tight'; font-weight: 400; src: url('${font('inter-tight-latin-400-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Inter Tight'; font-weight: 500; src: url('${font('inter-tight-latin-500-normal.woff2')}') format('woff2'); }
html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; }
.line { position: absolute; left: 0; width: 1080px; box-sizing: border-box; text-align: center; line-height: 1; white-space: nowrap;
        -webkit-font-smoothing: antialiased; font-kerning: normal; font-feature-settings: 'kern', 'liga'; }
.b { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
</style></head><body>
${LINES.map(l => `<div class="line" id="${l.id}" style="${l.css}padding-left:${l.track}em;">${l.text}<span class="b"></span></div>`).join('\n')}
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
const status = await page.evaluate(async () => {
  await Promise.all([...document.fonts].map(f => f.load()));
  return [...document.fonts].map(f => `${f.family} ${f.weight} ${f.style} ${f.status}`);
});
console.log('fonts:', status.join(', '));
if (status.some(s => !s.endsWith('loaded'))) throw new Error('a font failed to load');
const boxes = await page.evaluate((lines) => lines.map(({ id, baseline }) => {
  const el = document.getElementById(id);
  el.style.top = '0px';
  const y = el.querySelector('.b').getBoundingClientRect().top;
  el.style.top = `${baseline - y}px`;
  const r = document.createRange(); r.selectNodeContents(el.firstChild);
  const b = r.getBoundingClientRect();
  return `${id}: x ${Math.round(b.left)}-${Math.round(b.right)} (width ${Math.round(b.width)})`;
}), LINES.map(({ id, baseline }) => ({ id, baseline })));
console.log(boxes.join('\n'));
mkdirSync(path.join(root, 'build/v2'), { recursive: true });
for (const { id } of LINES) {
  await page.evaluate((show) => document.querySelectorAll('.line').forEach(el => { el.style.visibility = el.id === show ? 'visible' : 'hidden'; }), id);
  await page.screenshot({ path: path.join(root, `build/v2/type-${id}.png`), omitBackground: true });
}
await browser.close();
console.log('wrote build/v2/type-*.png');
