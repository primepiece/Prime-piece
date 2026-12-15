// Logged-out browser extraction of a public Instagram post's comments.
// Records Instagram's own comment JSON from network responses (IDs, exact timestamps),
// clicks "Load more comments" at a gentle pace, and saves progress after every step.
// Stops (does not evade) if Instagram redirects to its login / rate-limit page.
//
// Usage: node fetch_browser.js <outDir> [maxClicks]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL_ = 'https://www.instagram.com/p/DgHORz7Tv2F/?hl=en';
const outDir = process.argv[2];
const maxClicks = parseInt(process.argv[3] || '120', 10);
fs.mkdirSync(path.join(outDir, 'raw'), { recursive: true });

const comments = new Map();   // id -> comment
let rawN = 0;
let reported = {};

function walk(o, fn) {
  if (o && typeof o === 'object') { fn(o); for (const k in o) walk(o[k], fn); }
}
function harvest(json) {
  walk(json, (o) => {
    // Instagram comment node shape: pk/id + text + created_at + user.username
    const id = o.pk || o.id;
    if (id && typeof o.text === 'string' && o.created_at && o.user && o.user.username) {
      const key = String(id);
      if (!comments.has(key)) {
        comments.set(key, {
          comment_id: key, username: o.user.username, from_id: o.user.pk || o.user.id || null,
          text: o.text, timestamp_utc: new Date(o.created_at * 1000).toISOString().replace('.000Z', '+0000'),
          parent_id: o.parent_comment_id ? String(o.parent_comment_id) : null,
          is_reply: !!o.parent_comment_id, hidden: null, like_count: o.comment_like_count ?? null,
          source: 'Instagram web (logged-out browser), network JSON',
        });
      }
    }
    if (typeof o.comment_count === 'number' && o.code === 'DgHORz7Tv2F') reported.comment_count = o.comment_count;
    if (typeof o.like_count === 'number' && o.code === 'DgHORz7Tv2F') reported.like_count = o.like_count;
  });
}

function save(status) {
  const meta = {
    shortcode: 'DgHORz7Tv2F', source: 'Instagram web, logged-out browser (network JSON)',
    extraction_finished_utc: new Date().toISOString(), status,
    comments_count_reported: reported.comment_count ?? null, like_count_reported: reported.like_count ?? null,
    displayed_counts_text: reported.displayed || null,
    total_unique_comments: comments.size,
    replies: [...comments.values()].filter(c => c.is_reply).length,
    duplicate_ids_dropped: 0, caption: reported.caption || null, raw_responses: rawN,
  };
  fs.writeFileSync(path.join(outDir, 'comments.json'),
    JSON.stringify({ meta, comments: [...comments.values()] }, null, 1));
  return meta;
}

(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ locale: 'en-NZ', viewport: { width: 1280, height: 1000 } })).newPage();
  p.on('response', async (r) => {
    const u = r.url();
    if (!/graphql|\/api\/v1\//.test(u)) return;
    let t; try { t = await r.text(); } catch (e) { return; }
    if (!/"text"/.test(t) && !/comment_count/.test(t)) return;
    rawN++;
    fs.writeFileSync(path.join(outDir, 'raw', `${String(rawN).padStart(4, '0')}.json`), JSON.stringify({ url: u.slice(0, 300), status: r.status(), at: new Date().toISOString(), body: t }));
    try { harvest(JSON.parse(t)); } catch (e) { /* non-JSON */ }
  });
  await p.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  if (/accounts\/login/.test(p.url())) { console.log(JSON.stringify(save('BLOCKED_AT_START: redirected to login/rate-limit page'))); await b.close(); return; }
  // Embedded JSON in the initial HTML (first page of comments + counts)
  const html = await p.content();
  for (const m of html.matchAll(/<script type="application\/json"[^>]*>(.*?)<\/script>/gs)) { try { harvest(JSON.parse(m[1])); } catch (e) {} }
  reported.caption = await p.evaluate(() => { const h = document.querySelector('h1'); return h ? h.innerText : null; });
  reported.displayed = await p.evaluate(() => [...document.querySelectorAll('[role=button],button,span')].map(e => e.innerText.trim()).filter(t => /^\d[\d,.]*[KkMm]?$/.test(t)).slice(-4).join(' | '));

  let status = 'COMPLETE: no more "Load more comments" button';
  let stale = 0;
  for (let i = 0; i < maxClicks; i++) {
    if (/accounts\/login/.test(p.url())) { status = `STOPPED: redirected to login after ${i} loads`; break; }
    const btn = await p.$('svg[aria-label="Load more comments"]');
    if (!btn) break;
    const before = comments.size;
    try { await btn.click({ timeout: 5000 }); } catch (e) { status = `STOPPED: load-more click failed (${e.message.slice(0, 80)})`; break; }
    await p.waitForTimeout(2500 + Math.random() * 1500);
    // expand any "View replies" toggles that are visible
    for (const el of await p.$$('text=/^View (all )?\\d+ repl/')) { try { await el.click({ timeout: 2000 }); await p.waitForTimeout(1200); } catch (e) {} }
    save('IN_PROGRESS');
    if (comments.size === before) { if (++stale >= 4) { status = 'STOPPED: load-more returned no new comments 4 times'; break; } } else stale = 0;
    if (i === maxClicks - 1) status = `STOPPED: reached maxClicks=${maxClicks}`;
  }
  const meta = save(status);
  console.log(JSON.stringify(meta, null, 1));
  await b.close();
})();
