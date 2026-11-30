// Prime Piece Design Studio — "See it in your space".
//
// The customer uploads a photo of their room and places their configured piece in it: drag to
// position, pinch / slider to size, turn it, and match the camera height. The piece is the live
// 3D model (same stone, same cut), lit to suit the photo and casting a shadow onto the floor.
//
// Honest limits, also stated on the page: a single photo doesn't tell us the room's scale or the
// camera's lens, so size is set by eye unless the customer measures something of known length in
// the photo, and even then it's approximate. True scale is what AR ("View in your room") is for.
// The photo never leaves the device: it's kept only in this browser.
import { STONES, PIECES, PIECE_ORDER } from './config.js';

const KEY = 'pp_room_v1';
const MAX_SIDE = 2000;
const FOV = 45;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function initRoom(app) {
  const { THREE } = app;
  const $ = s => document.querySelector(s);
  const root = $('#room'), stageEl = $('#rm-stage'), glEl = $('#rm-gl'), photoEl = $('#rm-photo');
  const cam = new THREE.PerspectiveCamera(FOV, 1, 10, 100000);
  let photo = null;          // { src, w, h, light }
  let P = null;              // placement: bx, by (0–1 of photo), mmAcross, turn, elev, light, scaleFrom
  let session = null;
  const snapshots = [];

  // ── Persistence (this browser only) ──
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s?.photo?.src) { photo = s.photo; P = s.P; } } catch (_) {}
  }
  function store() {
    try { localStorage.setItem(KEY, JSON.stringify({ photo, P })); }
    catch (_) { try { localStorage.setItem(KEY, JSON.stringify({ photo: null, P })); } catch (_) {} }
  }

  // ── Photo in ──
  async function readPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return { src: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height, light: analyse(c) };
    } finally { URL.revokeObjectURL(url); }
  }
  // Rough light estimate from the photo: overall brightness, colour warmth, which side is brighter.
  function analyse(src) {
    const n = 48, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'); g.drawImage(src, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    let r = 0, gg = 0, b = 0, left = 0, right = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      r += d[i]; gg += d[i + 1]; b += d[i + 2];
      if (y < n * 0.7) { if (x < n / 2) left += l; else right += l; }
    }
    const N = n * n; r /= N; gg /= N; b /= N;
    const lum = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
    const m = Math.max(r, gg, b) || 1;
    return { lum, tint: [r / m, gg / m, b / m], side: clamp((right - left) / (right + left + 1) * 4, -1, 1) };
  }

  function defaultPlacement() {
    const s = app.size(), across = (s.L || s.D) / 0.3;
    return { bx: 0.5, by: 0.72, mmAcross: across, turn: -20, elev: 18, light: Math.round((photo?.light?.side || 0) * 55), scaleFrom: null };
  }

  // ── Layout: the GL layer sits exactly over the displayed photo ──
  function photoRect() {
    const W = stageEl.clientWidth, H = stageEl.clientHeight, k = Math.min(W / photo.w, H / photo.h);
    const w = Math.round(photo.w * k), h = Math.round(photo.h * k);
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h };
  }
  function layoutLayer() {
    if (!photo) return;
    const r = photoRect();
    for (const el of [glEl, photoEl, $('#rm-measure')]) Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    app.resize();
    apply();
  }

  // ── Camera, piece and light from the placement ──
  function setCamera(c, w, h) {
    c.fov = FOV; c.aspect = w / h;
    const pxPerMm = w / P.mmAcross;
    const d = (h / 2) / (pxPerMm * Math.tan(FOV * Math.PI / 360));
    const e = P.elev * Math.PI / 180;
    c.position.set(0, d * Math.sin(e), d * Math.cos(e));
    c.near = d / 30; c.far = d * 20;
    c.lookAt(0, 0, 0);
    // Put the piece's footprint centre where the customer placed it.
    c.setViewOffset(w, h, w / 2 - P.bx * w, h / 2 - P.by * h, w, h);
    c.updateProjectionMatrix();
  }
  function apply() {
    if (!session || !app.model) return;
    const w = glEl.clientWidth, h = glEl.clientHeight;
    if (!w || !h) return;
    setCamera(cam, w, h);
    const turn = P.turn * Math.PI / 180;
    if (app.model.group.rotation.y !== turn) { app.model.group.rotation.y = turn; app.updateContact(); app.refreshShadows(); }
    const box = new THREE.Box3().setFromObject(app.model.group), r = box.getBoundingSphere(new THREE.Sphere()).radius;
    app.setLightsFor(r);
    const az = P.light * Math.PI / 180;
    app.key.position.set(Math.sin(az) * r * 3, r * 3.4, Math.cos(az) * r * 2.6);
    app.fill.position.set(-Math.sin(az) * r * 3, r * 1.4, r * 2);
    const L = photo.light || { lum: 0.5, tint: [1, 1, 1] };
    // Match the photo's overall brightness so the stone doesn't glow in a dim room.
    app.renderer.toneMappingExposure = clamp(0.56 + 0.6 * L.lum, 0.6, 1.1);
    app.hemi.intensity = 0.18 + 0.45 * L.lum;
    app.key.intensity = 0.75 + 0.9 * L.lum;
    app.key.color.setRGB(0.55 + 0.45 * L.tint[0], 0.55 + 0.45 * L.tint[1], 0.55 + 0.45 * L.tint[2]);
    app.floor.material.opacity = 0.26;
    renderReadouts();
  }

  function renderReadouts() {
    const s = app.size();
    $('#rm-piece').textContent = `${app.piece().name} · ${app.stone().name}`;
    $('#rm-dims').textContent = `${s.label} mm`;
    $('#rm-size').value = Math.round(Math.log(P.mmAcross) * 100);
    $('#rm-turn').value = P.turn; $('#rm-elev').value = P.elev; $('#rm-light').value = P.light;
    $('#rm-scale-note').textContent = P.scaleFrom
      ? `Scale set from your ${P.scaleFrom.toLocaleString('en-NZ')} mm reference. Still approximate.`
      : 'Scale is set by eye. Measure something in your photo for a closer match.';
    document.querySelectorAll('#rm-stones [data-stone]').forEach(b => b.setAttribute('aria-pressed', b.dataset.stone === app.state.stone));
    document.querySelectorAll('#rm-pieces [data-piece]').forEach(b => b.setAttribute('aria-pressed', b.dataset.piece === app.state.piece));
  }

  // ── Open / close ──
  function open() {
    if (!app.HAS_GL || !app.model) return;
    load();
    root.hidden = false;
    document.documentElement.classList.add('rv-open');
    requestAnimationFrame(() => root.classList.add('in'));
    session = { exposure: app.renderer.toneMappingExposure, hemi: app.hemi.intensity, key: app.key.intensity, keyColor: app.key.color.clone(), floor: app.floor.material.opacity, unmount: null };
    renderPanel();
    if (photo) startEditor(); else showEmpty();
  }
  function showEmpty() { $('#rm-empty').hidden = false; $('#rm-editor').hidden = true; }
  function startEditor() {
    $('#rm-empty').hidden = true; $('#rm-editor').hidden = false;
    photoEl.src = photo.src;
    if (!P) P = defaultPlacement();
    if (!session.unmount) {
      session.unmount = app.mountCanvas(glEl);
      app.setMode('room');
      app.setCamera(cam);
    }
    requestAnimationFrame(layoutLayer);
  }
  function close() {
    if (!session) return;
    const s = session; session = null;
    if (s.unmount) { app.setCamera(null); s.unmount(); }
    if (app.model) { app.model.group.rotation.y = 0; app.updateContact(); }
    app.renderer.toneMappingExposure = s.exposure; app.hemi.intensity = s.hemi; app.key.intensity = s.key; app.key.color.copy(s.keyColor); app.floor.material.opacity = s.floor;
    cam.clearViewOffset();
    root.classList.remove('in'); root.hidden = true;
    document.documentElement.classList.remove('rv-open');
    endMeasure(false);
    app.setMode('studio');
    app.frameCamera();
    store();
  }

  // ── Panel ──
  function renderPanel() {
    $('#rm-stones').innerHTML = STONES.map(s => `<button type="button" class="swatch sm" data-stone="${s.id}" title="${app.escHtml(s.name)}"><img src="${s.thumb}" alt="${app.escHtml(s.name)}" width="40" height="40"></button>`).join('');
    $('#rm-pieces').innerHTML = PIECE_ORDER.map(id => `<button type="button" class="seg" data-piece="${id}">${app.shortName(id)}</button>`).join('');
    renderThumbs();
  }
  $('#rm-stones').addEventListener('click', async e => { const b = e.target.closest('[data-stone]'); if (!b) return; await app.setStone(b.dataset.stone); app.saveDesign(); apply(); });
  $('#rm-pieces').addEventListener('click', e => {
    const b = e.target.closest('[data-piece]'); if (!b || b.dataset.piece === app.state.piece) return;
    // Same room, same scale: only the piece changes.
    app.setPiece(b.dataset.piece); app.saveDesign(); apply();
  });
  app.on('model', () => { if (session?.unmount) apply(); });

  const slider = (id, fn) => $(id).addEventListener('input', e => { fn(+e.target.value); apply(); });
  slider('#rm-size', v => { P.mmAcross = Math.exp(v / 100); P.scaleFrom = null; });
  slider('#rm-turn', v => { P.turn = v; });
  slider('#rm-elev', v => { P.elev = v; });
  slider('#rm-light', v => { P.light = v; });
  ['#rm-size', '#rm-turn', '#rm-elev', '#rm-light'].forEach(id => $(id).addEventListener('change', store));

  // ── Direct manipulation: drag to place, pinch / wheel to size ──
  const pointers = new Map();
  let gesture = null;
  glEl.addEventListener('pointerdown', e => {
    if (measuring) return;
    glEl.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    startGesture();
  });
  glEl.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.values()], w = glEl.clientWidth, h = glEl.clientHeight;
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    P.bx = clamp(gesture.bx + (cx - gesture.cx) / w, 0, 1);
    P.by = clamp(gesture.by + (cy - gesture.cy) / h, 0, 1);
    if (pts.length === 2 && gesture.spread) {
      const spread = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      P.mmAcross = clamp(gesture.mm * gesture.spread / spread, 300, 40000); P.scaleFrom = null;
    }
    apply();
  });
  const endPointer = e => { pointers.delete(e.pointerId); if (pointers.size) startGesture(); else { gesture = null; store(); } };
  glEl.addEventListener('pointerup', endPointer);
  glEl.addEventListener('pointercancel', endPointer);
  function startGesture() {
    const pts = [...pointers.values()];
    gesture = { bx: P.bx, by: P.by, mm: P.mmAcross,
      cx: pts.reduce((a, p) => a + p.x, 0) / pts.length, cy: pts.reduce((a, p) => a + p.y, 0) / pts.length,
      spread: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0 };
  }
  glEl.addEventListener('wheel', e => { e.preventDefault(); P.mmAcross = clamp(P.mmAcross * Math.exp(e.deltaY * 0.0012), 300, 40000); P.scaleFrom = null; apply(); }, { passive: false });

  // ── Measure: set the scale from something of known length in the photo ──
  let measuring = false;
  const hA = $('#rm-ha'), hB = $('#rm-hb'), line = $('#rm-mline');
  const H = { a: [0.3, 0.8], b: [0.7, 0.8] };
  function drawMeasure() {
    const w = glEl.clientWidth, h = glEl.clientHeight;
    hA.style.left = H.a[0] * w + 'px'; hA.style.top = H.a[1] * h + 'px';
    hB.style.left = H.b[0] * w + 'px'; hB.style.top = H.b[1] * h + 'px';
    line.setAttribute('x1', H.a[0] * w); line.setAttribute('y1', H.a[1] * h); line.setAttribute('x2', H.b[0] * w); line.setAttribute('y2', H.b[1] * h);
  }
  function startMeasure() {
    measuring = true; $('#rm-measure').hidden = false; $('#rm-measure-panel').hidden = false; $('#rm-measure-open').hidden = true;
    H.a = [Math.max(0.05, P.bx - 0.2), P.by]; H.b = [Math.min(0.95, P.bx + 0.2), P.by];
    drawMeasure(); $('#rm-ref').focus({ preventScroll: true });
  }
  function endMeasure(applyIt) {
    if (applyIt) {
      const mm = +$('#rm-ref').value;
      if (!(mm > 50)) { $('#rm-ref').focus(); return; }
      const w = glEl.clientWidth, h = glEl.clientHeight;
      const px = Math.hypot((H.b[0] - H.a[0]) * w, (H.b[1] - H.a[1]) * h);
      P.mmAcross = clamp(w / (px / mm), 300, 40000);
      P.scaleFrom = mm;
      // Stand the piece where the reference was measured, at the same depth.
      P.bx = (H.a[0] + H.b[0]) / 2; P.by = Math.max(H.a[1], H.b[1]);
      apply(); store();
    }
    measuring = false; $('#rm-measure').hidden = true; $('#rm-measure-panel').hidden = true; $('#rm-measure-open').hidden = false;
  }
  for (const [el, k] of [[hA, 'a'], [hB, 'b']]) {
    el.addEventListener('pointerdown', e => { e.stopPropagation(); el.setPointerCapture(e.pointerId); el.dataset.drag = '1'; });
    el.addEventListener('pointermove', e => {
      if (!el.dataset.drag) return;
      const r = glEl.getBoundingClientRect();
      H[k] = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
      drawMeasure();
    });
    el.addEventListener('pointerup', () => { delete el.dataset.drag; });
  }
  $('#rm-measure-open').addEventListener('click', startMeasure);
  $('#rm-measure-apply').addEventListener('click', () => endMeasure(true));
  $('#rm-measure-cancel').addEventListener('click', () => endMeasure(false));

  // ── Images: composite of the photo and the piece, rendered at the photo's resolution ──
  async function composite(maxW = photo.w, caption = true) {
    const k = Math.min(1, maxW / photo.w), W = Math.round(photo.w * k), Hh = Math.round(photo.h * k);
    const c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const g = c.getContext('2d');
    const img = new Image(); img.src = photo.src; await img.decode();
    g.drawImage(img, 0, 0, W, Hh);
    const r = app.renderer, keep = { pr: r.getPixelRatio(), size: r.getSize(new THREE.Vector2()) };
    r.setPixelRatio(1); r.setSize(W, Hh, false);
    setCamera(cam, W, Hh);
    r.render(app.scene, cam);
    g.drawImage(r.domElement, 0, 0, W, Hh);
    r.setPixelRatio(keep.pr); r.setSize(keep.size.x, keep.size.y, false);
    apply();
    if (caption) {
      const band = Math.round(Hh * 0.085), fs = Math.max(12, Math.round(band * 0.26));
      g.fillStyle = 'rgba(247,243,236,0.92)'; g.fillRect(0, Hh - band, W, band);
      g.fillStyle = '#2c2a26'; g.textBaseline = 'middle';
      g.font = `400 ${Math.round(fs * 1.25)}px "Cormorant Garamond", serif`; g.textAlign = 'left';
      g.fillText('PRIME PIECE', Math.round(band * 0.5), Hh - band / 2);
      g.font = `400 ${fs}px "Inter Tight", sans-serif`; g.textAlign = 'right';
      const s = app.size();
      g.fillText(`${app.piece().name} · ${app.stone().name} · ${s.label} mm${P.scaleFrom ? '' : ' · scale approximate'}`, W - Math.round(band * 0.5), Hh - band / 2);
    }
    return c;
  }
  async function saveImage() {
    const c = await composite(), blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
    const name = `prime-piece-in-my-space-${app.designNumber().toLowerCase()}.jpg`, file = new File([blob], name, { type: 'image/jpeg' });
    if (app.isPhone() && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'My piece in my space — Prime Piece' }); } catch (_) {}
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      app.toast('Image saved');
    }
  }
  async function share() {
    const c = await composite(1400), blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.88));
    const file = new File([blob], 'prime-piece-in-my-space.jpg', { type: 'image/jpeg' });
    const text = `My ${app.piece().name.toLowerCase()} in ${app.stone().name}: ${app.designUrl()}`;
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return; } catch (_) { return; } }
    // No file sharing here: save the picture and copy the design link (the link can't carry the photo).
    await saveImage();
    try { await navigator.clipboard.writeText(app.designUrl()); app.toast('Image saved, and your design link copied'); } catch (_) {}
  }

  // ── Compare: snapshots of different designs in the same room ──
  async function addSnapshot() {
    if (snapshots.length >= 4) snapshots.shift();
    const c = await composite(900, false);
    snapshots.push({ src: c.toDataURL('image/jpeg', 0.82), label: `${app.stone().name}`, sub: `${app.shortName(app.state.piece)} · ${app.size().label} mm`, params: app.designParams().toString(), P: { ...P } });
    renderThumbs();
    app.toast(snapshots.length > 1 ? 'Added. Open Compare to see them side by side.' : 'Added. Change the stone or piece, then add another.');
  }
  function renderThumbs() {
    $('#rm-thumbs').innerHTML = snapshots.map((s, i) => `<button type="button" class="rm-thumb" data-snap="${i}" title="${app.escHtml(s.label)}"><img src="${s.src}" alt=""><span>${app.escHtml(s.label)}</span></button>`).join('');
    $('#rm-compare-open').disabled = snapshots.length < 2;
  }
  function openCompare() {
    $('#rm-grid').innerHTML = snapshots.map((s, i) => `
      <figure class="rm-cell"><img src="${s.src}" alt="${app.escHtml(s.label)} in your space">
        <figcaption><strong>${app.escHtml(s.label)}</strong><span>${app.escHtml(s.sub)}</span>
        <button type="button" class="text-link" data-use="${i}">Use this design</button></figcaption></figure>`).join('');
    $('#rm-grid').dataset.n = snapshots.length;
    $('#rm-compare').hidden = false;
  }
  async function useSnapshot(i) {
    const s = snapshots[i]; if (!s) return;
    $('#rm-compare').hidden = true;
    await app.applyDesign(s.params);
    P = { ...s.P }; apply(); store();
  }
  $('#rm-thumbs').addEventListener('click', e => { const b = e.target.closest('[data-snap]'); if (b) useSnapshot(+b.dataset.snap); });
  $('#rm-grid').addEventListener('click', e => { const b = e.target.closest('[data-use]'); if (b) useSnapshot(+b.dataset.use); });
  $('#rm-compare-open').addEventListener('click', openCompare);
  $('#rm-compare-close').addEventListener('click', () => { $('#rm-compare').hidden = true; });
  $('#rm-add').addEventListener('click', addSnapshot);
  $('#rm-save').addEventListener('click', saveImage);
  $('#rm-share').addEventListener('click', share);

  // ── Photo choose / change / remove ──
  async function onFile(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    $('#rm-status').textContent = 'Preparing your photo…';
    try {
      photo = await readPhoto(f);
      P = defaultPlacement();
      snapshots.length = 0; renderThumbs();
      store();
      $('#rm-status').textContent = '';
      startEditor();
    } catch (_) { $('#rm-status').textContent = "That photo couldn't be opened. Try a JPEG or PNG."; }
  }
  $('#rm-file').addEventListener('change', onFile);
  $('#rm-file2').addEventListener('change', onFile);
  $('#rm-reset').addEventListener('click', () => { P = defaultPlacement(); apply(); store(); });
  $('#rm-forget').addEventListener('click', () => {
    photo = null; P = null; snapshots.length = 0; renderThumbs();
    try { localStorage.removeItem(KEY); } catch (_) {}
    if (session?.unmount) { app.setCamera(null); session.unmount(); session.unmount = null; app.setMode('studio'); }
    showEmpty();
  });

  $('#room-open').addEventListener('click', open);
  $('#rm-close').addEventListener('click', close);
  $('#rm-done').addEventListener('click', close);
  new ResizeObserver(() => { if (session?.unmount) layoutLayer(); }).observe(stageEl);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && session && !document.querySelector('dialog[open]')) { if (!$('#rm-compare').hidden) $('#rm-compare').hidden = true; else close(); } });
  return { open, close, get active() { return !!session; } };
}
