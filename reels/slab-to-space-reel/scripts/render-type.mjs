// From Slab to Space: renders each caption group as its own transparent 1080x1920 PNG (build/type-<group>.png),
// in the site's own fonts (Cormorant Garamond, Inter Tight), so build.py can fade each one in over its scene.
// Usage (from the reel folder): NODE_PATH=$(npm root -g) node scripts/render-type.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(root, 'assets/fonts', f)).toString('base64')}`;

// Cream type with a soft, wide shadow, so it reads on sky, stone and the dark end card alike, without a box.
const CREAM = 'color:#F7F0E6;text-shadow:0 2px 26px rgba(22,15,10,0.55),0 1px 4px rgba(22,15,10,0.35);';
const ROMAN = `font-family:'Cormorant Garamond';font-weight:500;font-size:86px;letter-spacing:0.005em;${CREAM}`;
const ITALIC = `font-family:'Cormorant Garamond';font-style:italic;font-weight:400;font-size:90px;${CREAM}`;

// Baselines on the 1080x1920 frame: the upper third, below Instagram's top bar (~220 px) and well above the
// caption/buttons area at the bottom; every line is under 900 px wide so it clears the right-hand buttons.
export const LINES = [
  { group: 'started', text: 'It started with a slab.', baseline: 470, css: ROMAN },
  { group: 'nature',  text: 'One extraordinary',       baseline: 430, css: ROMAN },
  { group: 'nature',  text: 'piece of nature.',        baseline: 535, css: ITALIC },
  { group: 'two',     text: 'One slab.',               baseline: 430, css: ROMAN },
  { group: 'two',     text: 'Two individual pieces.',  baseline: 535, css: ITALIC },
  { group: 'space',   text: 'Made for your space.',    baseline: 470, css: ROMAN },
  // the closing lock-up, centred on the frame
  { group: 'brand', text: 'PRIME PIECE', baseline: 905,
    css: `font-family:'Cormorant Garamond';font-weight:500;font-size:76px;letter-spacing:0.34em;text-indent:0.34em;${CREAM}` },
  { group: 'brand', text: 'One of One.', baseline: 1010, css: `font-family:'Cormorant Garamond';font-style:italic;font-weight:400;font-size:64px;${CREAM}` },
  { group: 'brand', text: 'primepiece.co.nz', baseline: 1135,
    css: `font-family:'Inter Tight';font-weight:400;font-size:27px;letter-spacing:0.3em;text-indent:0.3em;${CREAM}` },
];

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Cormorant Garamond'; font-weight: 500; src: url('${font('cormorant-garamond-latin-500-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Cormorant Garamond'; font-weight: 400; font-style: italic; src: url('${font('cormorant-garamond-latin-400-italic.woff2')}') format('woff2'); }
@font-face { font-family: 'Inter Tight'; font-weight: 400; src: url('${font('inter-tight-latin-400-normal.woff2')}') format('woff2'); }
html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; }
.line { position: absolute; left: 0; width: 1080px; text-align: center; line-height: 1; white-space: nowrap;
        -webkit-font-smoothing: antialiased; font-kerning: normal; font-feature-settings: 'kern', 'liga'; }
.b { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
.rule { position: absolute; left: 490px; width: 100px; top: 1062px; height: 1.5px; background: rgba(247,240,230,0.75); }
</style></head><body>
${LINES.map((l, i) => `<div class="line" id="l${i}" data-group="${l.group}" style="${l.css}">${l.text}<span class="b"></span></div>`).join('\n')}
<div class="line rule" data-group="brand"></div>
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
const boxes = await page.evaluate((baselines) => baselines.map((baseline, i) => {
  const el = document.getElementById('l' + i);
  el.style.top = '0px';
  el.style.top = `${baseline - el.querySelector('.b').getBoundingClientRect().top}px`;
  const r = document.createRange(); r.selectNodeContents(el.firstChild);
  const b = r.getBoundingClientRect();
  return `${el.dataset.group}: x ${Math.round(b.left)}-${Math.round(b.right)}, y ${Math.round(b.top)}-${Math.round(b.bottom)}`;
}), LINES.map(l => l.baseline));
console.log(boxes.join('\n'));
mkdirSync(path.join(root, 'build'), { recursive: true });
for (const group of [...new Set(LINES.map(l => l.group))]) {
  await page.evaluate((g) => document.querySelectorAll('.line').forEach(el => { el.style.visibility = el.dataset.group === g ? 'visible' : 'hidden'; }), group);
  await page.screenshot({ path: path.join(root, `build/type-${group}.png`), omitBackground: true });
}
await browser.close();
console.log('wrote build/type-*.png');
