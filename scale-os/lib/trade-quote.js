// Trade quote builder, behind the Pulse login (served by api/scale-os/[page].js).
// A full standalone page rather than a renderShell page, so it keeps the Prime Piece look and
// prints cleanly. Everything it saves stays in the browser (localStorage); nothing is sent anywhere.
// Kept as a String.raw template: the HTML must not contain backticks or ${.
export const TRADE_QUOTE_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>Trade Quote · Prime Piece</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300&family=Inter+Tight:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>
  :root {
    --cream: #F5F1EA;
    --cream-soft: #EBE5DA;
    --cream-deep: #E0D9CA;
    --sage: #7BA5A8;
    --sage-deep: #5D8588;
    --ink: #2C2A26;
    --ink-soft: #554F45;
    --stone: #8A8275;
    --line: rgba(44,42,38,0.12);
    --display: 'Cormorant Garamond', serif;
    --body: 'Inter Tight', -apple-system, sans-serif;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: var(--cream-deep); color: var(--ink); font-family: var(--body); font-weight: 300; line-height: 1.5; letter-spacing: 0.01em; padding-bottom: 80px; }

  /* ---------- TOOLBAR (screen only) ---------- */
  .toolbar { position: sticky; top: 0; z-index: 10; background: var(--ink); color: var(--cream); padding: 12px 16px; display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; justify-content: center; }
  .toolbar .brand { font-size: 11px; font-weight: 600; letter-spacing: 0.28em; text-transform: uppercase; margin-right: 6px; }
  .toolbar label { font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #A8C3C5; display: inline-flex; align-items: center; gap: 6px; }
  .toolbar input[type=number] { width: 58px; }
  .toolbar input, .toolbar select { font-family: var(--body); font-size: 13px; background: #3a3732; color: var(--cream); border: 1px solid #554F45; padding: 6px 8px; border-radius: 2px; }
  .toolbar select { max-width: 260px; }
  .btn { text-decoration: none; display: inline-block; font-family: var(--body); font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; font-weight: 500; padding: 9px 14px; border: 1px solid #554F45; background: transparent; color: var(--cream); cursor: pointer; border-radius: 2px; }
  .btn:hover { border-color: var(--sage); }
  .btn.primary { background: var(--sage-deep); border-color: var(--sage-deep); }
  .btn.primary:hover { background: var(--sage); }
  .hint { max-width: 820px; margin: 18px auto 0; padding: 0 16px; font-size: 12px; color: var(--ink-soft); }

  /* ---------- DOCUMENT ---------- */
  .doc { background: var(--cream); max-width: 820px; margin: 18px auto 0; padding: 56px 60px; box-shadow: 0 10px 40px rgba(44,42,38,0.12); }
  input, textarea { font-family: var(--body); font-size: inherit; font-weight: inherit; color: inherit; background: transparent; border: none; border-bottom: 1px dashed rgba(93,133,136,0.45); outline: none; width: 100%; padding: 2px 0; letter-spacing: inherit; }
  input:focus, textarea:focus { border-bottom-color: var(--sage-deep); background: rgba(123,165,168,0.08); }
  input::placeholder, textarea::placeholder { color: #B5AE9F; }
  textarea { resize: none; overflow: hidden; line-height: 1.65; border: 1px dashed rgba(93,133,136,0.45); padding: 8px 10px; }
  input[type=number] { -moz-appearance: textfield; text-align: right; }
  input[type=number]::-webkit-outer-spin-button, input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }

  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 28px; border-bottom: 1px solid var(--line); }
  .head img { width: 190px; height: auto; display: block; }
  .head .tag { font-size: 9px; letter-spacing: 0.3em; text-transform: uppercase; color: var(--stone); margin-top: 10px; }
  .head-right { text-align: right; min-width: 230px; }
  .doc-title { font-family: var(--display); font-weight: 300; font-size: 44px; line-height: 1; }
  .doc-title em { color: var(--sage-deep); font-style: italic; }
  .meta { margin-top: 14px; display: grid; grid-template-columns: auto 130px; gap: 4px 12px; font-size: 12px; justify-content: end; align-items: baseline; }
  .meta span { font-size: 9px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--stone); }
  .meta input { text-align: right; }

  .label { font-size: 9px; letter-spacing: 0.3em; text-transform: uppercase; color: var(--stone); font-weight: 500; margin-bottom: 12px; }
  .section { padding: 28px 0; border-bottom: 1px solid var(--line); }
  .parties { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 32px; }
  .parties .f { font-size: 13px; margin-bottom: 4px; }
  .parties .static { font-size: 13px; color: var(--ink-soft); line-height: 1.7; }
  .parties .static strong { color: var(--ink); font-weight: 500; }

  /* line items */
  .items { width: 100%; border-collapse: collapse; font-size: 13px; }
  .items th { font-size: 9px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--stone); font-weight: 500; text-align: left; padding: 0 8px 10px; border-bottom: 1px solid var(--line); }
  .items th.num, .items td.num { text-align: right; }
  .items td { padding: 12px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  .items td:first-child, .items th:first-child { padding-left: 0; }
  .items td.last, .items th.last { padding-right: 0; }
  .items .name { font-weight: 500; }
  .items .spec { font-size: 11.5px; color: var(--stone); margin-top: 4px; }
  .items .qty { width: 48px; }
  .items .money { width: 92px; }
  .items .rrp-col { color: var(--stone); }
  .items input.auto { color: var(--sage-deep); }
  .items .total { white-space: nowrap; padding-top: 14px; }
  .rm { border: none; background: none; color: var(--stone); cursor: pointer; font-size: 16px; line-height: 1; padding: 2px 4px; margin-left: 4px; }
  .rm:hover { color: #a33; }
  .add-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  .add-row button { font-family: var(--body); font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; padding: 7px 12px; border: 1px dashed var(--sage-deep); background: transparent; color: var(--sage-deep); cursor: pointer; border-radius: 2px; }
  .add-row button:hover { background: rgba(123,165,168,0.12); }

  .totals-wrap { display: flex; justify-content: space-between; gap: 32px; margin-top: 24px; align-items: flex-start; }
  .saving { font-family: var(--display); font-size: 20px; font-style: italic; color: var(--sage-deep); max-width: 300px; line-height: 1.3; }
  .saving small { display: block; font-family: var(--body); font-style: normal; font-size: 11px; color: var(--stone); margin-top: 6px; }
  .totals { min-width: 300px; font-size: 13px; }
  .totals .row { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; align-items: baseline; }
  .totals .row.credit input { width: 90px; text-align: right; }
  .totals .row.grand { border-top: 1px solid var(--ink); margin-top: 6px; padding-top: 10px; font-weight: 500; font-size: 15px; }
  .totals .row.deposit { background: var(--ink); color: var(--cream); padding: 10px 12px; margin-top: 12px; font-weight: 500; }
  .totals .row.balance { padding: 8px 12px; background: var(--cream-soft); }
  .totals .muted { color: var(--stone); }

  .timeline { display: grid; grid-template-columns: 1fr; }
  .tl-row { display: grid; grid-template-columns: 1fr 200px; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 13px; align-items: baseline; }
  .tl-row input:last-child { text-align: right; }

  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
  .text-block { font-size: 12.5px; color: var(--ink-soft); }
  .accept { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 32px; margin-top: 8px; }
  .sig { border-bottom: 1px solid var(--ink); height: 40px; }
  .sig-l { font-size: 9px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--stone); margin-top: 6px; }
  .print-copy { display: none; }
  .foot { padding-top: 24px; text-align: center; font-size: 10px; letter-spacing: 0.22em; text-transform: uppercase; color: var(--stone); }
  .foot em { font-family: var(--display); text-transform: none; letter-spacing: 0.02em; font-size: 15px; color: var(--sage-deep); display: block; margin-bottom: 6px; }

  /* ---------- PHONE ---------- */
  @media (max-width: 700px) {
    .doc { padding: 28px 16px; margin-top: 0; box-shadow: none; }
    .head { flex-direction: column; }
    .head-right { text-align: left; min-width: 0; width: 100%; }
    .meta { justify-content: start; grid-template-columns: auto 1fr; }
    .meta input { text-align: left; }
    .parties, .two, .timeline, .accept { grid-template-columns: 1fr; gap: 20px; }
    .items thead { display: none; }
    .items, .items tbody, .items tr, .items td { display: block; width: 100%; }
    .items tr { border-bottom: 1px solid var(--line); padding: 10px 0; position: relative; }
    .items td { border: none; padding: 3px 0 !important; text-align: left !important; }
    .items td[data-l]::before { content: attr(data-l); font-size: 9px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--stone); display: inline-block; width: 110px; }
    .items td[data-l] input { width: 120px; display: inline-block; text-align: left; }
    .items .total { font-weight: 500; }
    .rm { position: absolute; top: 10px; right: 0; }
    .totals-wrap { flex-direction: column; }
    .totals { min-width: 0; width: 100%; }
    .tl-row { grid-template-columns: 1fr 110px; }
    .toolbar { position: static; }
  }

  /* ---------- PRINT ---------- */
  @page { size: A4; margin: 12mm 12mm 14mm; }
  @media print {
    body { background: #fff; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .toolbar, .hint, .add-row, .rm, .screen-only { display: none !important; }
    .doc { box-shadow: none; margin: 0; max-width: none; padding: 0; background: #fff; }
    .section { padding: 14px 0; }
    .label { margin-bottom: 8px; }
    .sig { height: 28px; }
    .foot { padding-top: 14px; }
    .notes-two { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
    .head { padding-bottom: 20px; }
    .tl-row { padding: 5px 0; }
    .items td { padding-top: 8px; padding-bottom: 8px; }
    textarea { display: none !important; }
    .print-copy { display: block !important; white-space: pre-wrap; line-height: 1.5; }
    .totals .row { padding: 4px 0; }
    .totals .row.deposit, .totals .row.balance { padding: 8px 12px; }
    input, textarea { border: none !important; background: transparent !important; padding-left: 0; padding-right: 0; }
    textarea { padding: 0; }
    input::placeholder, textarea::placeholder { color: transparent; }
    .items input.auto { color: inherit; }
    .items tr, .totals-wrap, .accept, .tl-row, .label { break-inside: avoid; }
    .label { break-after: avoid; }
    .hide-empty-print.empty { display: none; }
  }
</style>
</head>
<body>

<div class="toolbar">
  <a class="btn" href="/scale-os" title="Back to Prime Piece Pulse">← Pulse</a>
  <span class="brand">Trade Quote</span>
  <select id="quoteList" title="Saved quotes"></select>
  <button class="btn" id="newBtn" title="Start a blank quote">New</button>
  <button class="btn" id="dupBtn" title="Same client and items, new quote number, project details cleared">Duplicate for next build</button>
  <button class="btn" id="delBtn">Delete</button>
  <label>Trade discount <input type="number" id="discount" min="0" max="90" step="1">%</label>
  <label>Deposit <input type="number" id="depositPct" min="0" max="100" step="5">%</label>
  <label>Valid <input type="number" id="validDays" min="1" max="365" step="1"> days</label>
  <label><input type="checkbox" id="gstOn"> GST</label>
  <button class="btn primary" id="printBtn">Print / Save PDF</button>
  <a class="btn" href="/scale-os/pricing">Pricing calculator</a>
</div>
<p class="hint">Fill in anything with a dashed line. Each basin's trade price is worked out from its retail price (incl GST) minus your trade discount, shown excl GST. Type over a trade price to set it yourself, or clear it to go back to the automatic price. Quotes save in this browser as you type. Use <strong>Print / Save PDF</strong> to send one.</p>

<div class="doc" id="doc">

  <div class="head">
    <div>
      <img src="/logo-teal.png" alt="Prime Piece">
      <div class="tag">Natural stone · one of one · Auckland</div>
    </div>
    <div class="head-right">
      <h1 class="doc-title">Trade <em>Quote</em></h1>
      <div class="meta">
        <span>Quote no.</span><input data-k="number">
        <span>Date</span><input data-k="date">
        <span>Valid until</span><input data-k="validUntil">
      </div>
    </div>
  </div>

  <div class="section">
    <div class="parties">
      <div>
        <div class="label">From</div>
        <div class="static">
          <strong>Prime Piece</strong><br>
          James Hopwood<br>
          Wairau Valley, Auckland<br>
          james@primepiece.co.nz<br>
          021 146 6990<br>
          primepiece.co.nz
        </div>
        <div class="f hide-empty-print"><input data-k="gstNo" placeholder="GST no."></div>
      </div>
      <div>
        <div class="label">Prepared for</div>
        <div class="f"><input data-k="client.name" placeholder="Client name"></div>
        <div class="f"><input data-k="client.company" placeholder="Company"></div>
        <div class="f"><input data-k="client.email" placeholder="Email"></div>
        <div class="f"><input data-k="client.phone" placeholder="Phone"></div>
      </div>
      <div>
        <div class="label">Project</div>
        <div class="f"><input data-k="project.name" placeholder="Project / build name"></div>
        <div class="f"><input data-k="project.address" placeholder="Site address"></div>
        <div class="f"><input data-k="project.rooms" placeholder="Rooms (e.g. 3 bathrooms + powder room)"></div>
        <div class="f"><input data-k="project.onsite" placeholder="Required on site by"></div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="label">Supply</div>
    <table class="items">
      <thead>
        <tr>
          <th>Item</th>
          <th class="num">Qty</th>
          <th class="num">RRP incl GST</th>
          <th class="num" id="tradeHead">Trade excl GST</th>
          <th class="num last">Total</th>
        </tr>
      </thead>
      <tbody id="itemsBody"></tbody>
    </table>
    <div class="add-row">
      <button data-add="basin">+ Basin</button>
      <button data-add="samples">+ Samples</button>
      <button data-add="delivery">+ Delivery</button>
      <button data-add="custom">+ Other item</button>
    </div>
    <datalist id="products"></datalist>

    <div class="totals-wrap">
      <div class="saving" id="saving"></div>
      <div class="totals">
        <div class="row"><span class="muted" id="subLabel">Subtotal excl GST</span><span id="tSub"></span></div>
        <div class="row credit" id="creditRow"><span class="muted">Less sample credit</span><span>−&nbsp;<input type="number" data-k="sampleCredit" data-num min="0" step="1" placeholder="0"></span></div>
        <div class="row" id="gstRow"><span class="muted">GST 15%</span><span id="tGst"></span></div>
        <div class="row grand"><span id="grandLabel">Total incl GST</span><span id="tTotal"></span></div>
        <div class="row deposit"><span id="depLabel">Deposit to confirm</span><span id="tDep"></span></div>
        <div class="row balance"><span>Balance before dispatch</span><span id="tBal"></span></div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="label">Timeline</div>
    <div class="timeline" id="timeline"></div>
  </div>

  <div class="section">
    <div class="two notes-two">
      <div class="hide-empty-print">
        <div class="label">Notes</div>
        <textarea data-k="notes" class="text-block" rows="3" placeholder="Anything specific to this build: finishes, stone picks, site access, who to call on delivery…"></textarea>
      </div>
      <div>
        <div class="label">Building more than one?</div>
        <textarea data-k="programNote" class="text-block" rows="3"></textarea>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="label">Terms</div>
    <textarea data-k="terms" class="text-block" rows="8"></textarea>
  </div>

  <div class="section">
    <div class="two">
      <div>
        <div class="label">Payment</div>
        <div class="text-block">
          <div class="f"><input data-k="bank.name" placeholder="Account name"></div>
          <div class="f"><input data-k="bank.acct" placeholder="Account number"></div>
          <div style="margin-top:6px">Reference: <span id="payRef"></span></div>
        </div>
      </div>
      <div>
        <div class="label">Acceptance</div>
        <div class="text-block">To accept, sign below or reply to this quote in writing, then pay the deposit. Your order is locked in when the deposit arrives.</div>
      </div>
    </div>
    <div class="accept">
      <div><div class="sig"></div><div class="sig-l">Name</div></div>
      <div><div class="sig"></div><div class="sig-l">Signature</div></div>
      <div><div class="sig"></div><div class="sig-l">Date</div></div>
    </div>
  </div>

  <div class="foot"><em>Thank you for specifying Prime Piece.</em>james@primepiece.co.nz · 021 146 6990 · primepiece.co.nz</div>
</div>

<script>
(function () {
  // Retail prices (incl GST) from basins.html. All basins Ø430 × 135 mm, basin only.
  var BASINS = [
    ['White Carrara', 'Carrara Marble', 1350],
    ['Beige Travertine', 'Beige Travertine', 1100],
    ['Nero Marquina', 'Nero Marquina Marble', 1200],
    ['Emerald Green', 'Emerald Green Marble', 1220],
    ['Ivory Onyx', 'Ivory Onyx', 1550],
    ['Ocean Blue', 'Ocean Blue Marble', 1450],
    ['Pietra Grey', 'Pietra Grey Marble', 1500],
    ['Pink Onyx', 'Pink Onyx', 2300],
    ['Rosso Levanto', 'Rosso Levanto Marble', 1500],
    ['Yellow Onyx', 'Yellow Onyx', 1450]
  ].map(function (b) {
    return { name: b[0] + ' Vessel Basin', spec: b[1] + ' · Ø430 × 135 mm · basin only', rrp: b[2] };
  });
  // Pedestal basins: made to order, priced per quote (no retail price yet).
  BASINS = BASINS.concat([
    ['Aurora Pedestal Basin', 'Carrara Marble'],
    ['Verde Alpi Pedestal Basin', 'Verde Alpi Marble'],
    ['Custom Pedestal Basin', 'Stone and shape to suit']
  ].map(function (b) {
    return { name: b[0], spec: b[1] + ' · approx. Ø430 × 850 mm · basin and pedestal', rrp: '' };
  }));

  // Term 2 holds PROPOSED made-to-order terms (James, 21 Dec 2026): deposit (default 50%) to
  // confirm, balance before dispatch. Revisit once Rex/Sunshine cash-flow numbers are in.
  var DEFAULT_TERMS = [
    '1. Prices are in NZD and exclude GST unless stated. This quote is valid until the date above.',
    '2. Made-to-order imported pieces: the deposit shown above confirms your order and secures the stone, with the remaining balance due before dispatch. In-stock pieces: payment in full before delivery.',
    '3. Natural stone varies in colour and veining from piece to piece. Before dispatch you get photos of the actual pieces to approve.',
    '4. Lead times are confirmed in writing before you pay a deposit and run from the day the deposit is received. Prime Piece will keep you updated, but international freight delays and factory holidays (such as Chinese New Year) are outside our control.',
    '5. Please inspect pieces on delivery and report any damage within 48 hours with photos. Pieces damaged in transit are replaced at no cost to you.',
    '6. Basins are supplied without waste or tapware unless listed above. Installation is by your plumber.',
    '7. Pieces are made or ordered for you, so once your order is placed with our workshop the deposit is non-refundable.',
    '8. Goods remain the property of Prime Piece until paid in full.'
  ].join('\n');

  var DEFAULT_PROGRAM = 'If you have more builds coming, Prime Piece can lock in this trade pricing across your programme and schedule each order around your build dates, so the basins are ready when your site is.';

  var DEFAULT_TIMELINE = [
    { label: 'Quote accepted, deposit paid', date: '' },
    { label: 'Samples with you / stone sign-off', date: '' },
    { label: 'Order placed with workshop', date: '' },
    { label: 'Photos of your pieces for approval', date: '' },
    { label: 'Arrives in Auckland', date: '' },
    { label: 'Delivered to site', date: '' }
  ];

  var K_ALL = 'pp-trade-quotes', K_CUR = 'pp-trade-quote-current', K_SEQ = 'pp-trade-quote-seq';
  var store = {}, current = null, memorySeq = 0;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function loadStore() { try { store = JSON.parse(lsGet(K_ALL) || '{}') || {}; } catch (e) { store = {}; } }
  function saveStore() { lsSet(K_ALL, JSON.stringify(store)); if (current) lsSet(K_CUR, current.id); }

  function nextNumber() {
    var n = parseInt(lsGet(K_SEQ) || '0', 10);
    if (isNaN(n)) n = 0;
    n = Math.max(n, memorySeq) + 1;
    memorySeq = n;
    lsSet(K_SEQ, String(n));
    return 'PP-TQ-' + new Date().getFullYear() + '-' + String(n).padStart(3, '0');
  }
  function fmtDate(d) { return d.toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function addDays(days) { var d = new Date(); d.setDate(d.getDate() + days); return d; }

  function blankQuote() {
    var q = {
      id: 'q' + Date.now() + Math.random().toString(36).slice(2, 6),
      number: nextNumber(),
      date: fmtDate(new Date()),
      validDays: 30,
      validUntil: fmtDate(addDays(30)),
      gstNo: '',
      client: { name: '', company: '', email: '', phone: '' },
      project: { name: '', address: '', rooms: '', onsite: '' },
      items: [],
      discount: 20,
      depositPct: 50,
      gst: true,
      sampleCredit: '',
      timeline: JSON.parse(JSON.stringify(DEFAULT_TIMELINE)),
      notes: '',
      programNote: DEFAULT_PROGRAM,
      terms: DEFAULT_TERMS,
      bank: { name: 'Prime Piece', acct: '' },
      updated: Date.now()
    };
    q.items.push(makeItem('basin'));
    return q;
  }

  function makeItem(kind) {
    if (kind === 'samples') return { name: 'Stone samples', spec: 'One of each selected stone, couriered to you for sign-off', qty: 1, rrp: '', trade: '' };
    if (kind === 'delivery') return { name: 'Delivery to site', spec: 'Auckland white glove delivery', qty: 1, rrp: '', trade: '' };
    if (kind === 'basin') return { name: '', spec: '', qty: 1, rrp: '', trade: null };
    return { name: '', spec: '', qty: 1, rrp: '', trade: '' };
  }

  // ---------- money ----------
  var nzd = new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD', minimumFractionDigits: 2 });
  function money(v) { return nzd.format(v || 0); }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }
  function autoTrade(item) {
    var rrp = num(item.rrp);
    if (!rrp) return 0;
    var exGst = current.gst ? rrp / 1.15 : rrp;
    return Math.round(exGst * (1 - num(current.discount) / 100));
  }
  function unitTrade(item) {
    return (item.trade === null || item.trade === undefined || item.trade === '') && item.rrp !== '' ? autoTrade(item) : num(item.trade);
  }

  // ---------- path helpers ----------
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? '' : a[k]; }, o); }
  function setPath(o, p, v) { var ks = p.split('.'), last = ks.pop(); var t = ks.reduce(function (a, k) { return a[k] = a[k] || {}; }, o); t[last] = v; }

  function autosize(t) {
    t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px';
    var c = t.nextElementSibling;
    if (!c || !c.classList.contains('print-copy')) { c = document.createElement('div'); c.className = 'print-copy text-block'; t.after(c); }
    c.textContent = t.value;
  }

  // ---------- render ----------
  function renderItems() {
    var body = document.getElementById('itemsBody');
    body.innerHTML = '';
    current.items.forEach(function (it, i) {
      var tr = document.createElement('tr');
      var isAuto = (it.trade === null || it.trade === undefined || it.trade === '') && it.rrp !== '';
      tr.innerHTML =
        '<td><input class="name" list="products" placeholder="Item (start typing a stone or pedestal)"><input class="spec" placeholder="Stone · size · notes"></td>' +
        '<td class="num" data-l="Qty"><input class="qty" type="number" min="0" step="1"></td>' +
        '<td class="num rrp-col" data-l="RRP incl GST"><input class="money rrp" type="number" min="0" step="1" placeholder="—"></td>' +
        '<td class="num" data-l="Trade"><input class="money trade" type="number" min="0" step="1" placeholder="0"></td>' +
        '<td class="num total last"><span class="tot"></span><button class="rm" title="Remove line">×</button></td>';
      var $ = function (s) { return tr.querySelector(s); };
      $('.name').value = it.name; $('.spec').value = it.spec; $('.qty').value = it.qty;
      $('.rrp').value = it.rrp; $('.trade').value = isAuto ? autoTrade(it) : it.trade;
      $('.trade').classList.toggle('auto', isAuto);

      $('.name').addEventListener('input', function () {
        it.name = this.value;
        var hit = BASINS.find(function (b) { return b.name.toLowerCase() === it.name.trim().toLowerCase(); });
        if (hit) { it.spec = hit.spec; it.rrp = hit.rrp; it.trade = null; $('.spec').value = it.spec; $('.rrp').value = it.rrp; }
        refreshRow(); changed();
      });
      $('.spec').addEventListener('input', function () { it.spec = this.value; changed(); });
      $('.qty').addEventListener('input', function () { it.qty = this.value; refreshRow(); changed(); });
      $('.rrp').addEventListener('input', function () { it.rrp = this.value; refreshRow(); changed(); });
      $('.trade').addEventListener('input', function () { it.trade = this.value === '' ? null : this.value; this.classList.toggle('auto', false); refreshRow(true); changed(); });
      $('.rm').addEventListener('click', function () { current.items.splice(i, 1); renderItems(); changed(); });

      function refreshRow(fromTrade) {
        var auto = (it.trade === null || it.trade === '') && it.rrp !== '';
        if (!fromTrade) { $('.trade').value = auto ? autoTrade(it) : (it.trade == null ? '' : it.trade); }
        $('.trade').classList.toggle('auto', auto);
        $('.tot').textContent = money(num(it.qty) * unitTrade(it));
      }
      it._refresh = refreshRow;
      $('.tot').textContent = money(num(it.qty) * unitTrade(it));
      body.appendChild(tr);
    });
  }

  function renderTimeline() {
    var box = document.getElementById('timeline');
    box.innerHTML = '';
    current.timeline.forEach(function (row) {
      var d = document.createElement('div');
      d.className = 'tl-row';
      d.innerHTML = '<input placeholder="Milestone"><input placeholder="Date / week">';
      var a = d.children[0], b = d.children[1];
      a.value = row.label; b.value = row.date;
      a.addEventListener('input', function () { row.label = this.value; changed(); });
      b.addEventListener('input', function () { row.date = this.value; changed(); });
      box.appendChild(d);
    });
  }

  function renderFields() {
    document.querySelectorAll('#doc [data-k]').forEach(function (el) {
      var v = getPath(current, el.dataset.k);
      el.value = v == null ? '' : v;
      if (el.tagName === 'TEXTAREA') autosize(el);
      markEmpty(el);
    });
    document.getElementById('discount').value = current.discount;
    document.getElementById('depositPct').value = current.depositPct;
    document.getElementById('validDays').value = current.validDays;
    document.getElementById('gstOn').checked = !!current.gst;
  }

  function markEmpty(el) {
    var wrap = el.closest('.hide-empty-print');
    if (wrap) wrap.classList.toggle('empty', !el.value.trim());
  }

  function renderTotals() {
    var sub = 0, retail = 0;
    current.items.forEach(function (it) {
      sub += num(it.qty) * unitTrade(it);
      retail += num(it.qty) * num(it.rrp);
    });
    var credit = Math.min(num(current.sampleCredit), sub);
    var net = sub - credit;
    var gst = current.gst ? net * 0.15 : 0;
    var total = net + gst;
    var dep = total * num(current.depositPct) / 100;

    document.getElementById('tSub').textContent = money(sub);
    document.getElementById('tGst').textContent = money(gst);
    document.getElementById('tTotal').textContent = money(total);
    document.getElementById('tDep').textContent = money(dep);
    document.getElementById('tBal').textContent = money(total - dep);
    document.getElementById('depLabel').textContent = 'Deposit to confirm (' + num(current.depositPct) + '%)';
    document.getElementById('gstRow').style.display = current.gst ? '' : 'none';
    document.getElementById('subLabel').textContent = current.gst ? 'Subtotal excl GST' : 'Subtotal';
    document.getElementById('grandLabel').textContent = current.gst ? 'Total incl GST' : 'Total (no GST charged)';
    document.getElementById('tradeHead').textContent = current.gst ? 'Trade excl GST' : 'Trade';
    document.getElementById('creditRow').classList.toggle('screen-only', !num(current.sampleCredit));
    document.getElementById('payRef').textContent = current.number;

    var basinRetail = 0, basinTotal = 0;
    current.items.forEach(function (it) {
      if (num(it.rrp)) { basinRetail += num(it.qty) * num(it.rrp); basinTotal += num(it.qty) * unitTrade(it) * (current.gst ? 1.15 : 1); }
    });
    var save = basinRetail - basinTotal;
    document.getElementById('saving').innerHTML = save > 1
      ? 'You save ' + money(save) + ' on retail.<small>Retail value of these pieces: ' + money(basinRetail) + ' incl GST</small>'
      : '';
  }

  function renderList() {
    var sel = document.getElementById('quoteList');
    var qs = Object.keys(store).map(function (k) { return store[k]; }).sort(function (a, b) { return b.updated - a.updated; });
    sel.innerHTML = '';
    qs.forEach(function (q) {
      var o = document.createElement('option');
      o.value = q.id;
      var who = q.client.company || q.client.name || 'New client';
      o.textContent = q.number + ' · ' + who + (q.project.name ? ' · ' + q.project.name : '');
      if (q.id === current.id) o.selected = true;
      sel.appendChild(o);
    });
  }

  function renderAll() { renderFields(); renderItems(); renderTimeline(); renderTotals(); renderList(); }

  var listTimer;
  function changed() {
    current.updated = Date.now();
    store[current.id] = stripRuntime(current);
    saveStore();
    renderTotals();
    clearTimeout(listTimer);
    listTimer = setTimeout(renderList, 400);
  }
  function stripRuntime(q) { return JSON.parse(JSON.stringify(q, function (k, v) { return k === '_refresh' ? undefined : v; })); }

  function open(q) { current = q; store[q.id] = stripRuntime(q); saveStore(); renderAll(); }

  // ---------- wiring ----------
  document.querySelectorAll('#doc [data-k]').forEach(function (el) {
    el.addEventListener('input', function () {
      setPath(current, el.dataset.k, el.value);
      if (el.tagName === 'TEXTAREA') autosize(el);
      markEmpty(el);
      changed();
    });
  });

  document.querySelectorAll('[data-add]').forEach(function (b) {
    b.addEventListener('click', function () {
      current.items.push(makeItem(b.dataset.add));
      renderItems(); changed();
      var rows = document.querySelectorAll('#itemsBody .name');
      if (rows.length) rows[rows.length - 1].focus();
    });
  });

  document.getElementById('discount').addEventListener('input', function () {
    current.discount = this.value; current.items.forEach(function (it) { it._refresh && it._refresh(); }); changed();
  });
  document.getElementById('depositPct').addEventListener('input', function () { current.depositPct = this.value; changed(); });
  document.getElementById('validDays').addEventListener('input', function () {
    current.validDays = this.value;
    var n = parseInt(this.value, 10);
    if (n > 0) { current.validUntil = fmtDate(addDays(n)); document.querySelector('[data-k="validUntil"]').value = current.validUntil; }
    changed();
  });
  document.getElementById('gstOn').addEventListener('change', function () {
    current.gst = this.checked; current.items.forEach(function (it) { it._refresh && it._refresh(); }); changed();
  });

  document.getElementById('quoteList').addEventListener('change', function () { if (store[this.value]) open(JSON.parse(JSON.stringify(store[this.value]))); });
  document.getElementById('newBtn').addEventListener('click', function () { open(blankQuote()); });
  document.getElementById('dupBtn').addEventListener('click', function () {
    var q = stripRuntime(current), b = blankQuote();
    q.id = b.id; q.number = b.number; q.date = b.date;
    q.validUntil = fmtDate(addDays(parseInt(q.validDays, 10) || 30));
    q.project = { name: '', address: '', rooms: '', onsite: '' };
    q.timeline = q.timeline.map(function (r) { return { label: r.label, date: '' }; });
    q.sampleCredit = '';
    q.notes = '';
    q.updated = Date.now();
    open(q);
  });
  document.getElementById('delBtn').addEventListener('click', function () {
    if (!confirm('Delete quote ' + current.number + '? This cannot be undone.')) return;
    delete store[current.id];
    var rest = Object.keys(store).map(function (k) { return store[k]; }).sort(function (a, b) { return b.updated - a.updated; });
    saveStore();
    open(rest.length ? JSON.parse(JSON.stringify(rest[0])) : blankQuote());
  });
  document.getElementById('printBtn').addEventListener('click', function () {
    var old = document.title;
    var who = current.client.company || current.client.name;
    document.title = 'Prime Piece Trade Quote ' + current.number + (who ? ' - ' + who : '');
    document.querySelectorAll('#doc textarea').forEach(autosize);
    window.print();
    setTimeout(function () { document.title = old; }, 500);
  });

  // product suggestions
  var dl = document.getElementById('products');
  BASINS.forEach(function (b) { var o = document.createElement('option'); o.value = b.name; dl.appendChild(o); });

  // boot
  loadStore();
  var curId = lsGet(K_CUR);
  if (curId && store[curId]) open(JSON.parse(JSON.stringify(store[curId])));
  else open(blankQuote());
  window.addEventListener('resize', function () { document.querySelectorAll('#doc textarea').forEach(autosize); });
})();
</script>
</body>
</html>
`;
