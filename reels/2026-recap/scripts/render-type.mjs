// 2026 recap: every piece of type as its own transparent 1080x1920 PNG (build/type-<id>.png), in the site's fonts.
//   hook     "2026" with "A YEAR IN STONE" under it, centred on the frame
//   chapter subtitles and the thank-you, in the From Slab to Space v5 subtitle style (Cormorant 500, 50 px,
//   0.07em, off-white), all on one baseline at 330 px: below Instagram's top bar, clear of the bottom caption area.
// The closing lock-up is the same PNG as the other reels (assets/type/type-brand.png).
// Usage (from the reel folder): NODE_PATH=$(npm root -g) node scripts/render-type.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(root, 'assets/fonts', f)).toString('base64')}`;

const SHADOW = 'color:#F1EBE2;text-shadow:0 1px 16px rgba(18,12,8,0.50),0 0 3px rgba(18,12,8,0.30);';
const SUB = `font-family:'Cormorant Garamond';font-weight:500;font-size:50px;letter-spacing:0.07em;text-indent:0.07em;${SHADOW}`;
export const LINES = [
  { id: 'hook', text: '2026', baseline: 1035,
    css: `font-family:'Cormorant Garamond';font-weight:300;font-size:300px;letter-spacing:0.04em;text-indent:0.04em;color:#F4EEE5;text-shadow:0 4px 40px rgba(18,12,8,0.45);` },
  { id: 'hook', text: 'A YEAR IN STONE', baseline: 1125,
    css: `font-family:'Inter Tight';font-weight:400;font-size:26px;letter-spacing:0.42em;text-indent:0.42em;${SHADOW}` },
  { id: 'hand', text: 'Made by hand.', baseline: 330, css: SUB },
  { id: 'gather', text: 'Made to gather.', baseline: 330, css: SUB },
  { id: 'space', text: 'Made for your space.', baseline: 330, css: SUB },
  { id: 'thanks', text: 'Thank you for 2026.', baseline: 330, css: SUB },
];

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Cormorant Garamond'; font-weight: 300; src: url('${font('cormorant-garamond-latin-300-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Cormorant Garamond'; font-weight: 500; src: url('${font('cormorant-garamond-latin-500-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Inter Tight'; font-weight: 400; src: url('${font('inter-tight-latin-400-normal.woff2')}') format('woff2'); }
html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; }
.line { position: absolute; left: 0; width: 1080px; text-align: center; line-height: 1; white-space: nowrap;
        -webkit-font-smoothing: antialiased; font-kerning: normal; font-feature-settings: 'kern', 'liga', 'lnum'; }
.b { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
</style></head><body>
${LINES.map((l, i) => `<div class="line" id="l${i}" data-group="${l.id}" style="${l.css}">${l.text}<span class="b"></span></div>`).join('\n')}
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
const status = await page.evaluate(async () => {
  await Promise.all([...document.fonts].map(f => f.load()));
  return [...document.fonts].map(f => `${f.family} ${f.weight} ${f.status}`);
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
for (const id of [...new Set(LINES.map(l => l.id))]) {
  await page.evaluate((g) => document.querySelectorAll('.line').forEach(el => { el.style.visibility = el.dataset.group === g ? 'visible' : 'hidden'; }), id);
  await page.screenshot({ path: path.join(root, `build/type-${id}.png`), omitBackground: true });
}
await browser.close();
console.log('wrote build/type-*.png');
