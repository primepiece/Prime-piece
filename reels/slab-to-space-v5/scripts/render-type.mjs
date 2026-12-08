// From Slab to Space v5: the three story subtitles, each as its own transparent 1080x1920 PNG (build/sub-<id>.png).
// Small, off-white Cormorant Garamond with light tracking, like campaign subtitles; the site's own font files.
// Usage (from the reel folder): NODE_PATH=$(npm root -g) node scripts/render-type.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fonts = path.join(root, '../slab-to-space-reel/assets/fonts');
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(fonts, f)).toString('base64')}`;

// One line each, same size and position: baseline 330 px, in the upper band below Instagram's top bar (~220 px),
// clear of the bottom caption area and the right-hand buttons, and above the stone in most shots.
export const SUBS = [
  { id: 'slab', text: 'It started with a slab.' },
  { id: 'two', text: 'One slab. Two unique pieces.' },
  { id: 'space', text: 'Crafted for your space.' },
];
const BASELINE = 330;

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Cormorant Garamond'; font-weight: 500; src: url('${font('cormorant-garamond-latin-500-normal.woff2')}') format('woff2'); }
html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; }
.sub { position: absolute; left: 0; width: 1080px; text-align: center; line-height: 1; white-space: nowrap;
       font-family: 'Cormorant Garamond'; font-weight: 500; font-size: 50px; letter-spacing: 0.07em; text-indent: 0.07em;
       color: #F1EBE2; text-shadow: 0 1px 16px rgba(18,12,8,0.50), 0 0 3px rgba(18,12,8,0.30);
       -webkit-font-smoothing: antialiased; font-kerning: normal; visibility: hidden; }
.b { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
</style></head><body>
${SUBS.map((s) => `<div class="sub" id="${s.id}">${s.text}<span class="b"></span></div>`).join('\n')}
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
mkdirSync(path.join(root, 'build'), { recursive: true });
for (const s of SUBS) {
  const box = await page.evaluate(({ id, baseline }) => {
    document.querySelectorAll('.sub').forEach(el => { el.style.visibility = el.id === id ? 'visible' : 'hidden'; });
    const el = document.getElementById(id);
    el.style.top = '0px';
    el.style.top = `${baseline - el.querySelector('.b').getBoundingClientRect().top}px`;
    const r = document.createRange(); r.selectNodeContents(el.firstChild);
    const b = r.getBoundingClientRect();
    return `x ${Math.round(b.left)}-${Math.round(b.right)}, y ${Math.round(b.top)}-${Math.round(b.bottom)}`;
  }, { id: s.id, baseline: BASELINE });
  console.log(`${s.id}: ${box}`);
  await page.screenshot({ path: path.join(root, `build/sub-${s.id}.png`), omitBackground: true });
}
await browser.close();
