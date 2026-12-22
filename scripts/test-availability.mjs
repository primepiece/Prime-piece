// Checks stock: one-offs, several on hand, repeatable, made to order, failed and abandoned
// payments, and people buying at the same moment, against a simulated Stripe (no network, no keys).
//   node scripts/test-availability.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.STRIPE_SECRET_KEY = 'test'; process.env.STRIPE_WEBHOOK_SECRET = 'whtest';
process.env.RESEND_API_KEY = 'test'; process.env.ADMIN_ACTION_KEY = 'admin'; delete process.env.KLAVIYO_API_KEY;

const products = {}, intents = {}, emails = [];
let stripeDown = false, n = 0;
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url);
  const reply = (data, status = 200) => ({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data) });
  if (u.host === 'api.resend.com') { emails.push(JSON.parse(body)); return reply({ id: 'e' }); }
  assert.equal(u.host, 'api.stripe.com');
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
    if (action === 'cancel') { intents[id].status = 'canceled'; return reply(intents[id]); }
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
console.log('All availability checks passed.');
