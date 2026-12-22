// Availability of one-of-one pieces, enforced by the server.
//
// Every table, plinth, board, platter and basin in CATALOG (api/checkout.js) is one of one, so it
// can be bought once. Checkout refuses a piece when either:
//   1. it's in SOLD_PIECES below: sold and shown as Sold on its page; or
//   2. Stripe holds an active "SOLD — …" marker product for it. The webhook creates that marker
//      the moment an online order for the piece is paid, so nothing has to be edited by hand.
//
// To put a piece back on sale (refund, cancelled order): archive its "SOLD — …" product in
// Stripe → Product catalogue, and take it out of SOLD_PIECES if it's listed there.
//
// Christmas Release boards have their own list (lib/release.js) and use the same markers.
// Lives outside /api so it isn't deployed as its own serverless function (Hobby plan limit).

import { stripe, soldProductId, isRelease } from './release.js';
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

export const isPiece = id => typeof id === 'string' && !isVoucher(id) && !isRelease(id);
export const unitsOf = ids => ids.filter(isPiece).flatMap(id => SHARED[id] || [id]);

// Of these listings, the ones that have sold according to the live Stripe markers.
export async function soldListings(ids) {
  const pieces = ids.filter(isPiece);
  const units = [...new Set(unitsOf(pieces))];
  const sold = new Set();
  for (let i = 0; i < units.length; i += 100) {
    const batch = units.slice(i, i + 100);
    const qs = new URLSearchParams({ limit: '100', active: 'true' });
    batch.forEach(u => qs.append('ids[]', soldProductId(u)));
    const { data } = await stripe(`products?${qs}`);
    if (data.error || !Array.isArray(data.data)) throw new Error(data.error ? data.error.message : 'Unexpected Stripe response');
    const markers = new Set(data.data.map(p => p.id));
    batch.filter(u => markers.has(soldProductId(u))).forEach(u => sold.add(u));
  }
  return pieces.filter(id => unitsOf([id]).some(u => sold.has(u)));
}

// Record a sale. A retried webhook for the same order changes nothing. `conflicts` lists pieces
// already sold to a different order: two people paid within moments and one needs a refund.
export async function markPiecesSold(ids, order) {
  const units = [...new Set(unitsOf(ids))];
  const conflicts = [];
  for (const u of units) {
    const { data } = await stripe('products', {
      method: 'POST',
      params: { id: soldProductId(u), name: `SOLD — ${u}`, 'metadata[order]': order },
    });
    if (!data.error) continue;
    if (data.error.code !== 'resource_already_exists') throw new Error(data.error.message);
    const { data: marker } = await stripe(`products/${soldProductId(u)}`);
    if (marker.error) throw new Error(marker.error.message);
    if (marker.active) {
      if ((marker.metadata || {}).order !== order) conflicts.push(u);
      continue;
    }
    // Archived earlier to re-list the piece, and now sold again.
    const { data: again } = await stripe(`products/${soldProductId(u)}`, { method: 'POST', params: { active: 'true', 'metadata[order]': order } });
    if (again.error) throw new Error(again.error.message);
  }
  return { units, conflicts };
}

export async function unmarkPiecesSold(ids) {
  const units = [...new Set(unitsOf(ids))];
  for (const u of units) {
    const { status, data } = await stripe(`products/${soldProductId(u)}`, { method: 'POST', params: { active: 'false' } });
    if (status !== 404 && data.error) throw new Error(data.error.message);
  }
  return units;
}

// Cancel unpaid checkouts for pieces that have just sold, so a payment form someone already has
// open can't take money for them. Looks back a week. Returns how many were cancelled.
export async function cancelOpenPayments(ids, paidIntentId) {
  const units = new Set(unitsOf(ids));
  if (!units.size) return 0;
  const since = Math.floor(Date.now() / 1000) - 7 * 24 * 3600;
  let after = '';
  let cancelled = 0;
  for (let page = 0; page < 5; page++) {
    const { data } = await stripe(`payment_intents?limit=100&created[gte]=${since}${after ? `&starting_after=${after}` : ''}`);
    if (data.error) throw new Error(data.error.message);
    for (const pi of data.data) {
      if (pi.id === paidIntentId || !/^requires_/.test(pi.status)) continue;
      const theirs = unitsOf(((pi.metadata || {}).piece_ids || '').split(',').filter(Boolean));
      if (!theirs.some(u => units.has(u))) continue;
      const { data: done } = await stripe(`payment_intents/${pi.id}/cancel`, { method: 'POST', params: { cancellation_reason: 'abandoned' } });
      if (!done.error) cancelled++;
    }
    if (!data.has_more || !data.data.length) break;
    after = data.data[data.data.length - 1].id;
  }
  return cancelled;
}
