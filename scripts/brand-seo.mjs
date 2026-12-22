#!/usr/bin/env node
// Prime Piece — blog brand & structured-data conformance.
//
// Every journal post (blog-*.html) must use the same brand details and link to the same
// Organization entity as the rest of the site, so Google sees one consistent Prime Piece.
//
//   node scripts/brand-seo.mjs          check every blog post (exits 1 on any problem)
//   node scripts/brand-seo.mjs --fix    rewrite blog posts to the brand format, then check
//
// Scope is deliberately blog posts only: product and category pages are never touched.
// The check runs in CI (.github/workflows/blog-brand-check.yml). See CLAUDE.md.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://www.primepiece.co.nz/';
const INSTAGRAM = 'https://www.instagram.com/prime.piece/';
const FOOTER_BRAND_DESC = 'Prime Piece is a sculptural stone furniture and design studio in Auckland, New Zealand, founded by James Hopwood in 2025. Tables, plinths and boards crafted in Auckland, plus carefully sourced natural stone basins.';

// The Organization is defined in full on index.html and about.html; posts reference it by @id.
const ORG_REF = { '@type': 'Organization', '@id': SITE + '#organization', name: 'Prime Piece', url: SITE };
const PUBLISHER = { ...ORG_REF, logo: { '@type': 'ImageObject', url: SITE + 'logo.png', width: 1024, height: 1024 } };

const LD_RE = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function fix(html) {
  let s = html
    .replace(/href="\/?#story">About</g, 'href="about.html">About<')
    .replace(/href="https:\/\/(?:www\.)?instagram\.com\/prime\.piece"/g, `href="${INSTAGRAM}"`)
    .replace(/class="nav-ig" aria-label="Instagram"/g, 'class="nav-ig" aria-label="Prime Piece on Instagram"')
    .replace(/(class="footer-brand-desc"[^>]*>)[^<]*</g, `$1${FOOTER_BRAND_DESC}<`);
  s = s.replace(LD_RE, (block, json) => {
    let d;
    try { d = JSON.parse(json); } catch { return block; }
    if (!d || d['@type'] !== 'Article') return block;
    if (same(d.author, ORG_REF) && same(d.publisher, PUBLISHER)) return block;
    d.author = ORG_REF;
    d.publisher = PUBLISHER;
    return '<script type="application/ld+json">\n' + JSON.stringify(d, null, 2) + '\n</script>';
  });
  return s;
}

function check(file, html, sitemap) {
  const url = SITE + file;
  const problems = [];
  if (/#story">About</.test(html)) problems.push('About links must point to about.html, not /#story');
  if (/instagram\.com\/prime\.piece"/.test(html)) problems.push(`Instagram profile links must use ${INSTAGRAM}`);
  if (/class="nav-ig" aria-label="Instagram"/.test(html)) problems.push('Instagram icon link must be labelled "Prime Piece on Instagram"');
  for (const m of html.matchAll(/class="footer-brand-desc"[^>]*>([^<]*)</g)) {
    if (m[1] !== FOOTER_BRAND_DESC) problems.push('footer brand description differs from the site standard');
  }
  const articles = [];
  for (const m of html.matchAll(LD_RE)) {
    try {
      const d = JSON.parse(m[1]);
      if (d && d['@type'] === 'Article') articles.push(d);
    } catch (e) { problems.push(`invalid JSON-LD: ${e.message}`); }
  }
  if (articles.length !== 1) problems.push(`expected exactly 1 Article JSON-LD block, found ${articles.length}`);
  for (const a of articles) {
    if (!same(a.author, ORG_REF)) problems.push(`Article author must be ${JSON.stringify(ORG_REF)}`);
    if (!same(a.publisher, PUBLISHER)) problems.push('Article publisher must reference the Prime Piece Organization with its logo');
    for (const k of ['headline', 'description', 'image', 'datePublished', 'mainEntityOfPage']) if (!a[k]) problems.push(`Article is missing "${k}"`);
    const page = a.mainEntityOfPage && (typeof a.mainEntityOfPage === 'string' ? a.mainEntityOfPage : a.mainEntityOfPage['@id']);
    if (a.mainEntityOfPage && page !== url) problems.push(`Article mainEntityOfPage should be ${url}`);
  }
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
  if (!canonical || canonical[1] !== url) problems.push(`canonical must be ${url}`);
  if (/<meta name="robots" content="[^"]*noindex/i.test(html)) problems.push('post is marked noindex');
  if (!sitemap.includes(`<loc>${url}</loc>`)) problems.push('post is missing from sitemap.xml');
  return problems;
}

const doFix = process.argv.includes('--fix');
const sitemap = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
const posts = readdirSync(ROOT).filter(f => /^blog-.+\.html$/.test(f)).sort();
let failed = 0;
for (const file of posts) {
  const path = join(ROOT, file);
  let html = readFileSync(path, 'utf8');
  if (doFix) {
    const fixed = fix(html);
    if (fixed !== html) { writeFileSync(path, fixed); html = fixed; console.log(`fixed  ${file}`); }
  }
  const problems = check(file, html, sitemap);
  if (problems.length) {
    failed++;
    console.log(`FAIL   ${file}`);
    for (const p of problems) console.log(`         - ${p}`);
  } else {
    console.log(`ok     ${file}`);
  }
}
console.log(`\n${posts.length - failed}/${posts.length} blog posts follow the brand format.`);
if (failed) {
  console.log(doFix ? 'Some problems need a manual fix (see above).' : 'Run `node scripts/brand-seo.mjs --fix`, then fix anything it reports.');
  process.exit(1);
}
