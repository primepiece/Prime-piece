// Rosso Levanto: every piece of type as its own transparent 1080x1920 PNG (build/type-<id>.png), in the site's
// fonts. The five story lines share one style and one baseline (330 px: below Instagram's top bar, clear of the
// caption area and buttons at the bottom): Cormorant Garamond 500, 46 px, generous 0.12em tracking, warm ivory.
// The outro lock-up is centred on the frame.
// Usage (from the reel folder): NODE_PATH=$(npm root -g) node scripts/render-type.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(root, 'assets/fonts', f)).toString('base64')}`;

const IVORY = 'color:#F2EBE0;text-shadow:0 1px 18px rgba(20,10,8,0.55),0 0 3px rgba(20,10,8,0.30);';
const STORY = `font-family:'Cormorant Garamond';font-weight:500;font-size:46px;letter-spacing:0.12em;text-indent:0.12em;${IVORY}`;
export const LINES = [
  { id: 'marble',  text: 'It started with a piece of marble.', baseline: 330, css: STORY },
  { id: 'vision',  text: 'A client’s vision. A bespoke design.', baseline: 330, css: STORY },
  { id: 'detail',  text: 'Every detail, considered.', baseline: 330, css: STORY },
  { id: 'reveal',  text: 'Rosso Levanto.', baseline: 310, css: STORY },
  { id: 'reveal',  text: 'Dark bronze steel.', baseline: 372, css: STORY.replace("font-weight:500", "font-weight:400;font-style:italic") },
  { id: 'belong',  text: 'Exactly where they belong.', baseline: 330, css: STORY },
  // the outro lock-up
  { id: 'outro', text: 'PRIME PIECE', baseline: 900,
    css: `font-family:'Cormorant Garamond';font-weight:500;font-size:78px;letter-spacing:0.34em;text-indent:0.34em;${IVORY}` },
  { id: 'outro', text: 'One of One.', baseline: 1000, css: `font-family:'Cormorant Garamond';font-style:italic;font-weight:400;font-size:62px;${IVORY}` },
  { id: 'outro', text: 'BESPOKE COMMISSIONS WELCOME', baseline: 1142,
    css: `font-family:'Inter Tight';font-weight:400;font-size:24px;letter-spacing:0.36em;text-indent:0.36em;${IVORY}` },
  { id: 'outro', text: 'primepiece.co.nz', baseline: 1200,
    css: `font-family:'Cormorant Garamond';font-weight:500;font-size:40px;letter-spacing:0.14em;text-indent:0.14em;${IVORY}` },
];

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Cormorant Garamond'; font-weight: 500; src: url('${font('cormorant-garamond-latin-500-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Cormorant Garamond'; font-weight: 400; font-style: italic; src: url('${font('cormorant-garamond-latin-400-italic.woff2')}') format('woff2'); }
@font-face { font-family: 'Inter Tight'; font-weight: 400; src: url('${font('inter-tight-latin-400-normal.woff2')}') format('woff2'); }
html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; }
.line { position: absolute; left: 0; width: 1080px; text-align: center; line-height: 1; white-space: nowrap;
        -webkit-font-smoothing: antialiased; font-kerning: normal; font-feature-settings: 'kern', 'liga'; }
.b { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
.rule { position: absolute; left: 500px; width: 80px; top: 1062px; height: 1.5px; background: rgba(242,235,224,0.7); }
</style></head><body>
${LINES.map((l, i) => `<div class="line" id="l${i}" data-group="${l.id}" style="${l.css}">${l.text}<span class="b"></span></div>`).join('\n')}
<div class="line rule" data-group="outro"></div>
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
  return `${el.dataset.group}: x ${Math.round(b.left)}-${Math.round(b.right)} (${Math.round(b.width)} px)`;
}), LINES.map(l => l.baseline));
console.log(boxes.join('\n'));
mkdirSync(path.join(root, 'build'), { recursive: true });
for (const id of [...new Set(LINES.map(l => l.id))]) {
  await page.evaluate((g) => document.querySelectorAll('.line').forEach(el => { el.style.visibility = el.dataset.group === g ? 'visible' : 'hidden'; }), id);
  await page.screenshot({ path: path.join(root, `build/type-${id}.png`), omitBackground: true });
}
await browser.close();
console.log('wrote build/type-*.png');
