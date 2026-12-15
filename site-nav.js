/* Prime Piece — global navigation behaviour (see site-nav.css). */

// Campaign attribution: ?ref=<name> on the landing link is remembered so a
// newsletter/cart signup can be tagged with where it actually came from,
// instead of always showing as a generic "Homepage Welcome" / "Cart Drawer".
// Runs on every page, independent of whether a nav header is present.
(function captureRef() {
  try {
    var ref = new URLSearchParams(location.search).get('ref');
    if (ref) localStorage.setItem('pp_ref_source', ref);
  } catch (_) {}
})();

// Christmas 2026 timing: one place for every date-driven message on the site.
//   'ship'    \u2014 up to the end of Tue 15 Dec (NZ time): "order by 15 Dec for Christmas delivery"
//   'collect' \u2014 16\u201324 Dec: courier won't make it, so lead with free showroom collection and
//               instant gift vouchers
//   'after'   \u2014 from Christmas Day: all Christmas timing copy disappears
// Markup opts in with data-xmas="ship", data-xmas="collect" or data-xmas="ship collect": elements
// for the other phases are hidden. Mark collect-only elements `hidden` in the HTML so nothing
// flashes before this runs. Preview any phase with ?xmas=collect (this browser only, not saved).
// Keep SHIP_CUTOFF in sync with GIFT_CARD_POST_BY in lib/vouchers.js and checkout.html.
window.PPXmas = (function () {
  var SHIP_CUTOFF = new Date('2026-12-16T00:00:00+13:00');
  var XMAS = new Date('2026-12-25T00:00:00+13:00');
  var now = new Date();
  var phase = now < SHIP_CUTOFF ? 'ship' : now < XMAS ? 'collect' : 'after';
  try {
    var forced = new URLSearchParams(location.search).get('xmas');
    if (/^(ship|collect|after)$/.test(forced || '')) phase = forced;
  } catch (_) {}
  function apply(root) {
    (root || document).querySelectorAll('[data-xmas]').forEach(function (el) {
      var show = (el.getAttribute('data-xmas') || '').split(/\s+/).indexOf(phase) > -1;
      el.hidden = !show;
    });
  }
  document.documentElement.setAttribute('data-xmas-phase', phase);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { apply(); });
  else apply();
  return { phase: phase, apply: apply, shipCutoff: SHIP_CUTOFF };
})();

(function () {
  var nav = document.querySelector('nav.site-nav');
  if (!nav) return;

  // Christmas banner: every page with this header until 24 December 2026, unless the visitor closes
  // it (remembered per phase, so the post-cutoff message still shows once to someone who closed the
  // earlier one). Not shown on the gift vouchers page itself.
  (function promo() {
    var phase = window.PPXmas.phase;
    var KEY = 'pp_promo_xmas26_' + phase + '_closed';
    if (phase === 'after' || /gift-vouchers/.test(location.pathname)) return;
    try { if (localStorage.getItem(KEY)) return; } catch (_) {}
    var bar = document.createElement('div');
    bar.className = 'pp-promo';
    var msg = phase === 'ship'
      ? '<a href="gifts.html">Order by Tue 15 Dec for Christmas delivery<span>Gift Edit \u2192</span></a>'
      : '<a href="gifts.html#collect">Collect free, or send a voucher instantly<span>Gifts \u2192</span></a>';
    bar.innerHTML = msg + '<button type="button" aria-label="Close">\u00d7</button>';
    var inflow = nav.classList.contains('site-nav--inflow');
    if (inflow) { bar.classList.add('inflow'); document.body.classList.add('promo-inflow'); }
    document.body.insertBefore(bar, document.body.firstChild);
    document.body.classList.add('has-promo');
    bar.querySelector('button').addEventListener('click', function () {
      bar.remove();
      document.body.classList.remove('has-promo', 'promo-inflow');
      try { localStorage.setItem(KEY, '1'); } catch (_) {}
    });
  })();

  // Overlay header: transparent over the hero, solid once scrolled.
  if (nav.classList.contains('site-nav--overlay')) {
    var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 80); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Collections dropdown: hover on pointer devices, click/tap and keyboard everywhere.
  var dd = nav.querySelector('.nav-dd');
  if (dd) {
    var toggle = dd.querySelector('.nav-dd-toggle');
    var links = dd.querySelectorAll('.nav-dd-menu a');
    var closeTimer, hoverOpenedAt = 0;
    var setOpen = function (open) {
      dd.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    var canHover = window.matchMedia('(hover: hover)').matches;
    if (canHover) {
      dd.addEventListener('mouseenter', function () {
        clearTimeout(closeTimer);
        if (!dd.classList.contains('is-open')) hoverOpenedAt = Date.now();
        setOpen(true);
      });
      dd.addEventListener('mouseleave', function () { closeTimer = setTimeout(function () { setOpen(false); }, 160); });
    }
    toggle.addEventListener('click', function (e) {
      e.preventDefault();
      // A click that follows the hover which just opened the menu should keep it open.
      if (Date.now() - hoverOpenedAt < 800) { setOpen(true); return; }
      setOpen(!dd.classList.contains('is-open'));
    });
    toggle.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); links[0] && links[0].focus(); }
    });
    dd.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { setOpen(false); toggle.focus(); }
    });
    dd.addEventListener('focusout', function (e) { if (!dd.contains(e.relatedTarget)) setOpen(false); });
    document.addEventListener('click', function (e) { if (!dd.contains(e.target)) setOpen(false); });
  }

  // Mobile menu.
  var ham = document.getElementById('nav-hamburger');
  var menu = document.getElementById('mobile-menu');
  if (ham && menu) {
    var setMenu = function (open) {
      ham.classList.toggle('open', open);
      menu.classList.toggle('open', open);
      document.body.classList.toggle('site-nav-open', open);
      ham.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
    };
    ham.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.classList.contains('open')) setMenu(false); });

    // "Enquire Now" opens the page's own enquiry form when it has one.
    var enquire = menu.querySelector('[data-enquire]');
    if (enquire) {
      enquire.addEventListener('click', function (e) {
        if (typeof window.openEnquireModal === 'function') { e.preventDefault(); window.openEnquireModal('General Enquiry'); }
        else if (typeof window.openEnquiry === 'function') { e.preventDefault(); window.openEnquiry('General Enquiry'); }
      });
    }
  }
})();
