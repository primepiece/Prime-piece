// Checks stock: one-offs, several on hand, repeatable, made to order, failed and abandoned
// payments, and people buying at the same moment, against a simulated Stripe (no network, no keys).
//   node scripts/test-availability.mjs
// The hold tests run against a real, temporary Redis, so they need redis-server installed.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { once } from 'node:events';

process.env.STRIPE_SECRET_KEY = 'test'; process.env.STRIPE_WEBHOOK_SECRET = 'whtest';
process.env.RESEND_API_KEY = 'test'; process.env.ADMIN_ACTION_KEY = 'admin'; delete process.env.KLAVIYO_API_KEY;

const products = {}, intents = {}, emails = [];
let stripeDown = false, redisDown = false, n = 0;

// A throwaway Redis, reached the way the site reaches its own (JSON commands over HTTP).
const PORT = 6390;
const server = spawn('redis-server', ['--port', String(PORT), '--save', '', '--appendonly', 'no'], { stdio: ['ignore', 'pipe', 'ignore'] });
await Promise.race([once(server, 'error').then(() => { throw new Error('redis-server is needed for these tests'); }), (async () => { for await (const c of server.stdout) if (/Ready to accept/.test(c)) return; })()]);
process.on('exit', () => server.kill());
const sock = connect(PORT); let buf = Buffer.alloc(0); const waiting = [];
function parse(at) {
  const e = buf.indexOf('\r\n', at); if (e < 0) return null;
  const line = buf.toString('utf8', at + 1, e), next = e + 2;
  switch (String.fromCharCode(buf[at])) {
    case '+': return [line, next];
    case '-': return [{ error: line }, next];
    case ':': return [Number(line), next];
    case '$': { const l = Number(line); if (l < 0) return [null, next]; return buf.length < next + l + 2 ? null : [buf.toString('utf8', next, next + l), next + l + 2]; }
    default: { let p = next; const out = []; for (let i = 0; i < Number(line); i++) { const r = parse(p); if (!r) return null; out.push(r[0]); p = r[1]; } return [out, p]; }
  }
}
sock.on('data', d => { buf = Buffer.concat([buf, d]); let r; while (buf.length && (r = parse(0))) { buf = buf.subarray(r[1]); waiting.shift()(r[0]); } });
const redis = (...a) => new Promise(done => { waiting.push(done); sock.write(`*${a.length}\r\n${a.map(x => `$${Buffer.byteLength(x)}\r\n${x}\r\n`).join('')}`); });
process.env.KV_REST_API_URL = 'https://redis.test'; process.env.KV_REST_API_TOKEN = 'test';
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url);
  const reply = (data, status = 200) => ({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data) });
  if (u.host === 'api.resend.com') { emails.push(JSON.parse(body)); return reply({ id: 'e' }); }
  if (u.host === 'redis.test') {
    if (redisDown) throw new Error('unreachable');
    const r = await redis(...JSON.parse(body));
    return r && r.error ? reply({ error: r.error }, 400) : reply({ result: r });
  }
  assert.equal(u.host, 'api.stripe.com');
  await new Promise(r => setTimeout(r, Math.random() * 3)); // replies come back in any order
  if (stripeDown) return reply({ error: { message: 'down' } }, 500);
  const p = new URLSearchParams(body || ''), [, , kind, id, action] = u.pathname.split('/');
  const meta = o => { for (const [k, v] of p) { const m = /^metadata\[(.+)\]$/.exec(k); if (m) o.metadata[m[1]] = v; } };
  if (kind === 'products') {
    if (!id && method === 'GET') return reply({ data: u.searchParams.getAll('ids[]').map(i => products[i]).filter(x => x && x.active) });
    if (!id) {
      const pid = p.get('id');
      if (products[pid]) return reply({ error: { code: 'resource_already_exists', message: 'exists' } }, 400);
      meta(products[pid] = { id: pid, active: true, metadata: {} }); return reply(products[pid]);
    }
    if (!products[id]) return reply({ error: { message: 'none' } }, 404);
    if (method === 'POST') { meta(products[id]); if (p.has('active')) products[id].active = p.get('active') === 'true'; }
    return reply(products[id]);
  }
  if (kind === 'payment_intents') {
    if (!id && method === 'GET') return reply({ data: Object.values(intents), has_more: false });
    if (!id) { const pi = { id: `pi_test${String(++n).padStart(10, '0')}`, status: 'requires_payment_method', amount: +p.get('amount'), metadata: {} }; pi.client_secret = `${pi.id}_secret_x`; meta(pi); intents[pi.id] = pi; return reply(pi); }
    if (!intents[id]) return reply({ error: { message: 'none' } }, 404);
    if (action === 'cancel') { if (!/^requires_/.test(intents[id].status)) return reply({ error: { message: 'cannot cancel' } }, 400); intents[id].status = 'canceled'; return reply(intents[id]); }
    if (method === 'POST') { meta(intents[id]); intents[id].amount = +p.get('amount'); }
    return reply(intents[id]);
  }
  throw new Error(`Unexpected Stripe call ${method} ${u.pathname}`);
};

const { default: checkout, CATALOG, NOT_SOLD_ONLINE } = await import('../api/checkout.js');
const { default: webhook } = await import('../api/webhook.js');
const { SOLD_PIECES, STOCK } = await import('../lib/stock.js');
const { pageProducts } = await import('../lib/product-feed.js');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mkRes = () => ({ code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, send(b) { this.body = b; return this; }, end() { return this; } });
const buy = async (ids, extra = {}) => { const res = mkRes(); await checkout({ method: 'POST', query: {}, headers: {}, body: { items: ids.map(id => ({ id, price: 1 })), customer: { name: 'Test Buyer', email: 'test@example.com', delivery: 'pickup' }, ...extra } }, res); return res; };
const get = async query => { const res = mkRes(); await checkout({ method: 'GET', query, headers: {} }, res); return res; };
const stripeEvent = async (type, id) => {
  const pi = intents[id];
  const raw = JSON.stringify({ type, data: { object: pi } });
  const t = Math.floor(Date.now() / 1000);
  const req = Readable.from([Buffer.from(raw)]); req.method = 'POST';
  req.headers = { 'stripe-signature': `t=${t},v1=${createHmac('sha256', 'whtest').update(`${t}.${raw}`).digest('hex')}` };
  const res = mkRes(); await webhook(req, res); assert.equal(res.code, 200); return res;
};
const pay = async id => { intents[id].status = 'succeeded'; const from = emails.length; await stripeEvent('payment_intent.succeeded', id); return emails.slice(from).map(e => e.html).join('\n'); };
const available = async id => (await buy([id])).code === 200;
const idOf = r => r.body.clientSecret.split('_secret_')[0];
const test = async (name, fn) => { await fn(); console.log('ok  ', name); };

await test(`all ${SOLD_PIECES.size} sold pieces are refused`, async () => { for (const id of SOLD_PIECES) { assert.ok(CATALOG[id], id); assert.equal((await buy([id])).code, 409, id); } });
await test('a sold piece blocks the whole mixed cart', async () => assert.equal((await buy(['table-jade-jewel', 'platter-dune'])).code, 409));
await test('available pieces still check out at the catalogue price', async () => {
  for (const id of Object.keys(CATALOG).filter(i => !NOT_SOLD_ONLINE.has(i) && !/^(release|xmas|voucher)/.test(i))) { const r = await buy([id]); assert.equal(r.code, 200, id); assert.equal(r.body.amount, CATALOG[id].price, id); }
});
await test('the same piece twice is refused; two vouchers are fine', async () => {
  assert.equal((await buy(['table-jade-jewel', 'table-jade-jewel'])).code, 400);
  assert.equal((await buy(['rosso-bundle', 'plinth-rosso-africano-plinth'])).code, 400);
  assert.equal((await buy(['voucher-100', 'voucher-100'])).code, 200);
});
await test('paying takes a piece off sale and cancels other open payments for it', async () => {
  const a = await buy(['table-lunar-river']), b = await buy(['table-lunar-river']), other = await buy(['table-sage-plateau']);
  assert.match(await pay(idOf(a)), /Off sale online: table-lunar-river/);
  assert.equal(intents[idOf(b)].status, 'canceled'); assert.equal(intents[idOf(other)].status, 'requires_payment_method');
  assert.equal((await buy(['table-lunar-river'])).code, 409);
  assert.doesNotMatch(await pay(idOf(a)), /SOLD TWICE/); // Stripe retrying the webhook
});
await test('two payments in the same instant raise an alert', async () => {
  const a = await buy(['plinth-florim']), b = await buy(['plinth-florim']);
  await pay(idOf(a)); assert.match(await pay(idOf(b)), /SOLD TWICE: plinth-florim/);
});
await test('bundles and pairs share stock', async () => {
  await pay(idOf(await buy(['rosso-bundle'])));
  assert.equal((await buy(['plinth-rosso-africano-table-2'])).code, 409); assert.equal((await buy(['plinth-rosso-africano-plinth'])).code, 409);
  await pay(idOf(await buy(['table-twin-jade-single']))); assert.equal((await buy(['table-twin-jade'])).code, 409);
});
await test('by-hand mark sold and re-list work, and need the key', async () => {
  assert.equal((await get({ admin_mark_sold: '1', key: 'wrong', items: 'table-jade-jewel' })).code, 403);
  assert.equal((await get({ admin_mark_sold: '1', key: 'admin', items: 'table-jade-jewel' })).code, 200);
  assert.equal((await buy(['table-jade-jewel'])).code, 409);
  assert.equal((await get({ admin_unmark_sold: '1', key: 'admin', items: 'table-jade-jewel' })).code, 200);
  assert.equal((await buy(['table-jade-jewel'])).code, 200);
  assert.equal((await get({ admin_mark_sold: '1', key: 'admin', items: 'voucher-100' })).code, 400);
});
await test('failed payment: stock is untouched, and the customer can try again and pay', async () => {
  const a = await buy(['table-desert-crown']), id = idOf(a), sent = emails.length;
  intents[id].status = 'requires_payment_method'; await stripeEvent('payment_intent.payment_failed', id);
  assert.equal(emails.length, sent); assert.ok(await available('table-desert-crown'));
  assert.match(await pay(id), /Off sale online: table-desert-crown/); assert.ok(!await available('table-desert-crown'));
});
await test('abandoned checkout: never holds a piece, and never takes it off sale', async () => {
  const left = await buy(['table-midnight-moon']); await stripeEvent('payment_intent.canceled', idOf(left));
  assert.ok(await available('table-midnight-moon'));
  assert.match(await pay(idOf(await buy(['table-midnight-moon']))), /Off sale online: table-midnight-moon/);
  assert.equal(intents[idOf(left)].status, 'canceled');
});
await test('several on hand: sells exactly that many, and only then closes other checkouts', async () => {
  STOCK['board-crystal-mist'] = { qty: 3 };
  assert.equal((await buy(Array(4).fill('board-crystal-mist'))).code, 400);
  const a = await buy(['board-crystal-mist']), b = await buy(['board-crystal-mist', 'board-crystal-mist']), c = await buy(['board-crystal-mist']);
  assert.match(await pay(idOf(a)), /board-crystal-mist: 2 left/);
  assert.equal(intents[idOf(b)].status, 'requires_payment_method'); assert.equal(intents[idOf(c)].status, 'requires_payment_method');
  await pay(idOf(a)); // Stripe retrying the webhook uses nothing up
  assert.match(await pay(idOf(b)), /Off sale online: board-crystal-mist/);
  assert.equal(intents[idOf(c)].status, 'canceled'); assert.ok(!await available('board-crystal-mist'));
  await get({ admin_unmark_sold: '1', key: 'admin', items: 'board-crystal-mist' }); // one more made
  assert.ok(await available('board-crystal-mist')); assert.equal((await buy(['board-crystal-mist', 'board-crystal-mist'])).code, 400);
});
await test('several on hand: a numbered design is not confused with a second piece', async () => {
  STOCK['board-burgundy-red'] = { qty: 2 };
  await pay(idOf(await buy(['board-burgundy-red']))); await pay(idOf(await buy(['board-burgundy-red'])));
  assert.ok(!await available('board-burgundy-red')); assert.ok(await available('board-burgundy-red-2'));
});
await test('repeatable: any number of orders, never marked sold, never discontinued', async () => {
  STOCK['plinth-navarro'] = { repeat: true };
  const open = await buy(['plinth-navarro']);
  for (let i = 0; i < 3; i++) assert.doesNotMatch(await pay(idOf(await buy(['plinth-navarro']))), /Off sale|SOLD TWICE/);
  assert.equal(intents[idOf(open)].status, 'requires_payment_method'); assert.ok(await available('plinth-navarro'));
  assert.ok(!Object.keys(products).some(p => p.includes('navarro')));
});
await test('made to order: enquiry only; a ready basin that sells can still be made to order', async () => {
  for (const id of Object.keys(CATALOG).filter(i => i.startsWith('basin-') && i !== 'basin-beige')) assert.notEqual((await buy([id])).code, 200, id);
  await pay(idOf(await buy(['basin-beige'])));
  const r = await buy(['basin-beige']); assert.equal(r.code, 409); assert.match(r.body.error, /made to order/);
});
await test('ten people paying at the same moment: one gets it, nine are flagged', async () => {
  const orders = await Promise.all(Array.from({ length: 10 }, () => buy(['table-obsidian-storm'])));
  const from = emails.length;
  await Promise.all(orders.map(o => { intents[idOf(o)].status = 'succeeded'; return stripeEvent('payment_intent.succeeded', idOf(o)); }));
  assert.equal(emails.slice(from).filter(e => /SOLD TWICE/.test(e.html)).length, 9);
});
await test('ten at the same moment for three on hand: three filled, seven flagged', async () => {
  STOCK['board-emerald-veil'] = { qty: 3 };
  const orders = await Promise.all(Array.from({ length: 10 }, () => buy(['board-emerald-veil'])));
  const from = emails.length;
  await Promise.all(orders.map(o => { intents[idOf(o)].status = 'succeeded'; return stripeEvent('payment_intent.succeeded', idOf(o)); }));
  assert.equal(emails.slice(from).filter(e => /SOLD TWICE/.test(e.html)).length, 7);
});
await test('Christmas Release still works', async () => {
  const r = await buy(['release-red']); assert.equal(r.code, 200); await pay(idOf(r));
  assert.equal((await buy(['release-red'])).code, 409); assert.equal((await buy(['release-set'])).code, 409);
});
await test('the product feed drops pieces sold online', async () => {
  const xml = (await get({ feed: 'products' })).body;
  assert.doesNotMatch(xml, /<g:id>table-lunar-river</); assert.match(xml, /<g:id>table-sage-plateau</);
});
await test('if availability can\'t be confirmed, nothing is sold', async () => { stripeDown = true; assert.equal((await buy(['table-sage-plateau'])).code, 503); stripeDown = false; });
await test('no page offers Add to Cart on a sold piece', async () => {
  for (const p of await pageProducts(root)) if (!p.sold) assert.ok(!SOLD_PIECES.has(p.id), `${p.id} on ${p.page}`);
  const gallery = await readFile(path.join(root, 'gallery.html'), 'utf8');
  for (const [, id] of gallery.matchAll(/data-cart-id="([^"]+)"/g)) assert.ok(CATALOG[id] && !NOT_SOLD_ONLINE.has(id), `gallery ${id}`);
});

// ── Holds: pressing Pay ──
const hold = async r => { const res = mkRes(); await checkout({ method: 'POST', query: {}, headers: {}, body: { hold: r.body.clientSecret } }, res); return res; };
const charge = id => { const ok = /^requires_/.test(intents[id].status); if (ok) intents[id].status = 'succeeded'; return ok; }; // Stripe refuses a cancelled payment
const webhookFor = async id => { const from = emails.length; await stripeEvent('payment_intent.succeeded', id); return emails.slice(from).map(e => e.html).join('\n'); };
const expire = async (unit, id) => { const v = await redis('HGET', `pp:hold:${unit}`, id); assert.ok(v, 'has a hold'); await redis('HSET', `pp:hold:${unit}`, id, `${v.split(':')[0]}:1`); };
const relist = async (...ids) => { for (const id of ids) for (const k of Object.keys(products)) if (k.startsWith(`pp_sold_${id.replace(/-/g, '_')}`)) delete products[k]; };

for (let round = 1; round <= 25; round++) {
  const unit = 'table-sage-plateau';
  await relist(unit); await redis('FLUSHALL');
  const people = await Promise.all(Array.from({ length: 8 }, () => buy([unit])));
  const from = emails.length;
  const got = await Promise.all(people.map(async p => { const h = await hold(p); if (h.code !== 200) return h; assert.ok(charge(idOf(p))); await stripeEvent('payment_intent.succeeded', idOf(p)); return h; }));
  assert.equal(got.filter(h => h.code === 200).length, 1, `round ${round}`);
  assert.ok(got.filter(h => h.code !== 200).every(h => h.code === 409 && /haven't been charged/.test(h.body.error)));
  assert.doesNotMatch(emails.slice(from).map(e => e.html).join(), /SOLD TWICE/);
}
console.log('ok   eight people press Pay together, 25 times over: exactly one is charged each time');

await test('the same customer can retry a declined card, and others wait', async () => {
  await relist('table-sage-plateau'); await redis('FLUSHALL');
  const a = await buy(['table-sage-plateau']), b = await buy(['table-sage-plateau']);
  assert.equal((await hold(a)).code, 200); const w = await hold(b); assert.equal(w.code, 409); assert.match(w.body.error, /Someone else is paying for the/);
  assert.equal((await hold(a)).code, 200);
});
await test('an abandoned payment frees the piece, and can no longer be paid', async () => {
  await relist('table-sage-plateau'); await redis('FLUSHALL');
  const a = await buy(['table-sage-plateau']), b = await buy(['table-sage-plateau']);
  await hold(a); await expire('table-sage-plateau', idOf(a));
  assert.equal((await hold(b)).code, 200); assert.equal(charge(idOf(a)), false);
  const back = await hold(a); assert.equal(back.code, 409); assert.ok(back.body.restart);
});
await test('a payment that went through is never taken over, even if we were not told yet', async () => {
  await relist('table-sage-plateau'); await redis('FLUSHALL');
  const a = await buy(['table-sage-plateau']), b = await buy(['table-sage-plateau']);
  await hold(a); charge(idOf(a)); await expire('table-sage-plateau', idOf(a));
  assert.equal((await hold(b)).code, 409);
  assert.doesNotMatch(await webhookFor(idOf(a)), /SOLD TWICE/);
  assert.match((await hold(b)).body.error, /sold|timed out/);
  assert.equal(await redis('HLEN', 'pp:hold:table-sage-plateau'), 0);
});
await test('a slow payment and a late takeover: only one goes through', async () => {
  for (let i = 0; i < 20; i++) {
    await relist('table-sage-plateau'); await redis('FLUSHALL');
    const a = await buy(['table-sage-plateau']), b = await buy(['table-sage-plateau']);
    await hold(a); await expire('table-sage-plateau', idOf(a));
    const [pa, pb] = await Promise.all([(async () => { const h = await hold(a); return h.code === 200 && charge(idOf(a)); })(), (async () => { const h = await hold(b); return h.code === 200 && charge(idOf(b)); })()]);
    assert.ok(!(pa && pb), 'both charged');
  }
});
await test('a cart is held whole or not at all', async () => {
  await relist('table-sage-plateau', 'table-jade-jewel'); await redis('FLUSHALL');
  const a = await buy(['table-sage-plateau']), b = await buy(['table-jade-jewel', 'table-sage-plateau']), c = await buy(['table-jade-jewel']);
  await hold(a); assert.equal((await hold(b)).code, 409); assert.equal((await hold(c)).code, 200);
});
await test('bundles and pairs share holds', async () => {
  await relist('plinth-rosso-africano-table-2', 'plinth-rosso-africano-plinth'); await redis('FLUSHALL');
  const a = await buy(['rosso-bundle']), b = await buy(['plinth-rosso-africano-plinth']);
  assert.equal((await hold(a)).code, 200); assert.equal((await hold(b)).code, 409);
});
await test('several on hand: as many customers as pieces; repeatable designs never wait', async () => {
  STOCK['board-crystal-mist'] = { qty: 3 }; STOCK['plinth-dekton-sirius-side'] = { repeat: true };
  await relist('board-crystal-mist'); await redis('FLUSHALL');
  const many = async id => (await Promise.all((await Promise.all(Array.from({ length: 6 }, () => buy([id])))).map(hold))).filter(h => h.code === 200).length;
  assert.equal(await many('board-crystal-mist'), 3); assert.equal(await many('plinth-dekton-sirius-side'), 6);
});
await test('Christmas Release boards and the set share holds', async () => {
  await relist('release-red', 'release-green', 'release-white'); await redis('FLUSHALL');
  const a = await buy(['release-set']), b = await buy(['release-green']);
  assert.equal((await hold(a)).code, 200); assert.equal((await hold(b)).code, 409);
  charge(idOf(a)); await webhookFor(idOf(a)); assert.match((await hold(b)).body.error, /sold/);
  charge(idOf(b)); assert.match(await webhookFor(idOf(b)), /SOLD TWICE: release-green/);
});
await test('a stranger can\'t hold with a guessed payment id', async () => {
  const a = await buy(['table-jade-jewel']); a.body.clientSecret = `${idOf(a)}_secret_guess`; assert.equal((await hold(a)).code, 400);
});
await test('if Redis is down, checkout still works and still refuses sold pieces', async () => {
  await relist('table-sage-plateau'); redisDown = true;
  const err = console.error; console.error = () => {};
  const a = await buy(['table-sage-plateau']), b = await buy(['table-sage-plateau']);
  assert.equal((await hold(a)).code, 200); charge(idOf(a)); await webhookFor(idOf(a));
  assert.equal((await hold(b)).code, 409); console.error = err; redisDown = false;
});
await test('if Stripe is down, nobody is sent on to pay', async () => {
  await relist('table-sage-plateau'); const a = await buy(['table-sage-plateau']); const err = console.error; console.error = () => {};
  stripeDown = true; assert.notEqual((await hold(a)).code, 200); stripeDown = false; console.error = err;
});
console.log('All availability checks passed.');
process.exit(0);
