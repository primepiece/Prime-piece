/* Prime Piece homepage behaviour. Enquiries post to /api/enquire and signups to /api/subscribe,
   with the same payloads the previous homepage used. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- Enquiry dialog ---- */
  var dlg = $('enq'), form = $('enq-form'), err = $('enq-error'), send = $('enq-submit'), fileIn = $('enq-photo'), note = $('enq-photo-text');
  var photo = null, pending = null, photoFailed = false;

  function resetPhoto() { photo = null; pending = null; photoFailed = false; fileIn.value = ''; note.textContent = ''; }

  window.openEnquireModal = function (subject, message) {
    $('enq-title').textContent = subject || 'Get in touch';
    form.hidden = false; $('enq-success').hidden = true; err.textContent = ''; resetPhoto();
    if (typeof message === 'string') $('enq-message').value = message;
    if (!dlg.open) dlg.showModal();
    $('enq-name').focus();
  };
  document.querySelectorAll('[data-enq]').forEach(function (b) {
    b.addEventListener('click', function () { openEnquireModal(b.getAttribute('data-enq')); });
  });
  document.querySelectorAll('[data-stone]').forEach(function (b) {
    b.addEventListener('click', function () { openEnquireModal('Commission enquiry', 'I\u2019m interested in a piece in ' + b.getAttribute('data-stone') + '. '); });
  });
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-enq-close]')) dlg.close(); });

  // Photos are resized in the browser (photo-upload.js) so they fit the email attachment limit.
  fileIn.addEventListener('change', function () {
    var file = fileIn.files[0]; photo = null; photoFailed = false;
    if (!file) { pending = null; note.textContent = ''; return; }
    note.textContent = 'Preparing photo\u2026';
    var job = (window.PPPhoto ? PPPhoto.prepare(file) : Promise.reject(new Error('unavailable'))).then(function (p) {
      if (pending !== job) return;
      photo = p; note.textContent = 'Photo ready to send';
    }).catch(function (e) {
      if (pending !== job) return;
      photoFailed = true; fileIn.value = '';
      note.textContent = window.PPPhoto ? PPPhoto.message(e) : 'We couldn\u2019t prepare that photo. Please try another.';
    }).finally(function () { if (pending === job) pending = null; });
    pending = job;
  });

  form.addEventListener('submit', async function (e) {
    e.preventDefault(); err.textContent = '';
    var name = $('enq-name').value.trim(), email = $('enq-email').value.trim();
    if (!name) { err.textContent = 'Please enter your name.'; $('enq-name').focus(); return; }
    if (!$('enq-email').checkValidity()) { err.textContent = 'Please enter a valid email address.'; $('enq-email').focus(); return; }
    send.disabled = true; send.textContent = 'Sending\u2026';
    try {
      if (pending) await pending;
      if (photoFailed) { photoFailed = false; err.textContent = 'Your photo couldn\u2019t be attached. Choose another, or press send again to continue without it.'; return; }
      var subject = $('enq-title').textContent;
      var res = await fetch('/api/enquire', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        name: name, email: email, phone: $('enq-phone').value.trim(), notes: $('enq-message').value.trim(), piece: subject,
        imageBase64: photo ? photo.base64 : null, imageMime: photo ? photo.mime : 'image/jpeg' }) });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || data.success === false) throw new Error('failed');
      form.hidden = true; $('enq-success').hidden = false; $('enq-success').focus(); form.reset(); resetPhoto();
      if (typeof fbq !== 'undefined') fbq('track', 'Contact');
      if (typeof gtag !== 'undefined') gtag('event', 'generate_lead', { event_category: 'enquiry', event_label: subject });
    } catch (_) {
      err.textContent = 'That didn\u2019t send. Please try again, or text James on 021 146 6990.';
    } finally { send.disabled = false; send.textContent = 'Send Enquiry'; }
  });

  /* ---- Newsletter ---- */
  $('news-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var input = $('news-email'), msg = $('news-msg'), btn = this.querySelector('button');
    if (!input.checkValidity()) { msg.textContent = 'Please enter a valid email address.'; input.focus(); return; }
    btn.disabled = true; msg.textContent = '';
    try {
      var ref = null; try { ref = localStorage.getItem('pp_ref_source'); } catch (_) {}
      var res = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: input.value.trim(), source: 'Footer Signup', ref: ref || undefined }) });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.success) throw new Error('failed');
      try { localStorage.setItem('pp_welcome', JSON.stringify({ state: 'subscribed' })); } catch (_) {}
      this.hidden = true; msg.textContent = 'You\u2019re on the list. Check your inbox for a welcome from us.';
      if (typeof fbq !== 'undefined') fbq('track', 'Lead');
      if (typeof gtag !== 'undefined') gtag('event', 'sign_up', { method: 'homepage', event_category: 'email_list' });
    } catch (_) { msg.textContent = 'That didn\u2019t work. Please try again.'; btn.disabled = false; }
  });

  /* ---- Availability filter ---- */
  var filters = document.querySelectorAll('[data-filter]');
  filters.forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.getAttribute('data-filter');
      filters.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      document.querySelectorAll('.pieces li').forEach(function (li) { li.hidden = f !== 'all' && li.getAttribute('data-state') !== f; });
    });
  });

  /* ---- Stone, in a new light: the slab warms up as it is scrolled into view, and the glow
     follows the pointer. With reduced motion it is simply lit (see home.css). ---- */
  var light = $('light');
  if (light && !calm) {
    var tick = false;
    var paint = function () {
      tick = false;
      var r = light.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.min(1, Math.max(0, (vh * 0.75 - r.top) / (vh * 0.65)));
      light.style.setProperty('--lit', p.toFixed(3));
    };
    var ask = function () { if (!tick) { tick = true; requestAnimationFrame(paint); } };
    light.style.setProperty('--lit', 0);
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        window[e.isIntersecting ? 'addEventListener' : 'removeEventListener']('scroll', ask, { passive: true });
        if (e.isIntersecting) ask();
      });
    }).observe(light);
    light.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = light.getBoundingClientRect();
      light.style.setProperty('--x', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      light.style.setProperty('--y', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    });
  }

  /* ---- 2026 film slot: activates only once data-film is set ---- */
  var film = document.querySelector('.film'), src = film && film.getAttribute('data-film');
  if (src) {
    var isFile = /\.(mp4|webm)(\?|$)/i.test(src), el = document.createElement(isFile ? 'video' : 'iframe');
    if (isFile) { el.controls = true; el.preload = 'none'; el.playsInline = true; el.poster = film.querySelector('img').currentSrc || film.querySelector('img').src; }
    else { el.allow = 'fullscreen; picture-in-picture'; el.loading = 'lazy'; el.title = 'Prime Piece 2026 film'; }
    el.src = src; film.replaceChild(el, film.querySelector('img'));
    film.querySelector('figcaption').textContent = '2026, the film.';
  }
})();
