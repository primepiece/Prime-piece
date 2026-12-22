// One menu for the whole site. The homepage's menu is the original; this copies it to every page.
//   node scripts/sync-nav.mjs          check that every page matches (exits 1 if not)
//   node scripts/sync-nav.mjs --fix    copy the homepage menu to every page
// Standalone pages without the menu are left alone: checkout, the lookbooks, partnership, ten.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const fix = process.argv.includes('--fix');
const LIST = /<ul class="nav-links">[\s\S]*?<\/ul>\s*(?=<button type="button" class="nav-hamburger")/;
const MOBILE = /<div class="mobile-menu site-mobile-menu" id="mobile-menu">[\s\S]*?class="mm-phone"[^>]*>[^<]*<\/a>\s*<\/div>/;
const CART = '<script src="cart.js"></script>\n';

const home = readFileSync('index.html', 'utf8');
const plain = s => s.replace(/ is-current(?=")/g, '').replace(/ class="is-current"| aria-current="page"/g, '');
const list = plain(home.match(LIST)[0]), mobile = plain(home.match(MOBILE)[0]);

// Mark the page you're on, and its Collections heading.
const COLLECTIONS = [...list.match(/nav-dd-menu"[\s\S]*?<\/ul>/)[0].matchAll(/href="([^"#]+\.html)"/g)].map(m => m[1]);
function mark(html, page) {
  let out = html.replaceAll('href="#contact"', page === 'index.html' ? 'href="#contact"' : 'href="/#contact"')
    .replaceAll(`<a href="${page}"`, `<a href="${page}" class="is-current" aria-current="page"`);
  if (COLLECTIONS.includes(page)) out = out.replace('<li class="nav-dd">', '<li class="nav-dd is-current">');
  return out;
}

let bad = 0;
for (const page of readdirSync('.').filter(f => f.endsWith('.html'))) {
  const before = readFileSync(page, 'utf8');
  if (!/<nav[^>]*class="site-nav/.test(before)) continue;
  if (!LIST.test(before) || !MOBILE.test(before)) { console.log(`FAIL   ${page}: menu not recognised`); bad++; continue; }
  let after = before.replace(LIST, () => mark(list, page)).replace(MOBILE, () => mark(mobile, page));
  // The bag is in the menu everywhere, so a customer never loses sight of it.
  if (!/<script src="\/?cart\.js/.test(after)) after = after.replace(/<script src="\/?site-nav\.js/, m => CART + m);
  if (after === before) { console.log(`ok     ${page}`); continue; }
  if (fix) { writeFileSync(page, after); console.log(`fixed  ${page}`); } else { console.log(`FAIL   ${page}: menu differs from the homepage`); bad++; }
}
process.exitCode = bad ? 1 : 0;
