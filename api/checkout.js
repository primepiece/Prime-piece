import { RELEASE_LIVE, isRelease, RELEASE_ITEMS, soldItems, markSold, unmarkSold, stripe } from '../lib/release.js';
import { SOLD_PIECES, isPiece, afterSale, soldListings, checkCart, stockLines, markPiecesSold, unmarkPiecesSold, cancelOpenPayments, heldUnits } from '../lib/stock.js';
import { holdPieces, releaseHold } from '../lib/hold.js';
import { buildProductFeed } from '../lib/product-feed.js';
import { VOUCHER_VALUES, isVoucher, findVoucher, spendVoucher, issueVoucher, voucherEmailHtml, sendEmail, GIFT_CARD_LIVE, GIFT_CARD_PRICE } from '../lib/vouchers.js';

// Authoritative server-side price catalogue.
// Client sends only product IDs — prices and names always come from here.
// Also checked by the product feed (lib/product-feed.js).
export const CATALOG = {
  // Basins
  'basin-carrara':    { name: 'White Carrara Vessel Basin', price: 1350 },
  'basin-beige':      { name: 'Warm Beige Vessel Basin', price: 1100 },
  'basin-nero':       { name: 'Nero Marquina Vessel Basin', price: 1200 },
  'basin-green':      { name: 'Dark Green Marble Vessel Basin', price: 1220 },
  'basin-white-onyx': { name: 'White Onyx Vessel Basin', price: 1550 },
  'basin-statuario':  { name: 'Statuario Vessel Basin',            price: 1390 },
  'basin-pietra':     { name: 'Pietra Grey Vessel Basin', price: 1500 },
  'basin-pink-purple':{ name: 'Pink Purple Onyx Vessel Basin', price: 2300 },
  'basin-tiger':      { name: 'Tiger Onyx Vessel Basin', price: 1650 },
  'basin-pink-shell': { name: 'Pink Onyx Shell Vessel Basin',      price: 1590 },
  'basin-yellow':     { name: 'Yellow Onyx Vessel Basin',          price: 1450 },
  // Serving boards
  'board-emerald-vein':  { name: 'Emerald Vein', price: 99 },
  'board-emerald-vein-2':{ name: 'Emerald Vein II', price: 99 },
  'board-emerald-vein-3':{ name: 'Emerald Vein III', price: 99 },
  'board-emerald-vein-4':{ name: 'Emerald Vein IV', price: 99 },
  'board-burgundy-red':  { name: 'Maroon Magic', price: 99 },
  'board-burgundy-red-2':{ name: 'Maroon Magic II', price: 99 },
  'board-green-onyx':    { name: 'Jade Cloud', price: 99 },
  'board-green-onyx-2':  { name: 'Jade Cloud II', price: 99 },
  'board-green-onyx-3':  { name: 'Jade Cloud III', price: 99 },
  'board-green-onyx-4':  { name: 'Jade Cloud IV', price: 99 },
  'board-india-green':   { name: 'Forest Stone', price: 99 },
  'board-pink-storm':    { name: 'Pink Storm', price: 99 },
  'board-pink-storm-2':  { name: 'Pink Storm II', price: 99 },
  'board-pink-storm-3':  { name: 'Pink Storm III', price: 99 },
  'board-pink-storm-4':  { name: 'Pink Storm IV', price: 99 },
  'board-pink-storm-5':  { name: 'Pink Storm V', price: 99 },
  'board-silver-drift':  { name: 'Silver Drift', price: 99 },
  'board-silver-drift-2':{ name: 'Silver Drift II', price: 99 },
  'board-teal-tide-2':   { name: 'Teal Tide II', price: 99 },
  'board-teal-tide-4':   { name: 'Teal Tide IV', price: 99 },
  'board-teal-tide-5':   { name: 'Teal Tide V', price: 99 },
  'board-blush-granite': { name: 'Blush Granite', price: 99 },
  'board-titanium-granite': { name: 'Midnight Gold', price: 99 },
  'board-volcanic-ash':  { name: 'Volcanic Ash', price: 99 },
  'board-white-haven':   { name: 'White Haven', price: 99 },
  'board-jade-mist':     { name: 'Jade Mist — LITE Collection (Porcelain)', price: 99 },
  'board-rosso-levanto': { name: 'Rosso Levanto', price: 99 },
  'board-rosso-levanto-2': { name: 'Rosso Levanto II', price: 99 },
  'board-crystal-mist':  { name: 'Crystal Mist', price: 99 },
  'board-emerald-origin': { name: 'Emerald Origin', price: 99 },
  'board-emerald-veil':  { name: 'Emerald Veil — LITE Collection (Porcelain)', price: 99 },
  // Entertaining platters
  'platter-rosa-cloud':  { name: 'Rosa Cloud — Entertaining Platter', price: 189 },
  'platter-teal-tide':   { name: 'Teal Tide — Entertaining Platter', price: 189 },
  'platter-teal-tide-2': { name: 'Teal Tide II — Entertaining Platter', price: 189 },
  'platter-dune':        { name: 'Dune — Entertaining Platter', price: 189 },
  'platter-silver-mist': { name: 'Silver Mist — Entertaining Platter', price: 189 },
  'platter-sienna-rose': { name: 'Sienna Rose — Entertaining Platter', price: 189 },
  'platter-maroon-magic':{ name: 'Maroon Magic — Entertaining Platter', price: 189 },
  'platter-jade-cloud':  { name: 'Jade Cloud — Entertaining Platter', price: 189 },
  'platter-emerald-vein':{ name: 'Emerald Vein — Entertaining Platter', price: 189 },
  // Plinths
  'plinth-dekton-sirius-side':       { name: 'Dekton Sirius Coffee Table Plinth', price: 1950 },
  'plinth-florim':                   { name: 'Florim Plinth',                     price: 3200 },
  'plinth-grey-porcelain-450':       { name: 'Grey Porcelain Side Plinth',        price: 700  },
  'plinth-grey-porcelain-800':       { name: 'Grey Porcelain Plinth',             price: 1499 },
  'plinth-indian-green-2':           { name: 'Indian Green Marble Plinth',        price: 4000 },
  'plinth-navarro':                  { name: 'Navarro Marble Plinth',             price: 3499 },
  'plinth-rosso-africano-plinth':    { name: 'Rosso Africano Marble Plinth',      price: 3800 },
  'plinth-rosso-africano-table-2':   { name: 'Rosso Africano Marble Table', price: 4900 },
  'plinth-rosso-levanto-plinth':     { name: 'Rosso Levanto Marble Plinth',       price: 1400 },
  'plinth-verde-apli-table':         { name: 'Verde Alpi Marble Table', price: 4000 },
  // Tables — coffee & side
  'table-amazon-vein-2':    { name: 'Amazon Vein II', price: 520 },
  'table-arctic-vein':      { name: 'Arctic Vein', price: 520 },
  'table-blue-slate':       { name: 'Blue Slate', price: 480 },
  'table-dark-current':     { name: 'Dark Current', price: 510 },
  'table-desert-crown':     { name: 'Desert Crown', price: 2600 },
  'table-desert-drift':     { name: 'Desert Drift', price: 460 },
  'table-desert-drift-2':   { name: 'Desert Drift 2.0', price: 520 },
  'table-desert-drift-ii':  { name: 'Desert Drift II', price: 460 },
  'table-gold-rush':        { name: 'Gold Rush', price: 520 },
  'table-golden-hour':      { name: 'Golden Hour', price: 550 },
  'table-jade-horizon':     { name: 'Jade Horizon', price: 2750 },
  'table-jade-jewel':       { name: 'Jade Jewel', price: 520 },
  'table-jade-rain':        { name: 'Jade Rain', price: 520 },
  'table-lunar-river':      { name: 'Lunar River', price: 1499 },
  'table-midnight-moon':    { name: 'Midnight Moon', price: 2800 },
  'table-midnight-river':   { name: 'Midnight River', price: 490 },
  'table-midnight-wave':    { name: 'Midnight Wave', price: 540 },
  'table-mountain-breeze':  { name: 'Mountain Breeze', price: 550 },
  'table-obsidian-storm':   { name: 'Obsidian Storm', price: 2650 },
  'table-patagonia-platinum':{ name: 'Patagonia Platinum', price: 550 },
  'table-pietra-noir':      { name: 'Pietra Noir', price: 480 },
  'table-sage-plateau':     { name: 'Sage Plateau', price: 1950 },
  'table-serpentine-storm': { name: 'Serpentine Storm', price: 490 },
  'table-twin-jade':        { name: 'Twin Jade (Set of 2)', price: 1700 },
  'table-twin-jade-single': { name: 'Twin Jade (Single)', price: 950 },
  'table-white-haven':      { name: 'White Haven', price: 480 },
  'table-white-haven-lounge':{ name: 'White Haven Carrara Lounge Table', price: 1950 },
  // Bundles
  'rosso-bundle': { name: 'Rosso Africano Bundle — Table + Plinth', price: 7750 },
  // Christmas Release 2026 — one of each (lib/release.js). Keep names and prices in sync with the
  // RELEASE block in christmas.html.
  'release-red':   { name: 'Christmas Release — Burgundy Red Grazing Board', price: 399 },
  'release-green': { name: 'Christmas Release — Deep Green Grazing Board',   price: 399 },
  'release-white': { name: 'Christmas Release — White & Grey Grazing Board', price: 399 },
  'release-set':   { name: 'Christmas Release — Set of All Three',           price: 999 },
  'xmas-keepsake-burgundy': { name: 'Engraved Stone Christmas Keepsake — Burgundy Ribbon', price: 79 },
  'xmas-keepsake-ivory':    { name: 'Engraved Stone Christmas Keepsake — Ivory Ribbon',    price: 79 },
  // Gift vouchers — emailed as a code after payment (lib/vouchers.js)
  ...Object.fromEntries(Object.entries(VOUCHER_VALUES).map(([id, v]) => [id, { name: `Prime Piece Gift Voucher — $${v}`, price: v }])),
};

// Board pair offer: any two serving boards for $179 ($19 off each pair). Applies automatically
// per complete pair; an odd board out pays full price. Paired boards are already discounted, so
// promo codes don't stack on them. Keep in sync with BOARD_PAIR_* in cart.js and checkout.html.
const BOARD_PAIR_SAVING = 19;
const isBoard = id => id.startsWith('board-');

const PROMO_CODES = { SAMPLEWORKSHOP: 0.10, PRIME10: 0.10, SIMONE10: 0.10, THANKYOU15: 0.15 };

// Catalogue entries kept on record (names and prices stay valid for past orders and reporting)
// but NOT sold through online checkout — none has a live Add to Cart anywhere on the site, so a
// request for one can only come from an old cart or a hand-crafted API call. Remove an ID from
// this list to make it purchasable online again.
export const NOT_SOLD_ONLINE = new Set([
  // Made-to-order / arriving-soon basins: sold by enquiry (quote + deposit), not checkout.
  'basin-nero', 'basin-green', 'basin-white-onyx', 'basin-statuario', 'basin-pietra',
  'basin-pink-purple', 'basin-tiger', 'basin-pink-shell', 'basin-yellow',
  // White Carrara: the one stocked piece sold (16 Dec 2026). Further ones are made to order by enquiry.
  'basin-carrara',
  // Coffee tables taken off the live grid in the "final 5" redesign (#57, 2026-09-29) — confirmed
  // sold, one-of-one pieces that won't be remade. Kept in CATALOG for past-order records only.
  'table-amazon-vein-2', 'table-arctic-vein', 'table-blue-slate', 'table-desert-drift',
  'table-desert-drift-2', 'table-desert-drift-ii', 'table-gold-rush', 'table-golden-hour',
  'table-midnight-river', 'table-midnight-wave', 'table-mountain-breeze',
  'table-patagonia-platinum', 'table-pietra-noir', 'table-white-haven',
  // Pieces that have sold and show as Sold on their page (lib/stock.js).
  ...SOLD_PIECES,
]);

// PRIME10 is the sign-up offer: 10% off a ready-made piece for anyone who signs up, no
// first-order restriction. What the server still enforces:
//  - visible, ready-made, full-price pieces only: items in CATALOG that are sold online (not in
//    NOT_SOLD_ONLINE) and not already discounted as a bundle or set (WELCOME_EXCLUDED_IDS).
//    Custom commissions are quoted and invoiced directly and never reach this endpoint;
//  - per-product exclusions: any catalogue ID listed here is never discounted by PRIME10.
// Trade orders can't be told apart at checkout (there are no trade accounts), so that part of
// the terms is enforced by trade pricing being invoiced, not by this code.
const WELCOME_CODE = 'PRIME10';
const WELCOME_EXCLUDED_IDS = new Set([
  'rosso-bundle',   // Rosso Africano table + plinth — already priced below the two pieces
  'table-twin-jade', // Twin Jade set of 2 — already includes the set saving
]);
const isWelcomeEligible = id => !!CATALOG[id] && !NOT_SOLD_ONLINE.has(id) && !WELCOME_EXCLUDED_IDS.has(id);

// NZ-wide delivery: flat rate, free over the threshold. Showroom pickup is
// always free and isn't affected by this.
export const DELIVERY_FLAT_FEE = 49;
export const FREE_DELIVERY_THRESHOLD = 480;
// Rural NZ addresses (RD delivery) cost more to send than the flat fee covers — detected from
// the address text itself (e.g. "RD 9", "RD1"), no extra field needed. Adjust the dollar amount
// here if real courier costs change; keep in sync with the same regex in checkout.html.
export const RURAL_SURCHARGE = 25;
export const isRuralAddress = addr => /\bRD\s*\d+\b/i.test(addr || '');

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  // GET /products.xml (rewritten to /api/checkout?feed=products) — the Google Merchant Center /
  // Pinterest product feed, built from the live product pages. (Lives here rather than its own
  // file: Hobby function limit.) See lib/product-feed.js for what goes in it.
  if (req.method === 'GET' && req.query && req.query.feed === 'products') {
    try {
      // Pieces sold online since the pages were last edited are left out too.
      const justSold = await soldListings(Object.keys(CATALOG)).catch(err => { console.error('Feed sold check error:', err); return []; });
      const { xml } = await buildProductFeed({
        root: process.cwd(),
        catalog: CATALOG,
        notSoldOnline: new Set([...NOT_SOLD_ONLINE, ...justSold]),
        delivery: { fee: DELIVERY_FLAT_FEE, threshold: FREE_DELIVERY_THRESHOLD },
        releaseLive: RELEASE_LIVE,
        soldItems,
      });
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
      return res.status(200).send(xml);
    } catch (err) {
      console.error('Product feed error:', err);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(500).send('Product feed unavailable');
    }
  }

  // GET /api/checkout?admin_mark_sold=1&key=...&items=... — manually mark one-of-one
  // pieces or Christmas Release boards sold (e.g. sold in person, not through checkout). Protected by ADMIN_ACTION_KEY.
  // (Lives here rather than its own file: Hobby function limit.)
  if (req.method === 'GET' && req.query && req.query.admin_mark_sold) {
    res.setHeader('Cache-Control', 'no-store');
    const { key, items } = req.query;
    if (!process.env.ADMIN_ACTION_KEY || key !== process.env.ADMIN_ACTION_KEY) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const itemIds = String(items || '').split(',').map(s => s.trim()).filter(Boolean);
    const invalid = itemIds.filter(id => !CATALOG[id] || !(isRelease(id) || isPiece(id)));
    if (!itemIds.length || invalid.length) {
      return res.status(400).json({ error: 'Pass items=table-jade-jewel,release-red (catalogue ids, not vouchers)', invalid });
    }
    try {
      const { boards } = await markSold(itemIds, 'manual-admin');
      const { units } = await markPiecesSold(itemIds, 'manual-admin');
      await cancelOpenPayments(itemIds);
      return res.status(200).json({ ok: true, markedSold: [...boards, ...units] });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // GET /api/checkout?admin_unmark_sold=1&key=...&items=... — put a piece or board
  // back on sale (a reservation fell through, a sale was cancelled). Protected by ADMIN_ACTION_KEY.
  if (req.method === 'GET' && req.query && req.query.admin_unmark_sold) {
    res.setHeader('Cache-Control', 'no-store');
    const { key, items } = req.query;
    if (!process.env.ADMIN_ACTION_KEY || key !== process.env.ADMIN_ACTION_KEY) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const itemIds = String(items || '').split(',').map(s => s.trim()).filter(Boolean);
    const invalid = itemIds.filter(id => !CATALOG[id] || !(isRelease(id) || isPiece(id)));
    if (!itemIds.length || invalid.length) {
      return res.status(400).json({ error: 'Pass items=table-jade-jewel,release-red (catalogue ids, not vouchers)', invalid });
    }
    try {
      const boards = await unmarkSold(itemIds);
      const units = await unmarkPiecesSold(itemIds);
      return res.status(200).json({ ok: true, markedAvailable: [...boards, ...units] });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // GET /api/checkout?release — whether the Christmas Release is live and which boards have
  // sold, for the gifts page. (Lives here rather than its own file: Hobby function limit.)
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    if (!RELEASE_LIVE) return res.status(200).json({ live: false, sold: {} });
    try {
      return res.status(200).json({ live: true, sold: await soldItems() });
    } catch (err) {
      console.error('Release sold check error:', err);
      return res.status(200).json({ live: true, sold: {}, error: 'unavailable' });
    }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Pressing Pay: hold the pieces for this payment before any money moves (lib/hold.js).
  if (req.body?.hold) return holdForPayment(req.body.hold, res);

  const { items, customer, promoCode } = req.body;

  if (!items?.length || !customer?.email || !customer?.name) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  if ((customer.delivery === 'delivery' || customer.delivery === 'international') && !(customer.address || '').trim()) {
    return res.status(400).json({ error: 'A delivery address is required for delivery orders' });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return res.status(500).json({ error: 'Stripe not configured' });

  // Resolve every item against the server catalogue — reject unknown IDs,
  // never use the price from the request body.
  const resolved = [];
  for (const item of items) {
    const product = CATALOG[item.id];
    if (!product) {
      console.error('Unknown product id:', item.id);
      return res.status(400).json({ error: `Unknown product: ${item.id}` });
    }
    if (SOLD_PIECES.has(item.id)) {
      return res.status(409).json({ error: `Sorry, the ${product.name} we had ready has sold. Remove it from your cart to continue. ${afterSale(item.id)}` });
    }
    if (NOT_SOLD_ONLINE.has(item.id)) {
      console.error('Product not sold online:', item.id);
      return res.status(400).json({ error: `${product.name} isn't available to buy online — please get in touch and we'll help.` });
    }
    resolved.push(product);
  }

  // Is everything in the cart still here? (lib/stock.js: one-offs, several on hand, repeatable.)
  const pieceIds = items.map(item => item.id).filter(isPiece);
  if (pieceIds.length) {
    let cart;
    try { cart = await checkCart(pieceIds); } catch (err) {
      console.error('Sold check error:', err);
      return res.status(503).json({ error: 'We couldn\'t confirm your pieces are still available. Please try again in a moment.' });
    }
    if (cart.gone.length) {
      const [first] = cart.gone;
      return res.status(409).json({ error: cart.gone.length > 1
        ? `Sorry, ${cart.gone.map(id => CATALOG[id].name).join(' and ')} have just sold. Remove them from your cart to continue. ${afterSale(first)}`
        : `Sorry, the ${CATALOG[first].name} we had ready has just sold. Remove it from your cart to continue. ${afterSale(first)}` });
    }
    if (cart.short.length) {
      return res.status(400).json({ error: `Your cart has more of ${cart.short.map(id => CATALOG[id].name).join(' and ')} than we have ready. Remove one to continue.` });
    }
  }

  // Christmas Release: one of each, so check nothing has sold (or overlaps in the cart).
  const releaseIds = items.map(item => item.id).filter(isRelease);
  if (releaseIds.length) {
    if (!RELEASE_LIVE) return res.status(400).json({ error: 'The Christmas Release isn\'t on sale yet.' });
    const boards = releaseIds.flatMap(id => RELEASE_ITEMS[id]);
    if (new Set(boards).size !== boards.length) {
      return res.status(400).json({ error: 'The set already includes all three boards — remove the single board from your cart.' });
    }
    let sold;
    try { sold = await soldItems(); } catch (err) {
      console.error('Release sold check error:', err);
      return res.status(503).json({ error: 'We couldn\'t confirm the Christmas Release boards are still available — please try again in a moment.' });
    }
    const gone = releaseIds.filter(id => sold[id]);
    if (gone.length) {
      return res.status(409).json({ error: `Sorry — ${gone.map(id => CATALOG[id].name.replace('Christmas Release — ', '')).join(' and ')} has just sold. Remove it from your cart to continue.` });
    }
  }

  const subtotal = resolved.reduce((sum, p) => sum + p.price, 0);

  // Board pairs: the first 2 × floor(boards / 2) boards in the cart are paired.
  const boardIdx = items.map((item, i) => isBoard(item.id) ? i : -1).filter(i => i >= 0);
  const pairCount = Math.floor(boardIdx.length / 2);
  const pairedIdx = new Set(boardIdx.slice(0, pairCount * 2));
  const pairSaving = pairCount * BOARD_PAIR_SAVING;
  const goodsTotal = subtotal - pairSaving;

  // Vouchers are emailed, so they don't need delivery or count toward free delivery, and
  // neither promo codes nor another voucher can be used to pay for them.
  const voucherItemsTotal = items.reduce((sum, item, i) => sum + (isVoucher(item.id) ? resolved[i].price : 0), 0);
  const physicalTotal = goodsTotal - voucherItemsTotal;

  // Printed gift card add-on: one card per voucher, posted ($25 each) or free to collect from the
  // showroom. Like the
  // vouchers themselves, it doesn't count toward free delivery and can't be paid with a voucher.
  // The page checks the recipient and address before paying; the webhook emails James to print it.
  const voucherCount = items.filter(item => isVoucher(item.id)).length;
  let giftCard = null;
  if (req.body.giftCard && voucherCount > 0) {
    if (!GIFT_CARD_LIVE) return res.status(400).json({ error: 'Printed gift cards aren\'t available right now. Untick the card and your voucher will still be emailed.' });
    const gc = req.body.giftCard;
    const mode = gc.mode === 'pickup' ? 'pickup' : 'post';
    giftCard = {
      mode,
      to: String(gc.to || '').trim().slice(0, 80),
      address: mode === 'post' ? String(gc.address || '').trim().slice(0, 300) : '',
      message: String(gc.message || '').trim().slice(0, 200),
      count: voucherCount,
      fee: mode === 'post' ? GIFT_CARD_PRICE * voucherCount : 0,
    };
  }
  const giftCardFee = giftCard ? giftCard.fee : 0;

  // Delivery fee computed server-side, same as pricing — never trust the client.
  // International isn't charged automatically: real freight cost varies too much by country and
  // weight to guess safely, so it's $0 here and James quotes + invoices the actual cost by hand
  // before sending (same as the Rural surcharge, better to get this right than guess wrong).
  const deliveryMode = physicalTotal > 0 ? (customer.delivery || 'pickup') : 'email';
  const rural = deliveryMode === 'delivery' && isRuralAddress(customer.address);
  const deliveryFee = deliveryMode === 'delivery'
    ? (physicalTotal < FREE_DELIVERY_THRESHOLD ? DELIVERY_FLAT_FEE : 0) + (rural ? RURAL_SURCHARGE : 0)
    : 0;

  // Promo applied server-side — client value is display-only. The discount is rounded to whole
  // dollars, matching what the checkout page shows.
  const code = (promoCode || '').toUpperCase().trim();
  let discountRate = PROMO_CODES[code] || 0;
  const isWelcome = code === WELCOME_CODE;
  const eligibleSubtotal = items.reduce((sum, item, i) =>
    sum + (!pairedIdx.has(i) && !isVoucher(item.id) && !isRelease(item.id) && (!isWelcome || isWelcomeEligible(item.id)) ? resolved[i].price : 0), 0);
  let promoMessage = '';
  if (discountRate > 0 && eligibleSubtotal === 0) {
    discountRate = 0;
    promoMessage = pairCount > 0
      ? 'Your boards already have the pair saving — codes don\'t stack with it.'
      : `${WELCOME_CODE} applies to ready-made pieces only.`;
  }
  const discount = discountRate > 0 ? Math.round(eligibleSubtotal * discountRate) : 0;
  const totalBeforeVoucher = goodsTotal - discount + deliveryFee + giftCardFee;

  // Gift voucher: checked against Stripe here, marked spent by the webhook once payment succeeds.
  let voucher = null;
  let voucherApplied = 0;
  let voucherMessage = '';
  if (req.body.voucherCode) {
    try {
      const found = await findVoucher(req.body.voucherCode);
      voucher = found.voucher;
      voucherMessage = found.reason;
    } catch (err) {
      console.error('Voucher lookup error:', err);
      voucherMessage = 'We couldn\'t check that voucher just now — please try again.';
    }
    if (voucher) {
      voucherApplied = Math.min(voucher.balance, totalBeforeVoucher - voucherItemsTotal - giftCardFee);
      // Stripe can't take a payment under $1, so a voucher that would leave a few cents
      // owing leaves exactly $1 instead.
      const left = totalBeforeVoucher - voucherApplied;
      if (left > 0 && left < 1) voucherApplied = totalBeforeVoucher - 1;
      if (voucherApplied <= 0) { voucherApplied = 0; voucherMessage = 'Gift vouchers can\'t be used to buy another voucher.'; voucher = null; }
    }
  }
  const voucherInfo = voucher
    ? { code: voucher.code, applied: voucherApplied, balance: voucher.balance, remaining: voucher.balance - voucherApplied }
    : { code: '', applied: 0, message: voucherMessage };
  const totalCents = (totalBeforeVoucher - voucherApplied) * 100;

  const giftCardName = giftCard ? `Printed gift card${giftCard.count > 1 ? ` ×${giftCard.count}` : ''}${giftCard.mode === 'pickup' ? ' (collect)' : ''}` : '';
  const itemsLabel = resolved.map(p => `${p.name} ($${p.price})`).concat(giftCard ? [`${giftCardName} ($${giftCard.fee})`] : []).join(' | ');
  const description = resolved.map(p => p.name).concat(giftCard ? [giftCardName] : []).join(', ');
  const vouchersPurchased = items.filter(item => isVoucher(item.id)).map(item => VOUCHER_VALUES[item.id]).join(',');

  // Fully paid by a voucher: there's nothing to charge, so there's no PaymentIntent. The page
  // shows "Place order" and calls back with placeVoucherOrder, which records the order here.
  if (totalCents === 0 && voucher) {
    if (!req.body.placeVoucherOrder) {
      return res.status(200).json({ clientSecret: null, amount: 0, pairSaving, voucherCoversAll: true, voucher: voucherInfo,
        promo: { code, applied: discount > 0, discount, message: promoMessage } });
    }
    return placeVoucherOrder({ res, voucher, voucherApplied, customer, deliveryMode, itemsLabel, code, discount, releaseIds, pieceIds });
  }

  const body = new URLSearchParams({
    amount: totalCents.toString(),
    currency: 'nzd',
    description,
    receipt_email: customer.email,
    'automatic_payment_methods[enabled]': 'true',
    'metadata[customer_name]': customer.name,
    'metadata[customer_email]': customer.email,
    'metadata[customer_phone]': customer.phone || '',
    'metadata[delivery]': deliveryMode,
    'metadata[delivery_fee]': deliveryFee.toString(),
    'metadata[rural_surcharge]': rural ? 'true' : 'false',
    'metadata[notes]': customer.notes || '',
    'metadata[items]': itemsLabel,
    'metadata[promo]': discount > 0 ? code : '',
    'metadata[discount]': discount.toString(),
    'metadata[board_pair_saving]': pairSaving.toString(),
    'metadata[address]': (customer.address || '').slice(0, 450),
    'metadata[vouchers_purchased]': vouchersPurchased,
    'metadata[voucher_code]': voucher ? voucher.code : '',
    'metadata[voucher_promo]': voucher ? voucher.id : '',
    'metadata[voucher_applied]': voucherApplied.toString(),
    'metadata[voucher_balance]': voucher ? voucher.balance.toString() : '0',
    'metadata[voucher_no_expiry]': voucher && !voucher.expiresAt ? '1' : '',
    'metadata[release_items]': releaseIds.join(','),
    'metadata[piece_ids]': pieceIds.join(','),
    'metadata[gift_card]': giftCard ? giftCard.mode : '',
    'metadata[gift_card_fee]': giftCardFee.toString(),
    'metadata[gift_card_to]': giftCard ? giftCard.to : '',
    'metadata[gift_card_address]': giftCard ? giftCard.address : '',
    'metadata[gift_card_message]': giftCard ? giftCard.message : '',
  });

  try {
    // A change made after the card form loaded (delivery address, delivery option, promo code,
    // printed card) updates the PaymentIntent the form is already attached to, so the card
    // details the customer typed stay put. Only an unpaid intent this checkout created can be
    // updated; anything else gets a fresh one, as before.
    const existing = await updatablePaymentIntent(req.body.paymentIntentId, secretKey);
    let data;
    if (existing) {
      const update = new URLSearchParams(body);
      update.delete('currency');
      update.delete('automatic_payment_methods[enabled]');
      const updRes = await fetch(`https://api.stripe.com/v1/payment_intents/${existing}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: update.toString(),
      });
      data = await updRes.json();
      if (!data.error) {
        return res.status(200).json({
          clientSecret: data.client_secret,
          updated: true,
          amount: totalCents / 100,
          pairSaving,
          giftCardFee,
          voucher: voucherInfo,
          promo: { code, applied: discount > 0, discount, message: promoMessage },
        });
      }
      console.error('Stripe update error, creating a new PaymentIntent instead:', data.error);
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    data = await stripeRes.json();

    if (data.error) {
      console.error('Stripe error:', data.error);
      return res.status(400).json({ error: data.error.message });
    }

    return res.status(200).json({
      clientSecret: data.client_secret,
      amount: totalCents / 100,
      pairSaving,
      giftCardFee,
      voucher: voucherInfo,
      promo: { code, applied: discount > 0, discount, message: promoMessage },
    });

  } catch (err) {
    console.error('Checkout error:', err);
    return res.status(500).json({ error: 'Payment setup failed' });
  }
}

// What to tell a customer whose pieces can't be held.
function holdMessage({ sold, busy }) {
  const name = u => (CATALOG[u] ? CATALOG[u].name : 'piece').replace('Christmas Release — ', '');
  const names = [...new Set((sold || busy).map(name))].join(' and ');
  return sold
    ? `Sorry, the ${names} we had ready has just sold. You haven't been charged. Remove it from your cart to continue.`
    : `Someone else is paying for the ${names} right now, so you haven't been charged. Try again in a few minutes: if they don't go ahead, it's yours.`;
}

// `clientSecret` is only known to the page that set the payment up.
async function holdForPayment(clientSecret, res) {
  const id = String(clientSecret).split('_secret_')[0];
  if (!/^pi_[A-Za-z0-9]{10,64}$/.test(id)) return res.status(400).json({ error: 'Payment not found' });
  try {
    const { data: pi } = await stripe(`payment_intents/${id}`);
    if (pi.error || pi.client_secret !== clientSecret) return res.status(400).json({ error: 'Payment not found' });
    if (pi.status === 'canceled') return res.status(409).json({ error: 'This payment timed out and you haven\'t been charged. We\'re setting it up again.', restart: true });
    const held = await holdPieces(id, pi.metadata || {});
    if (held.ok) return res.status(200).json({ held: true });
    return res.status(409).json({ error: holdMessage(held), restart: !!held.sold });
  } catch (err) {
    console.error('Hold error:', err);
    return res.status(503).json({ error: 'We couldn\'t confirm your pieces are still available, so you haven\'t been charged. Please try again in a moment.' });
  }
}

// The id of a PaymentIntent that is safe to update in place: it exists, nothing has been paid,
// and it was made by this checkout (it carries our customer_email metadata). Otherwise null.
async function updatablePaymentIntent(id, secretKey) {
  if (typeof id !== 'string' || !/^pi_[A-Za-z0-9]{10,64}$/.test(id)) return null;
  try {
    const r = await fetch(`https://api.stripe.com/v1/payment_intents/${id}`, {
      headers: { 'Authorization': `Bearer ${secretKey}` },
    });
    const pi = await r.json();
    if (pi.error || !pi.metadata || !pi.metadata.customer_email) return null;
    return ['requires_payment_method', 'requires_confirmation'].includes(pi.status) ? pi.id : null;
  } catch (err) {
    console.error('PaymentIntent lookup error:', err);
    return null;
  }
}

// An order paid in full by a gift voucher. Spends the voucher, sends any change as a new
// voucher, and emails James and the customer — the same jobs the webhook does for a paid order.
async function placeVoucherOrder({ res, voucher, voucherApplied, customer, deliveryMode, itemsLabel, code, discount, releaseIds, pieceIds }) {
  const ref = `voucher-${voucher.code}`;
  const order = { piece_ids: pieceIds.join(','), release_items: releaseIds.join(',') };
  const letGo = () => releaseHold(ref, [...heldUnits(order).keys()]);
  try {
    const held = await holdPieces(ref, order);
    if (!held.ok) return res.status(409).json({ error: holdMessage(held).replace('you haven\'t been charged', 'your voucher hasn\'t been used').replace('You haven\'t been charged', 'Your voucher hasn\'t been used') });
  } catch (err) {
    console.error('Hold error:', err);
    return res.status(503).json({ error: 'We couldn\'t confirm your pieces are still available, so your voucher hasn\'t been used. Please try again in a moment.' });
  }
  let spent;
  try {
    spent = await spendVoucher(voucher.id, ref);
  } catch (err) {
    await letGo();
    console.error('Voucher spend error:', err);
    return res.status(500).json({ error: 'We couldn\'t confirm your voucher just now — please try again.' });
  }
  let unrecorded = false;
  if (!spent) { await letGo(); return res.status(400).json({ error: 'This voucher has already been used.' }); }
  if (releaseIds.length) {
    try { await markSold(releaseIds, ref); } catch (err) { unrecorded = true; console.error('Release mark sold error:', err); }
  }
  let stockNote = '';
  if (pieceIds.length) {
    try {
      stockNote = stockLines(await markPiecesSold(pieceIds, ref)).join('<br>');
      await cancelOpenPayments(pieceIds);
    } catch (err) {
      console.error('Mark sold error:', err);
      if (!stockNote) unrecorded = true;
      stockNote = stockNote || '⚠️ These pieces could NOT be marked sold, so they can still be bought online. Mark them sold by hand.';
    }
  }

  if (!unrecorded) await letGo();

  const firstName = (customer.name || '').split(' ')[0];
  const remaining = voucher.balance - voucherApplied;
  let change = null;
  if (remaining > 0) {
    try {
      change = await issueVoucher(remaining, `${ref}-change`, { source: 'change', order: ref, noExpiry: !voucher.expiresAt });
      await sendEmail({ to: customer.email, subject: `Your $${remaining} Prime Piece voucher balance`,
        html: voucherEmailHtml(firstName, [change], `here's the $${remaining} left on your voucher.`) });
    } catch (err) {
      console.error('Voucher change error:', err);
    }
  }

  const row = (k, v) => `<tr><td style="color:#7BA5A8;font-weight:600;padding-right:16px;white-space:nowrap;vertical-align:top;">${k}</td><td>${v}</td></tr>`;
  await sendEmail({
    to: 'james@primepiece.co.nz',
    subject: `🎁 Order paid by voucher — ${customer.name || customer.email}`,
    html: `<div style="font-family:sans-serif;max-width:520px;color:#2c2a26;"><h2 style="font-weight:400;">Order paid in full by gift voucher</h2>
      <table style="font-size:14px;line-height:2;color:#444;">
        ${row('Customer', customer.name || '—')}${row('Email', `<a href="mailto:${customer.email}">${customer.email}</a>`)}
        ${row('Phone', customer.phone || '—')}${row('Items', itemsLabel)}${row('Delivery', deliveryMode)}
        ${customer.address ? row('Address', customer.address) : ''}
        ${row('Voucher', `${voucher.code} — $${voucherApplied} used of $${voucher.balance}`)}
        ${stockNote ? row('Stock', stockNote) : ''}
        ${change ? row('Change issued', `${change.code} ($${remaining})`) : ''}
        ${discount > 0 ? row('Promo', code) : ''}${customer.notes ? row('Notes', customer.notes) : ''}
      </table><p style="font-size:12px;color:#999;">No card payment was taken. Reply to the customer to arrange delivery or pickup.</p></div>`,
  });
  await sendEmail({
    to: customer.email,
    subject: 'Your Prime Piece order',
    html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;color:#2C2A26;background:#F5F1EA;padding:36px 28px;">
      <h1 style="font-size:26px;font-weight:400;margin:0 0 12px;">Thank you, ${firstName || 'there'}.</h1>
      <p style="font-size:15px;color:#554F45;line-height:1.7;">Your order is confirmed and paid with gift voucher ${voucher.code}. James will be in touch within 24 hours to arrange ${deliveryMode === 'delivery' ? 'delivery' : 'pickup from the Wairau Valley showroom'}.</p>
      <p style="font-size:14px;color:#554F45;line-height:1.7;">${itemsLabel}</p></div>`,
  });

  return res.status(200).json({ paidByVoucher: true, amount: 0, ref });
}
