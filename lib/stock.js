// What can be bought online, enforced by the server.
//
// Three kinds of piece:
//   one on hand   — the default. One physical piece; the first paid order takes it off sale.
//   several       — { qty: 3 }. Each paid order uses one up; off sale once all are gone.
//   repeatable    — { repeat: true }. Made again for each order, so it never goes off sale.
// Anything other than the default goes in STOCK below. "Off sale" means the piece on hand has
// sold, not that the design is finished: update the number here, or re-list it, any time.
//
// Made-to-order basins aren't bought online: they're enquiries, so nothing here affects them.
//
// Checkout refuses a piece when it's in SOLD_PIECES (shown as Sold on its page), or when Stripe
// holds as many active "SOLD — …" marker products for it as there were pieces. The webhook
// creates one marker per piece the moment an order is PAID. A failed, abandoned or unfinished
// payment never changes stock.
//
// To put a piece back on sale (refund, cancelled order, another one made): archive one of its
// "SOLD — …" products in Stripe → Product catalogue, and take it out of SOLD_PIECES if listed.
//
// Christmas Release boards have their own list (lib/release.js) and use the same markers.
// Lives outside /api so it isn't deployed as its own serverless function (Hobby plan limit).

import { stripe, soldProductId, isRelease, RELEASE_ITEMS, soldBoards } from './release.js';
import { isVoucher } from './vouchers.js';

export const SOLD_PIECES = new Set([
  'table-jade-rain', 'table-dark-current',
  'board-green-onyx', 'board-green-onyx-2', 'board-green-onyx-3', 'board-green-onyx-4',
  'board-white-haven', 'board-teal-tide-2', 'board-teal-tide-4', 'board-teal-tide-5',
  'board-emerald-vein', 'board-emerald-vein-2', 'board-emerald-vein-3', 'board-emerald-vein-4',
  'board-pink-storm', 'board-pink-storm-2', 'board-pink-storm-3', 'board-pink-storm-4', 'board-pink-storm-5',
  'board-india-green', 'board-volcanic-ash', 'board-silver-drift', 'board-silver-drift-2',
  'board-blush-granite', 'board-titanium-granite', 'board-rosso-levanto', 'board-jade-mist',
  'platter-rosa-cloud', 'platter-teal-tide', 'platter-teal-tide-2', 'platter-dune',
  'platter-sienna-rose', 'platter-emerald-vein',
]);

// Listings that share physical pieces. Everything else is its own single piece.
// Twin Jade is one pair: once the set or a single sells, both listings come off sale and the
// order email says so. If one table is left, sell it by enquiry.
const SHARED = {
  'rosso-bundle': ['plinth-rosso-africano-table-2', 'plinth-rosso-africano-plinth'],
  'table-twin-jade': ['table-twin-jade'],
  'table-twin-jade-single': ['table-twin-jade'],
};

// Pieces that aren't simply "one on hand". Filled in from James's stocktake; examples:
//   'board-crystal-mist': { qty: 3 },
//   'plinth-dekton-sirius-side': { repeat: true },
export const STOCK = {
  'basin-beige': { qty: 1, after: 'It can still be made to order: get in touch.' },
};
const DEFAULT_AFTER = 'Get in touch if you\u2019d like one made for you.';

export const isPiece = id => typeof id === 'string' && !isVoucher(id) && !isRelease(id);
export const unitsOf = ids => ids.filter(isPiece).flatMap(id => SHARED[id] || [id]);
const isRepeat = unit => !!(STOCK[unit] || {}).repeat;
const qtyOf = unit => isRepeat(unit) ? Infinity : (STOCK[unit] || {}).qty || 1;
export const afterSale = id => (STOCK[unitsOf([id])[0]] || {}).after || DEFAULT_AFTER;

const count = units => units.reduce((m, u) => m.set(u, (m.get(u) || 0) + 1), new Map());
// One marker per piece on hand. The double underscore keeps "Pink Storm, second piece" apart
// from the board called Pink Storm II (board-pink-storm-2).
const slotIds = unit => Array.from({ length: qtyOf(unit) }, (_, i) => soldProductId(unit) + (i ? `__${i + 1}` : ''));

// How many of each unit are left, according to the live Stripe markers: Map(unit → number).
async function remaining(units) {
  const left = new Map([...new Set(units)].map(u => [u, qtyOf(u)]));
  const slots = [...left.keys()].filter(u => !isRepeat(u)).flatMap(u => slotIds(u).map(id => [id, u]));
  for (let i = 0; i < slots.length; i += 100) {
    const batch = new Map(slots.slice(i, i + 100));
    const qs = new URLSearchParams({ limit: '100', active: 'true' });
    for (const id of batch.keys()) qs.append('ids[]', id);
    const { data } = await stripe(`products?${qs}`);
    if (data.error || !Array.isArray(data.data)) throw new Error(data.error ? data.error.message : 'Unexpected Stripe response');
    for (const p of data.data) if (batch.has(p.id)) left.set(batch.get(p.id), left.get(batch.get(p.id)) - 1);
  }
  return left;
}

// Of these listings, the ones with nothing left.
export async function soldListings(ids) {
  const pieces = ids.filter(isPiece);
  const left = await remaining(unitsOf(pieces));
  return pieces.filter(id => unitsOf([id]).some(u => left.get(u) < 1));
}

// Can this cart be filled? `gone` has sold out; `short` is in the cart more often than we have it.
export async function checkCart(ids) {
  const pieces = ids.filter(isPiece);
  const left = await remaining(unitsOf(pieces));
  const wanted = count(unitsOf(pieces));
  const uniq = [...new Set(pieces)];
  return {
    gone: uniq.filter(id => unitsOf([id]).some(u => left.get(u) < 1)),
    short: uniq.filter(id => unitsOf([id]).some(u => left.get(u) >= 1 && left.get(u) < wanted.get(u))),
  };
}

// The one-off units an order needs held while it's being paid for (lib/hold.js), from the order's
// metadata: Map(unit → how many). Repeatable pieces and vouchers are left out.
export function heldUnits({ piece_ids = '', release_items = '' } = {}) {
  const list = s => s.split(',').filter(Boolean);
  return count([...unitsOf(list(piece_ids)).filter(u => !isRepeat(u)), ...list(release_items).flatMap(id => RELEASE_ITEMS[id] || [])]);
}

// How many of each of those are left, Christmas Release boards included.
export async function unitsLeft(units) {
  const boards = units.filter(isRelease);
  const [left, sold] = await Promise.all([remaining(units.filter(u => !isRelease(u))), boards.length ? soldBoards() : {}]);
  for (const b of boards) left.set(b, sold[b] ? 0 : 1);
  return left;
}

// Record a paid order. A retried webhook for the same order changes nothing. Creating a Stripe
// product with a fixed id can only succeed once, which is what stops two orders taking the same
// piece. `conflicts` lists pieces this order paid for after the last one had gone.
export async function markPiecesSold(ids, order) {
  const conflicts = [], left = {};
  for (const [u, wanted] of count(unitsOf(ids))) {
    if (isRepeat(u)) continue;
    const slots = slotIds(u);
    const read = async id => {
      const { status, data } = await stripe(`products/${id}`);
      if (status === 404) return null;
      if (data.error) throw new Error(data.error.message);
      return data;
    };
    const mine = m => m && m.active && (m.metadata || {}).order === order;
    let need = wanted - (await Promise.all(slots.map(read))).filter(mine).length;
    for (const id of slots) {
      if (need < 1) break;
      const { data } = await stripe('products', { method: 'POST', params: { id, name: `SOLD — ${u}`, 'metadata[order]': order } });
      if (!data.error) { need--; continue; }
      if (data.error.code !== 'resource_already_exists') throw new Error(data.error.message);
      const marker = await read(id);
      if (marker && marker.active) continue;
      // Archived earlier to re-list the piece, and now sold again.
      const { data: again } = await stripe(`products/${id}`, { method: 'POST', params: { active: 'true', 'metadata[order]': order } });
      if (again.error) throw new Error(again.error.message);
      need--;
    }
    if (need > 0) conflicts.push(u);
  }
  const units = [...new Set(unitsOf(ids))];
  for (const [u, n] of await remaining(units)) left[u] = n;
  return { units, conflicts, left };
}

// What the order email tells James about stock.
export function stockLines({ units, conflicts, left }) {
  const off = units.filter(u => left[u] < 1), some = units.filter(u => left[u] >= 1 && left[u] !== Infinity);
  const lines = [];
  if (conflicts.length) lines.push(`⚠️ SOLD TWICE: ${conflicts.join(', ')} had already gone to another order. Call this customer: offer one made for them, or a refund.`);
  if (off.length) lines.push(`Off sale online: ${off.join(', ')}. Have another, or making more? Archive its "SOLD — …" product in Stripe to put it back on sale.`);
  if (off.includes('table-twin-jade')) lines.push('Twin Jade: the set and the single are both off sale now. If one table is left, sell it by enquiry.');
  some.forEach(u => lines.push(`${u}: ${left[u]} left online`));
  return lines;
}

// Put one of each back on sale.
export async function unmarkPiecesSold(ids) {
  const units = [...new Set(unitsOf(ids))].filter(u => !isRepeat(u));
  for (const u of units) {
    for (const id of slotIds(u).reverse()) {
      const { status, data } = await stripe(`products/${id}`);
      if (status === 404) continue;
      if (data.error) throw new Error(data.error.message);
      if (!data.active) continue;
      const { data: done } = await stripe(`products/${id}`, { method: 'POST', params: { active: 'false' } });
      if (done.error) throw new Error(done.error.message);
      break;
    }
  }
  return units;
}

// Cancel unpaid checkouts that can no longer be filled, so a payment form someone already has
// open can't take money for them. Looks back a week. Returns how many were cancelled.
export async function cancelOpenPayments(ids, paidIntentId) {
  const left = await remaining(unitsOf(ids));
  if (![...left.values()].some(n => n !== Infinity)) return 0;
  const since = Math.floor(Date.now() / 1000) - 7 * 24 * 3600;
  let after = '';
  let cancelled = 0;
  for (let page = 0; page < 5; page++) {
    const { data } = await stripe(`payment_intents?limit=100&created[gte]=${since}${after ? `&starting_after=${after}` : ''}`);
    if (data.error) throw new Error(data.error.message);
    for (const pi of data.data) {
      if (pi.id === paidIntentId || !/^requires_/.test(pi.status)) continue;
      const theirs = unitsOf(((pi.metadata || {}).piece_ids || '').split(',').filter(Boolean));
      if (![...count(theirs)].some(([u, wanted]) => left.has(u) && left.get(u) < wanted)) continue;
      const { data: done } = await stripe(`payment_intents/${pi.id}/cancel`, { method: 'POST', params: { cancellation_reason: 'abandoned' } });
      if (!done.error) cancelled++;
    }
    if (!data.has_more || !data.data.length) break;
    after = data.data[data.data.length - 1].id;
  }
  return cancelled;
}
