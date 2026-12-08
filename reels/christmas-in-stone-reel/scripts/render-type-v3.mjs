// v3 and v4 typography: renders each caption as its own transparent 1080x1920 PNG (build/v3/type-<group>.png)
// so build-v3.py can bring each one in on its shot. Uses the site's own font files.
// Usage (from the reel folder): NODE_PATH=$(npm root -g) node scripts/render-type-v3.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(root, 'assets/fonts', f)).toString('base64')}`;

const INK = '#2B2520';
const ROMAN = `font-family:'Cormorant Garamond';font-weight:500;font-size:116px;letter-spacing:-0.005em;color:${INK};`;
const ITALIC = `font-family:'Cormorant Garamond';font-style:italic;font-weight:400;font-size:120px;color:${INK};`;
// A soft champagne halo keeps the dark type readable where it crosses the stone, without a visible box.
const HALO = 'text-shadow:0 0 28px rgba(243,235,225,0.55),0 0 10px rgba(243,235,225,0.35);';
// On the candlelit mantel shot the wall is mid-brown, so that caption is cream with a soft warm shadow instead.
const CREAM = 'color:#F8F1E7;text-shadow:0 2px 22px rgba(46,28,16,0.45),0 1px 3px rgba(46,28,16,0.25);';

// Baselines in px on the 1080x1920 frame: the upper third, clear of Instagram's top bar (to ~220 px)
// and inside the 3:4 grid crop (y 240-1680).
export const LINES = [
  { group: 'glass',    text: 'Not glass.',            baseline: 470, css: ROMAN },
  { group: 'ceramic',  text: 'Not ceramic.',          baseline: 470, css: ROMAN },
  { group: 'stone',    text: 'Solid natural stone.',  baseline: 470, css: ITALIC },
  { group: 'oneofone', text: 'Each one of one.',      baseline: 470, css: ITALIC },
  { group: 'every',    text: 'Brought out',           baseline: 420, css: ROMAN + CREAM },
  { group: 'every',    text: 'every Christmas.',      baseline: 536, css: ITALIC + CREAM },
  // v4
  { group: 'two',      text: 'I only made',           baseline: 420, css: ROMAN },
  { group: 'two',      text: 'two of these.',         baseline: 536, css: ITALIC },
  { group: 'every-dark', text: 'Brought out',         baseline: 330, css: ROMAN },
  { group: 'every-dark', text: 'every Christmas.',    baseline: 446, css: ITALIC },
];

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Cormorant Garamond'; font-weight: 500; src: url('${font('cormorant-garamond-latin-500-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Cormorant Garamond'; font-weight: 400; font-style: italic; src: url('${font('cormorant-garamond-latin-400-italic.woff2')}') format('woff2'); }
html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; }
.line { position: absolute; left: 0; width: 1080px; text-align: center; line-height: 1; white-space: nowrap;
        -webkit-font-smoothing: antialiased; font-kerning: normal; font-feature-settings: 'kern', 'liga'; ${HALO} }
.b { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
</style></head><body>
${LINES.map((l, i) => `<div class="line" id="l${i}" data-group="${l.group}" style="${l.css}">${l.text}<span class="b"></span></div>`).join('\n')}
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
mkdirSync(path.join(root, 'build/v3'), { recursive: true });
for (const group of [...new Set(LINES.map(l => l.group))]) {
  await page.evaluate((g) => document.querySelectorAll('.line').forEach(el => { el.style.visibility = el.dataset.group === g ? 'visible' : 'hidden'; }), group);
  await page.screenshot({ path: path.join(root, `build/v3/type-${group}.png`), omitBackground: true });
}
await browser.close();
console.log('wrote build/v3/type-*.png');
