// Prime Piece Design Studio — 3D viewer, slab placement and request flow.
// Product and slab data live in studio/config.js; the physical cutting layout in layout.js.
// Feature modules (vein match, reveal, room) receive the shared `app` object built at the end.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { detectTier, TIER_SETTINGS, studioEnvironment, stoneMaterialParams, deriveSurfaceMaps, ContactShadow } from './render.js';
import { mitredBox, sideTableStone, sideTableFrame, basinProfile, basinRho, BASIN } from './geometry.js';
import { SAMPLE_SLABS, TIERS, STONES, PIECES, PIECE_ORDER, PICK_TYPES } from './config.js';
import { initVein } from './vein.js';
import { initReveal } from './reveal.js';
import { initRoom } from './room.js';
import { KERF, MATCH_STYLES, cutLayout, boxSurfaceToLayout, toSlab, layoutExtents, partBounds, fits, cutList } from './layout.js';

const $ = sel => document.querySelector(sel);
const fmt = n => '$' + Math.round(n).toLocaleString('en-NZ');
const round10 = n => Math.round(n / 10) * 10;
const DEG = Math.PI / 180;
const ROTS = [0, 90, 180, 270];
const escHtml = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ───────────────────────── State ─────────────────────────
// Everything that defines a design. It's mirrored to the URL (share links) and to this
// browser's storage, so a customer never loses their design between features or visits.
const state = { piece: 'coffee', size: 1, stone: STONES[0].id, cx: 0, cy: 0, rot: 0, style: 'cross' };
const stoneById = id => STONES.find(s => s.id === id) || STONES[0];
const piece = () => PIECES[state.piece];
const size = () => piece().sizes[state.size] || piece().sizes[0];
const stone = () => stoneById(state.stone);

// ───────────────────────── Cutting layout on the slab ─────────────────────────
const styleOptions = () => piece().shape === 'box' ? (piece().matching || ['cross', 'band']) : [cutLayout(piece(), size()).style];
const layout = (style = state.style) => cutLayout(piece(), size(), style);
let feasible = true; // false when this slab can't physically yield the whole piece at this size

function styleFits(style) { return ROTS.some(r => fits(layout(style), r, stone())); }

// Pick a matching style and rotation the slab can actually yield, keeping the customer's
// choices where possible.
function resolveLayout() {
  const opts = styleOptions();
  if (!opts.includes(state.style)) state.style = opts[0];
  if (!styleFits(state.style)) state.style = opts.find(styleFits) || state.style;
  const L = layout();
  feasible = ROTS.some(r => fits(L, r, stone()));
  if (feasible && !fits(L, state.rot, stone())) state.rot = ROTS.find(r => fits(L, r, stone()));
}

// Keep the whole layout on the slab. If the slab is too small for the piece, keep the top on it.
function clampCentre(cx, cy, rot = state.rot) {
  const st = stone(), L = layout();
  const e = feasible ? layoutExtents(L, rot) : layoutExtents({ parts: [L.parts[0]] }, rot);
  const lo = (a, b, v) => a > b ? (a + b) / 2 : Math.min(Math.max(v, a), b);
  return [lo(-e.x0, st.w - e.x1, cx), lo(-e.y0, st.h - e.y1, cy)];
}

function overlapsReserved(cx, cy, rot = state.rot) {
  const res = stone().reserved || [];
  if (!res.length) return false;
  return layout().parts.some(p => {
    const b = partBounds(p, cx, cy, rot);
    return res.some(r => b.x1 > r.x && b.x0 < r.x + r.w && b.y1 > r.y && b.y0 < r.y + r.h);
  });
}

// Find a valid spot: keep the current one if it's free, otherwise the nearest free one.
function settlePlacement(preferRandom = false) {
  resolveLayout();
  const st = stone();
  let [cx, cy] = clampCentre(state.cx, state.cy);
  if (!preferRandom && !overlapsReserved(cx, cy)) { state.cx = cx; state.cy = cy; return true; }
  const cands = [];
  for (let i = 0; i <= 16; i++) for (let j = 0; j <= 16; j++) {
    const [x, y] = clampCentre(st.w * i / 16, st.h * j / 16);
    if (!overlapsReserved(x, y)) cands.push([x, y]);
  }
  if (!cands.length) return false;
  const pick = preferRandom ? cands[Math.floor(Math.random() * cands.length)]
    : cands.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))[0];
  [state.cx, state.cy] = pick;
  return true;
}

// ───────────────────────── Renderer (with a fallback for devices without WebGL) ─────────────────────────
const viewer = $('#viewer');
function makeRenderer() {
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    if (!r.getContext()) throw new Error('no context');
    return r;
  } catch (_) { return null; }
}
let renderer = makeRenderer();
const HAS_GL = !!renderer;
if (!HAS_GL) {
  // No 3D here: keep everything else (slab, cut, sizes, price, request) working.
  renderer = { domElement: document.createElement('canvas'), setPixelRatio() {}, setSize() {}, render() {}, setAnimationLoop() {},
    getPixelRatio: () => 1, capabilities: { getMaxAnisotropy: () => 1 }, shadowMap: {} };
  document.documentElement.classList.add('no-gl');
}
// Quality: lighter on phones, more detail on desktop; the reveal and saved images go further.
const TIER = detectTier(), TS = TIER_SETTINGS[TIER];
document.documentElement.dataset.tier = TIER;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, TS.pixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
// PBR Neutral tone mapping keeps the stone's hue and saturation true to the slab photo.
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.32;
renderer.shadowMap.enabled = true;
// Variance shadows can be blurred, giving the soft-edged shadow of a large studio light.
renderer.shadowMap.type = THREE.VSMShadowMap;
// Shadows only change when the piece or the light does, not when the camera moves, so they're
// re-rendered on demand rather than every frame (a large saving on phones).
renderer.shadowMap.autoUpdate = false;
const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; };
viewer.prepend(renderer.domElement);

const scene = new THREE.Scene();
// What polished stone reflects: a photo studio of large soft lights (render.js).
if (HAS_GL) scene.environment = studioEnvironment(renderer);

const camera = new THREE.PerspectiveCamera(32, 1, 10, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = 88 * DEG;
controls.minPolarAngle = 0;
controls.enablePan = false;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.6;
controls.addEventListener('start', () => { controls.autoRotate = false; leaveTopView(); });

// Key light matches the big front-left softbox in the environment; it supplies the soft cast
// shadow. Most of the light on the stone comes from the environment itself (image-based).
const key = new THREE.DirectionalLight(0xfff4e6, 0.9);
key.castShadow = true;
key.shadow.mapSize.set(TS.shadowMap, TS.shadowMap);
key.shadow.radius = 22;
key.shadow.blurSamples = 24;
key.shadow.bias = -0.0006;
const fill = new THREE.DirectionalLight(0xf1f0ff, 0.18);
const hemi = new THREE.HemisphereLight(0xfffaf2, 0xcfc4b4, 0.12);
scene.add(key, key.target, fill, hemi);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), new THREE.ShadowMaterial({ opacity: 0.035 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const loader = new THREE.TextureLoader();
const texCache = new Map();
function slabTexture(st) {
  if (!texCache.has(st.id)) {
    texCache.set(st.id, new Promise((res, rej) => loader.load(st.img, t => {
      t.colorSpace = THREE.SRGBColorSpace;
      // Clamp, never repeat or mirror: every texel on the piece is real stone from this slab.
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      res(t);
    }, undefined, rej)));
  }
  return texCache.get(st.id);
}

// ── Stone material ──
// Colour and veining come only from the slab photograph (map). How light meets the surface is set
// per kind of stone (render.js STONE_LOOKS) and refined by roughness/bump maps derived from the
// same photograph, so the polish varies where the stone does. Join lines are vertex colours.
const stoneMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true });
const surfaceCache = new Map();
let inTopView = false;
function applyFinish() {
  const st = stone(), p = stoneMaterialParams(st), maps = surfaceCache.get(st.id);
  stoneMat.roughnessMap = maps ? maps.roughnessMap : null;
  stoneMat.bumpMap = maps ? maps.bumpMap : null;
  // Derived roughness maps are stored around mid-grey (= ×1), so the base value is doubled.
  stoneMat.roughness = maps ? p.roughness * 2 : p.roughness;
  stoneMat.ior = p.ior; stoneMat.specularIntensity = p.specularIntensity; stoneMat.bumpScale = p.bumpScale;
  stoneMat.clearcoat = 0; stoneMat.envMapIntensity = p.envMapIntensity;
  // Looking straight down, the overhead softbox would mirror across the whole top; soften it so
  // the veining reads, as a photographer would with a polarising filter.
  if (inTopView) { stoneMat.envMapIntensity = 0.35; stoneMat.roughness = Math.max(stoneMat.roughness, maps ? 0.8 : 0.4); }
  stoneMat.needsUpdate = true;
}
function leaveTopView() { if (inTopView) { inTopView = false; applyFinish(); } }
// Build the photo-derived surface maps once per stone, off the critical path.
async function ensureSurface(st) {
  if (!HAS_GL || surfaceCache.has(st.id)) return;
  surfaceCache.set(st.id, null);
  const img = slabImage(st);
  try { await img.decode(); } catch (_) { surfaceCache.delete(st.id); return; }
  await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 600 }));
  surfaceCache.set(st.id, deriveSurfaceMaps(img, TS.surfaceMap, stoneMaterialParams(st).look));
  if (state.stone === st.id) applyFinish();
}

// Powder-coated steel (side table frames): a satin paint finish, not bare metal.
const steelMat = new THREE.MeshPhysicalMaterial({ color: 0x151413, roughness: 0.48, metalness: 0.15, clearcoat: 0.25, clearcoatRoughness: 0.45 });
const holeMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.7, metalness: 0.3 });
const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xd9dadc, metalness: 1, roughness: 0.12 });

// Shadow shaped by the piece's real footprint (render.js).
const contact = HAS_GL ? new ContactShadow(renderer, scene, TS.contact) : null;
function updateContact() {
  if (!contact || !model) return;
  const b = new THREE.Box3().setFromObject(model.group), sz = b.getSize(new THREE.Vector3());
  const span = Math.max(sz.x, sz.z) * 1.45 + 160;
  contact.update(model.group, { width: span, depth: span, height: Math.min(sz.y, 420), darkness: 1.15, blur: model.dims.kind === 'box' ? 3.4 : 2.6, opacity: 0.9 });
}

let model = null;           // { group, stone: [meshes], dims }
let stoneMeshes = [];       // meshes whose UVs follow the slab placement

// Give a geometry a 'slabLocal' attribute: for each vertex, where it comes from in the cutting
// layout (mm). UVs are then that point run through the placement onto the slab photo.
function withSlabLocal(geo, fn) {
  const pos = geo.attributes.position, nrm = geo.attributes.normal, n = pos.count;
  const local = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [lx, ly] = fn(pos.getX(i), pos.getY(i), pos.getZ(i), nrm ? [nrm.getX(i), nrm.getY(i), nrm.getZ(i)] : null, i);
    local[i * 2] = lx; local[i * 2 + 1] = ly;
  }
  geo.setAttribute('slabLocal', new THREE.BufferAttribute(local, 2));
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!geo.attributes.color) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return geo;
}

// Plinths: mitred panels with a small arris and a visible join line (geometry.js). Each face
// samples the slab through its own part of the cutting layout, so the veins meet across a mitre
// only where the two parts really were neighbours on the slab.
const ARRIS = 1.5;
function buildBox(s) {
  const { L, W, H } = s, style = state.style;
  const geo = mitredBox(L, W, H, ARRIS, (face, x, up, z) => boxSurfaceToLayout(style, L, W, H, x, up, z, face));
  const mesh = new THREE.Mesh(geo, stoneMat);
  const g = new THREE.Group();
  g.add(mesh);
  return { group: g, stone: [mesh], dims: { kind: 'box', L, W, H } };
}

function buildSide(s) {
  const R = s.D / 2, H = s.H, T = s.T;
  const frame = sideTableFrame(R, H, T, TS.segments, steelMat);
  const top = new THREE.Mesh(withSlabLocal(sideTableStone(R, T, TS.segments), (x, y, z) => [x, z]), stoneMat);
  top.position.y = frame.stoneBottom;
  top.userData.part = 'top';
  frame.group.add(top);
  return { group: frame.group, stone: [top], dims: { kind: 'round', D: s.D, H } };
}

// Basins are turned from a solid block whose top face is the area chosen on the slab. The rim
// shows that face exactly; the carved surfaces are indicative (a photo can't show inside a block)
// and draw on the same face, within the block (geometry.js basinRho).
function buildBasin(s) {
  const prof = basinProfile(s.D, s.H), rho = basinRho(prof), np = prof.points.length;
  const geo = new THREE.LatheGeometry(prof.points.map(p => new THREE.Vector2(p.r, p.y)), TS.segments);
  withSlabLocal(geo, (x, y, z, n, i) => {
    const r = Math.hypot(x, z), p = rho[i % np];
    return r < 1e-6 ? [0, 0] : [x / r * p, z / r * p];
  });
  const bowl = new THREE.Mesh(geo, stoneMat);
  // A polished chrome waste, seen down the opening (as when installed).
  const waste = new THREE.Mesh(new THREE.CylinderGeometry(BASIN.drain - 0.5, BASIN.drain - 0.5, 2, 48), chromeMat);
  waste.position.y = BASIN.floor - 6;
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(BASIN.drain - 0.6, BASIN.drain - 0.6, BASIN.floor - 6, 48, 1, true), holeMat);
  bore.material = holeMat.clone(); bore.material.side = THREE.BackSide; bore.position.y = (BASIN.floor - 6) / 2;
  const g = new THREE.Group();
  g.add(bowl, waste, bore);
  return { group: g, stone: [bowl], dims: { kind: 'round', D: s.D, H: s.H } };
}

function buildModel() {
  if (model) { scene.remove(model.group); model.group.traverse(o => o.geometry && o.geometry.dispose()); }
  const p = piece(), s = size();
  model = p.shape === 'box' ? buildBox(s) : p.shape === 'side' ? buildSide(s) : buildBasin(s);
  model.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
  stoneMeshes = model.stone;
  scene.add(model.group);
  refreshShadows();
  applyPlacement();
  if (mode === 'studio') frameCamera();
  buildDims();
  updateContact();
  emit('model');
}

// Placement transform: layout mm → slab mm → texture UV. Shared with the vein-match rig.
function placeUV(mesh) {
  const st = stone(), loc = mesh.geometry.attributes.slabLocal, uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < loc.count; i++) {
    const [sx, sy] = toSlab(state.cx, state.cy, state.rot, loc.getX(i), loc.getY(i));
    uv.setXY(i, sx / st.w, 1 - sy / st.h);
  }
  uv.needsUpdate = true;
}
function applyPlacement() { stoneMeshes.forEach(placeUV); emit('placement'); }

function frameCamera() {
  leaveTopView();
  const box = new THREE.Box3().setFromObject(model.group);
  const r = box.getBoundingSphere(new THREE.Sphere()).radius;
  const aspect = Math.max(camera.aspect, 0.6), narrow = viewer.clientWidth < 700;
  const dist = r / Math.sin((camera.fov * DEG) / 2) / Math.min(1, aspect) * (narrow ? 1.12 : 1.22);
  // Aim a little above the middle so the piece sits low in the frame, clear of the title.
  controls.target.set(0, box.max.y * 0.5 + r * (narrow ? 0.22 : 0.18), 0);
  const dir = new THREE.Vector3(0.75, 0.62, 1).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  controls.minDistance = dist * 0.45; controls.maxDistance = dist * 2.2;
  camera.near = dist / 50; camera.far = dist * 20; camera.updateProjectionMatrix();
  setLightsFor(r);
  controls.update();
}
function setLightsFor(r) {
  key.position.set(-r * 1.5, r * 4.6, r * 1.7); // high and large, like an overhead softbox: short, soft shadows
  fill.position.set(r * 3, r * 1.4, r * 1.6);
  key.shadow.normalBias = r * 0.006; // keeps the eased edges free of shadow speckle
  const sc = key.shadow.camera; sc.left = sc.bottom = -r * 2.5; sc.right = sc.top = r * 2.5; sc.near = r * 0.3; sc.far = r * 12; sc.updateProjectionMatrix();
  refreshShadows();
}

// ───────────────────────── Dimension lines ─────────────────────────
const dimGroup = new THREE.Group();
scene.add(dimGroup);
const dimLabels = $('#dim-labels');
let dims = [];
let showDims = false;
const dimMat = new THREE.LineBasicMaterial({ color: 0x2c2a26, transparent: true, opacity: 0.7, depthTest: false });

function buildDims() {
  dimGroup.clear(); dimLabels.innerHTML = ''; dims = [];
  const d = model.dims, off = 40;
  const add = (a, b, text, tick) => {
    const ta = a.clone().add(tick), tb = b.clone().add(tick);
    const geo = new THREE.BufferGeometry().setFromPoints([ta, a, b, tb, b.clone().sub(tick), a.clone().sub(tick), a]);
    const line = new THREE.Line(geo, dimMat); line.renderOrder = 10; dimGroup.add(line);
    const el = document.createElement('div'); el.className = 'dim-label'; el.textContent = text; dimLabels.appendChild(el);
    dims.push({ el, at: a.clone().add(b).multiplyScalar(0.5) });
  };
  const t = n => n.clone().multiplyScalar(12);
  if (d.kind === 'box') {
    const { L, W, H } = d;
    add(new THREE.Vector3(-L / 2, 0, W / 2 + off), new THREE.Vector3(L / 2, 0, W / 2 + off), `${L} mm`, t(new THREE.Vector3(0, 0, 1)));
    add(new THREE.Vector3(L / 2 + off, 0, W / 2), new THREE.Vector3(L / 2 + off, 0, -W / 2), `${W} mm`, t(new THREE.Vector3(1, 0, 0)));
    add(new THREE.Vector3(-L / 2 - off, 0, W / 2), new THREE.Vector3(-L / 2 - off, H, W / 2), `${H} mm`, t(new THREE.Vector3(1, 0, 0)));
  } else {
    const R = d.D / 2;
    add(new THREE.Vector3(-R, d.H + off, 0), new THREE.Vector3(R, d.H + off, 0), `Ø ${d.D} mm`, t(new THREE.Vector3(0, 1, 0)));
    add(new THREE.Vector3(R + off, 0, 0), new THREE.Vector3(R + off, d.H, 0), `${d.H} mm`, t(new THREE.Vector3(1, 0, 0)));
  }
  syncDims();
}
function syncDims() { const on = showDims && mode === 'studio'; dimGroup.visible = on; dimLabels.hidden = !on; }

function placeDimLabels() {
  if (!dimGroup.visible) return;
  const w = viewer.clientWidth, h = viewer.clientHeight, v = new THREE.Vector3();
  for (const d of dims) {
    v.copy(d.at).project(camera);
    d.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
  }
}

// ───────────────────────── Modes, render loop and canvas hosting ─────────────────────────
// One renderer, one scene. Features take over the canvas (and optionally the camera) and give
// it back; the design itself is never touched by switching.
let mode = 'studio';            // 'studio' | 'vein' | 'reveal' | 'room'
let host = viewer;              // element the canvas currently lives in
let activeCamera = camera;
const frameHooks = new Set();
const listeners = {};
const on = (ev, fn) => (listeners[ev] ||= new Set()).add(fn);
function emit(ev, ...a) { (listeners[ev] || []).forEach(fn => fn(...a)); }

function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  if (activeCamera === camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  emit('resize', w, h);
}
new ResizeObserver(() => { if (host !== viewer) return; resize(); if (model && mode === 'studio') frameCamera(); }).observe(viewer);

function mountCanvas(el) {
  host = el; el.appendChild(renderer.domElement);
  resize();
  const ro = new ResizeObserver(() => { if (host === el) resize(); });
  ro.observe(el);
  return () => { ro.disconnect(); host = viewer; viewer.prepend(renderer.domElement); resize(); };
}
function setMode(m) {
  mode = m;
  document.body.dataset.mode = m;
  controls.enabled = m === 'studio' || m === 'reveal' || m === 'vein-done';
  if (contact) contact.group.visible = m !== 'vein';
  syncDims();
}

let last = performance.now();
renderer.setAnimationLoop(now => {
  // Real time (capped only for tab switches), so animations finish on schedule on slower devices.
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  stepFly();
  frameHooks.forEach(fn => fn(dt, now));
  if (activeCamera === camera) controls.update();
  renderer.render(scene, activeCamera);
  placeDimLabels();
});

// ───────────────────────── Slab placement canvas ─────────────────────────
const slabCanvas = $('#slab-canvas');
const slabCtx = slabCanvas.getContext('2d');
const slabImgs = new Map();
function slabImage(st) {
  if (!slabImgs.has(st.id)) {
    const img = new Image(); img.src = st.img;
    img.decode().then(() => { drawSlab(); emit('slabimage', st.id); }, () => {});
    slabImgs.set(st.id, img);
  }
  return slabImgs.get(st.id);
}

let slabView = { scale: 1 };
// Draws the slab with the cutting layout on it. Also used for James's email and saved images.
function drawSlab(ctx = slabCtx, canvas = slabCanvas, cssW = slabCanvas.clientWidth, dpr = Math.min(window.devicePixelRatio, 2), opts = {}) {
  const st = stone(), img = slabImage(st);
  if (!cssW) return;
  const scale = cssW / st.w, cssH = Math.round(st.h * scale);
  if (canvas === slabCanvas) {
    slabView = { scale };
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr); canvas.style.height = cssH + 'px';
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.save();
  ctx.scale(scale, scale); // slab millimetres from here on
  const drawPhoto = () => { if (img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, st.w, st.h); else { ctx.fillStyle = '#ddd5c8'; ctx.fillRect(0, 0, st.w, st.h); } };
  drawPhoto();
  ctx.fillStyle = 'rgba(20,18,15,0.52)'; ctx.fillRect(0, 0, st.w, st.h);
  for (const r of st.reserved || []) {
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.fillStyle = 'rgba(20,18,15,0.45)'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.2 / scale;
    for (let k = -r.h; k < r.w; k += 12 / scale) { ctx.beginPath(); ctx.moveTo(r.x + k, r.y); ctx.lineTo(r.x + k + r.h, r.y + r.h); ctx.stroke(); }
    ctx.restore();
  }
  const L = layout();
  const pathOf = p => {
    const path = new Path2D(), [x0, y0, x1, y1] = p.rect;
    if (p.circle) path.arc(0, 0, (x1 - x0) / 2, 0, Math.PI * 2); else path.rect(x0, y0, x1 - x0, y1 - y0);
    return path;
  };
  // Reveal the real stone inside every part, then outline: top solid, sides dashed.
  for (const p of L.parts) {
    ctx.save();
    ctx.translate(state.cx, state.cy); ctx.rotate(state.rot * DEG); ctx.clip(pathOf(p));
    ctx.rotate(-state.rot * DEG); ctx.translate(-state.cx, -state.cy);
    ctx.globalAlpha = p.id === 'top' ? 1 : 0.82; drawPhoto(); ctx.restore();
  }
  ctx.save();
  ctx.translate(state.cx, state.cy); ctx.rotate(state.rot * DEG);
  for (const p of L.parts) {
    const top = p.id === 'top';
    ctx.lineWidth = (top ? 2 : 1.3) / scale;
    ctx.strokeStyle = top ? '#fff' : 'rgba(255,255,255,0.85)';
    ctx.setLineDash(top ? [] : [5 / scale, 4 / scale]);
    ctx.stroke(pathOf(p));
  }
  ctx.restore();
  ctx.restore();
  // Labels, in screen pixels
  ctx.font = '600 9px "Inter Tight", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of L.parts) {
    if (p.id === 'top') continue;
    const [x0, y0, x1, y1] = p.rect;
    const [mx, my] = toSlab(state.cx, state.cy, state.rot, (x0 + x1) / 2, (y0 + y1) / 2);
    const b = partBounds(p, state.cx, state.cy, state.rot);
    if ((b.x1 - b.x0) * scale < 34 || (b.y1 - b.y0) * scale < 13) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(p.label.toUpperCase(), mx * scale, my * scale);
  }
  const sx = state.cx * scale, sy = state.cy * scale;
  ctx.font = '600 10px "Inter Tight", sans-serif';
  const label = state.piece === 'basin' ? 'YOUR BLOCK' : 'YOUR TOP';
  const tw = ctx.measureText(label).width + 16;
  if (!(canvas === slabCanvas && activePick >= 0) && !opts.noLabel) {
    ctx.fillStyle = 'rgba(20,18,15,0.62)'; roundRect(ctx, sx - tw / 2, sy - 10, tw, 20, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, sx, sy + 0.5);
  }
  for (const r of st.reserved || []) {
    ctx.font = '600 10px "Inter Tight", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText((r.label || 'Reserved').toUpperCase(), (r.x + r.w / 2) * scale, (r.y + r.h / 2) * scale);
  }
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

let drag = null;
slabCanvas.addEventListener('pointerdown', e => {
  if (EDIT_MODE) { copySpot(e); return; }
  slabCanvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, cx: state.cx, cy: state.cy };
  slabCanvas.classList.add('dragging');
  controls.autoRotate = false;
});
slabCanvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const k = 1 / slabView.scale;
  const [cx, cy] = clampCentre(drag.cx + (e.clientX - drag.x) * k, drag.cy + (e.clientY - drag.y) * k);
  if (overlapsReserved(cx, cy)) { flashSlab(); return; }
  if (cx !== state.cx || cy !== state.cy) setActivePick(-1);
  state.cx = cx; state.cy = cy;
  requestUpdate();
});
const endDrag = () => { if (!drag) return; drag = null; slabCanvas.classList.remove('dragging'); saveDesign(); };
slabCanvas.addEventListener('pointerup', endDrag);
slabCanvas.addEventListener('pointercancel', endDrag);
slabCanvas.addEventListener('keydown', e => {
  const step = e.shiftKey ? 100 : 20, mv = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (!mv) return;
  e.preventDefault();
  const [cx, cy] = clampCentre(state.cx + mv[0], state.cy + mv[1]);
  if (!overlapsReserved(cx, cy)) { state.cx = cx; state.cy = cy; setActivePick(-1); requestUpdate(); saveDesign(); }
});
let flashT;
function flashSlab() { $('#slab-note').textContent = 'That part of the slab is already reserved.'; clearTimeout(flashT); flashT = setTimeout(updateSlabNote, 1800); }
function updateSlabNote() {
  const st = stone();
  $('#slab-note').textContent = `${st.name} slab · ${st.w} × ${st.h} mm · drag to move your piece`;
}

let raf = 0;
function requestUpdate() {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; applyPlacement(); drawSlab(); });
}

$('#rotate').addEventListener('click', () => {
  const L = layout(), opts = ROTS.map((_, i) => ROTS[(ROTS.indexOf(state.rot) + i + 1) % 4]);
  const next = feasible ? opts.find(r => fits(L, r, stone())) : opts[0];
  if (next === undefined || next === state.rot) { toast('This slab only fits your piece one way round.'); return; }
  state.rot = next;
  [state.cx, state.cy] = clampCentre(state.cx, state.cy);
  if (overlapsReserved(state.cx, state.cy)) settlePlacement();
  setActivePick(-1);
  requestUpdate(); saveDesign();
});

// Vein matching style (plinths): which edges the veins run across.
function renderMatching() {
  const box = piece().shape === 'box', el = $('#matching');
  el.hidden = !box;
  const warn = $('#layout-warn');
  warn.hidden = feasible;
  if (!feasible) {
    warn.textContent = piece().shape === 'box'
      ? `This ${stone().name} slab isn't large enough to cut a fully vein-matched ${size().label} mm piece. The top is shown on the slab; choose a smaller size or a larger slab for matched sides, or ask James.`
      : `This ${stone().name} slab isn't large enough for a ${size().label} mm piece. Choose a smaller size or another slab.`;
  }
  if (!box) return;
  $('#matching-opts').innerHTML = styleOptions().map(s => {
    const ok = styleFits(s);
    return `<button type="button" class="seg" data-style="${s}" aria-pressed="${s === state.style}" ${ok ? '' : 'disabled title="Not enough stone on this slab for this layout"'}>${MATCH_STYLES[s].label}</button>`;
  }).join('');
  $('#matching-detail').textContent = MATCH_STYLES[state.style].detail;
}
$('#matching-opts').addEventListener('click', e => {
  const b = e.target.closest('[data-style]'); if (!b || b.disabled) return;
  state.style = b.dataset.style;
  settlePlacement(); buildModel(); renderMatching(); drawSlab(); saveDesign();
});

// ───────────────────────── James's picks ─────────────────────────
// James's favourite cuts on each slab (config.js). Shown as gold markers on the slab and as
// curated cards with his words; choosing one moves the cut there and updates the piece.
const picksLayer = $('#picks-layer');
let activePick = -1;
const picks = () => stone().picks || [];
const pickLabel = p => p ? (p.label || PICK_TYPES[p.type] || p.title || "James's Pick") : '';
const pickSuits = p => !p.pieces || p.pieces.includes(state.piece);
const shownPicks = () => { const all = picks().map((p, i) => [p, i]), ok = all.filter(([p]) => pickSuits(p)); return ok.length ? ok : all; };

function renderPicks() {
  const st = stone(), shown = shownPicks();
  picksLayer.innerHTML = shown.map(([p, i]) => `
    <button type="button" class="pick" data-pick="${i}" aria-pressed="${i === activePick}"
      style="left:${(p.x / st.w * 100).toFixed(2)}%;top:${(p.y / st.h * 100).toFixed(2)}%"
      aria-label="${escHtml(pickLabel(p))}"><span aria-hidden="true">★</span></button>`).join('');
  $('#jp').hidden = !shown.length;
  $('#surprise').hidden = !!shown.length;
  $('#jp-cards').innerHTML = shown.map(([p, i]) => `
    <button type="button" class="jp-card" role="listitem" data-pick="${i}" aria-pressed="${i === activePick}">
      <canvas width="472" height="208" aria-hidden="true"></canvas>
      <div class="jp-body">
        <div class="jp-label"><span aria-hidden="true">★</span>${escHtml(pickLabel(p))}</div>
        <p class="jp-quote">“${escHtml(p.quote || p.note || '')}”</p>
        <div class="jp-sign">James</div>
      </div>
    </button>`).join('');
  drawPickThumbs();
}
// Each card shows the actual stone at that pick: the top's footprint cut from the slab photo.
function drawPickThumbs() {
  const st = stone(), img = slabImage(st);
  if (!img.complete || !img.naturalWidth) return;
  const top = layout().parts[0].rect, span = Math.max(top[2] - top[0], top[3] - top[1]) * 1.15;
  const kx = img.naturalWidth / st.w, ky = img.naturalHeight / st.h;
  $('#jp-cards').querySelectorAll('.jp-card').forEach(card => {
    const p = picks()[+card.dataset.pick], c = card.querySelector('canvas'), g = c.getContext('2d');
    const w = Math.min(span * 2.27, st.w), h = Math.min(w / 2.27, st.h);
    const x = Math.min(Math.max(p.x - w / 2, 0), st.w - w), y = Math.min(Math.max(p.y - h / 2, 0), st.h - h);
    g.drawImage(img, x * kx, y * ky, w * kx, h * ky, 0, 0, c.width, c.height);
  });
}
on('slabimage', id => { if (id === state.stone) drawPickThumbs(); });

function setActivePick(i) {
  if (i === activePick) return;
  activePick = i;
  const p = picks()[i];
  document.querySelectorAll('#picks-layer [data-pick], #jp-cards [data-pick]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.pick === i));
  const badge = $('#pick-badge');
  badge.hidden = !p;
  if (p) badge.textContent = `★ ${pickLabel(p)}`;
  emit('pick', i);
}
function choosePick(i) {
  const p = picks()[i];
  if (!p) return;
  if (p.style && styleOptions().includes(p.style) && styleFits(p.style) && p.style !== state.style) { state.style = p.style; buildModel(); renderMatching(); }
  resolveLayout();
  const rot = ROTS.includes(p.rot) ? p.rot : state.rot;
  if (!feasible || fits(layout(), rot, stone())) state.rot = rot;
  [state.cx, state.cy] = clampCentre(p.x, p.y);
  if (overlapsReserved(state.cx, state.cy)) settlePlacement();
  controls.autoRotate = false;
  setActivePick(-1); setActivePick(i);
  requestUpdate(); saveDesign();
}
picksLayer.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) choosePick(+b.dataset.pick); });
$('#jp-cards').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) choosePick(+b.dataset.pick); });
$('#surprise').addEventListener('click', () => {
  state.rot = ROTS[Math.floor(Math.random() * 4)];
  settlePlacement(true); setActivePick(-1); requestUpdate(); saveDesign();
});

// design.html?edit=1 — click the slab to copy a spot's coordinates for config.js.
const EDIT_MODE = new URLSearchParams(location.search).has('edit');
function copySpot(e) {
  const r = slabCanvas.getBoundingClientRect(), k = 1 / slabView.scale;
  const x = Math.round((e.clientX - r.left) * k), y = Math.round((e.clientY - r.top) * k);
  const line = `{ x: ${x}, y: ${y}, type: 'favourite', quote: '' },`;
  navigator.clipboard?.writeText(line).catch(() => {});
  toast(`${stone().name}: x ${x}, y ${y} mm (copied)`);
}

// ───────────────────────── Panel UI ─────────────────────────
const ICONS = {
  coffee: '<path d="M4 15.5 16 21l12-5.5L16 10z"/><path d="M4 15.5v3L16 24l12-5.5v-3M16 21v3"/>',
  plinth: '<path d="M11 6.5 16 4.5l5 2v19l-5 2-5-2z"/><path d="M11 6.5 16 8.5l5-2M16 8.5v19"/>',
  side: '<ellipse cx="16" cy="9" rx="10" ry="3"/><path d="M8 11v15M24 11v15M16 12v14M9.5 21.5h13"/>',
  basin: '<ellipse cx="16" cy="12" rx="11" ry="3.5"/><path d="M5 12c0 7 4.5 10.5 11 10.5S27 19 27 12"/><ellipse cx="16" cy="12.6" rx="7.5" ry="1.8"/>',
};
const shortName = id => PIECES[id].name.replace('Coffee Table Plinth', 'Coffee plinth').replace('Pedestal Plinth', 'Pedestal').replace('Side Table', 'Side table').replace('Vessel Basin', 'Basin');

function renderPieces() {
  $('#pieces').innerHTML = PIECE_ORDER.map(id => `
    <button type="button" class="opt piece-opt" data-piece="${id}" aria-pressed="${id === state.piece}">
      <svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[PIECES[id].icon]}</svg>
      <span>${shortName(id)}</span>
    </button>`).join('');
}
function renderStones() {
  $('#stones').innerHTML = STONES.map(s => `
    <button type="button" class="swatch" data-stone="${s.id}" aria-pressed="${s.id === state.stone}" title="${escHtml(s.name)} — ${escHtml(s.type)}">
      <img src="${s.thumb}" alt="" width="48" height="48"><span class="tier">${TIERS[s.tier].marks}</span>
    </button>`).join('');
}
function renderSizes() {
  $('#sizes').innerHTML = piece().sizes.map((s, i) => `
    <button type="button" class="opt size-opt" data-size="${i}" aria-pressed="${i === state.size}">${s.label}</button>`).join('');
}

function price() {
  const base = size().price * TIERS[stone().tier].mult;
  return [round10(base), round10(base * 1.1)];
}

function renderText() {
  const p = piece(), st = stone(), [lo, hi] = price();
  $('#piece-name').textContent = p.name;
  $('#piece-stone').textContent = `${st.name} · ${st.type}`;
  $('#piece-blurb').textContent = p.blurb;
  $('#stone-name').textContent = st.name;
  $('#stone-type').textContent = `${st.type} · ${TIERS[st.tier].label}`;
  $('#stone-desc').textContent = st.desc;
  $('#size-note').textContent = p.shape === 'box' ? 'Length × depth × height, mm' : 'Diameter × height, mm';
  $('#place-title').textContent = p.shape === 'basin' ? 'Choose your block' : 'Place your cut';
  $('#place-copy').textContent = p.shape === 'basin'
    ? 'Your basin is carved from a solid block. Drag the circle to choose the face of stone it is cut from. The rim shows that face exactly; the carved bowl is an indication, as the stone inside a block is only revealed as James carves it.'
    : p.shape === 'box'
      ? `Drag to choose the part of the slab your piece is cut from. The top is outlined in white; the dashed pieces are the sides, laid out exactly as James cuts them, ${KERF} mm saw cut included.`
      : 'Drag to choose which part of the slab becomes your tabletop.';
  // A slab too small for the piece can't be priced as if it could be made from it.
  $('#price-label').textContent = feasible ? 'Indicative price' : 'Price';
  $('#price').textContent = feasible ? `NZD ${fmt(lo)} – ${fmt(hi).slice(1)}` : 'Custom quote';
  $('#lead').textContent = feasible ? p.lead : 'Needs a larger slab';
  $('#delivery').textContent = feasible ? p.delivery : 'James will quote it personally';
  $('#reveal-open').hidden = !feasible || !HAS_GL;
  // Without 3D there's no reveal, so the request itself becomes the main button.
  $('#quote-open').hidden = feasible && HAS_GL;
  $('#quote-open').firstChild.textContent = feasible ? 'Request this piece ' : 'Request a custom quote ';
  if (!HAS_GL) renderStaticPreview();
  $('#sample-note').hidden = !SAMPLE_SLABS;
  updateSlabNote();
  renderMatching();
  document.querySelectorAll('[data-piece]').forEach(b => b.setAttribute('aria-pressed', b.dataset.piece === state.piece));
  document.querySelectorAll('[data-stone]').forEach(b => b.setAttribute('aria-pressed', b.dataset.stone === state.stone));
  document.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.size === state.size));
}

async function setStone(id) {
  if (id !== state.stone) setActivePick(-1);
  state.stone = id;
  const st = stone();
  const before = state.style;
  settlePlacement();
  if (state.style !== before && model) buildModel();
  renderText();
  renderPicks();
  drawSlab();
  ensureSurface(st);
  const tex = await slabTexture(st);
  if (state.stone !== id) return;
  stoneMat.map = tex; applyFinish();
  applyPlacement();
  emit('stone');
}

function setPiece(id, keepSize) {
  state.piece = id;
  if (!keepSize) state.size = PIECES[id].defaultSize || 0;
  state.style = styleOptions()[0];
  renderSizes();
  settlePlacement();
  buildModel(); renderText(); drawSlab();
  if (activePick >= 0 && !pickSuits(picks()[activePick])) setActivePick(-1);
  renderPicks();
}
function setSize(i) {
  state.size = i;
  state.style = styleOptions().includes(state.style) ? state.style : styleOptions()[0];
  settlePlacement(); buildModel(); renderText(); drawSlab(); drawPickThumbs();
}

$('#pieces').addEventListener('click', e => { const b = e.target.closest('[data-piece]'); if (b) { setPiece(b.dataset.piece); saveDesign(); } });
$('#stones').addEventListener('click', e => { const b = e.target.closest('[data-stone]'); if (b) { setStone(b.dataset.stone); saveDesign(); } });
$('#sizes').addEventListener('click', e => { const b = e.target.closest('[data-size]'); if (b) { setSize(+b.dataset.size); saveDesign(); } });

$('#toggle-dims').addEventListener('click', e => {
  showDims = !showDims; e.currentTarget.setAttribute('aria-pressed', showDims);
  syncDims();
});
$('#reset-view').addEventListener('click', () => { frameCamera(); controls.autoRotate = true; });
// Straight down onto the top: the truest view of the veining the customer chose.
$('#top-view').addEventListener('click', () => {
  controls.autoRotate = false;
  inTopView = true; applyFinish();
  const box = new THREE.Box3().setFromObject(model.group), d = camera.position.distanceTo(controls.target);
  const t = new THREE.Vector3(0, box.max.y, 0);
  flyTo(t.clone().add(new THREE.Vector3(0, d, 0.001)), t);
});
let fly = null;
function flyTo(pos, target, speed = 0.06) { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, k: 0, speed }; }
function stepFly() {
  if (!fly) return;
  fly.k = Math.min(1, fly.k + fly.speed);
  const e = 1 - Math.pow(1 - fly.k, 3);
  camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e);
  if (fly.k >= 1) fly = null;
}

// ───────────────────────── Static preview (no WebGL) ─────────────────────────
// The customer's exact cut of the stone, presented like a sample, beside a photo of a finished
// Prime Piece of the same type (clearly an example, not their piece).
const REFERENCE_PHOTOS = {
  coffee: 'plinth-7.webp', plinth: 'plinth-ascale-viola.jpg', side: 'serpentine-storm-table.webp', basin: 'white-carrara-vessel.webp',
};
function renderStaticPreview() {
  const c = $('#sp-cut'), g = c.getContext('2d'), st = stone(), img = slabImage(st), top = layout().parts[0];
  const [x0, y0, x1, y1] = top.rect, w = x1 - x0, h = y1 - y0;
  const k = Math.min(c.width / w, c.height / h) * 0.94;
  g.clearRect(0, 0, c.width, c.height);
  g.save();
  g.translate(c.width / 2, c.height / 2); g.scale(k, k);
  g.beginPath();
  if (top.circle) g.arc(0, 0, w / 2, 0, Math.PI * 2); else g.rect(-w / 2, -h / 2, w, h);
  g.clip();
  g.rotate(-state.rot * DEG); g.translate(-state.cx, -state.cy);
  if (img.complete && img.naturalWidth) g.drawImage(img, 0, 0, st.w, st.h); else { g.fillStyle = '#ddd5c8'; g.fillRect(0, 0, st.w, st.h); }
  g.restore();
  $('#sp-cut-cap').textContent = `${st.name}, ${size().label} mm`;
  const ref = $('#sp-ref'), src = REFERENCE_PHOTOS[state.piece];
  if (ref.getAttribute('src') !== src) ref.src = src;
  ref.alt = `A finished Prime Piece ${piece().name.toLowerCase()}`;
  $('#sp-ref-cap').textContent = `A finished Prime Piece ${shortName(state.piece).toLowerCase()} · example`;
}
if (!HAS_GL) { on('placement', renderStaticPreview); on('slabimage', renderStaticPreview); }

// ───────────────────────── Design link + memory ─────────────────────────
function designParams() {
  const q = new URLSearchParams({ p: state.piece, s: state.size, st: state.stone, x: Math.round(state.cx), y: Math.round(state.cy), r: state.rot });
  if (piece().shape === 'box') q.set('m', state.style);
  if (activePick >= 0) q.set('j', activePick);
  return q;
}
function designUrl() { return `${location.origin}${location.pathname}?${designParams()}`; }
function saveDesign() {
  const u = new URL(designUrl()), cur = new URLSearchParams(location.search);
  if (cur.has('edit')) u.searchParams.set('edit', cur.get('edit'));
  history.replaceState(null, '', u);
  try { localStorage.setItem('pp_studio_design', designParams().toString()); } catch (_) {}
  emit('design');
}
function readDesign(from) {
  let q = from ? new URLSearchParams(from) : new URLSearchParams(location.search);
  if (!from && !q.has('p')) { try { const saved = localStorage.getItem('pp_studio_design'); if (saved) q = new URLSearchParams(saved); } catch (_) {} }
  if (PIECES[q.get('p')]) state.piece = q.get('p');
  state.size = q.has('s') && PIECES[state.piece].sizes[+q.get('s')] ? +q.get('s') : (PIECES[state.piece].defaultSize || 0);
  if (STONES.some(s => s.id === q.get('st'))) state.stone = q.get('st');
  const st = stone();
  state.cx = q.has('x') ? +q.get('x') : st.w / 2;
  state.cy = q.has('y') ? +q.get('y') : st.h / 2;
  state.rot = ROTS.includes(+q.get('r')) ? +q.get('r') : 0;
  state.style = styleOptions().includes(q.get('m')) ? q.get('m') : styleOptions()[0];
  return q.get('j');
}

// Restore a whole design (e.g. a compared snapshot) from its parameters.
async function applyDesign(params) {
  const j = readDesign(params);
  renderSizes();
  settlePlacement();
  buildModel();
  setActivePick(-1);
  await setStone(state.stone);
  renderPicks();
  if (j !== null && picks()[+j]) setActivePick(+j);
  drawSlab(); saveDesign();
}

// Short, stable reference for a design, e.g. "CV-7K2Q" — the same design always gets the same one.
function designNumber() {
  const s = designParams(); s.delete('j');
  let h = 2166136261;
  for (const c of s.toString()) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const initials = stone().name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return `${initials}-${(h >>> 0).toString(36).toUpperCase().slice(0, 4).padStart(4, '0')}`;
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
async function shareDesign() {
  const url = designUrl(), title = `My ${piece().name} in ${stone().name} — Prime Piece`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); } catch (_) {} return; }
  try { await navigator.clipboard.writeText(url); toast('Design link copied'); }
  catch (_) { prompt('Copy your design link:', url); }
}
$('#share').addEventListener('click', shareDesign);

// ───────────────────────── View in your room (AR) ─────────────────────────
// The exact piece on screen (shape, size, stone and cut) is exported as a real-scale glTF model
// and opened with Google's <model-viewer>: WebXR / Scene Viewer on Android, Quick Look on iPhone
// (model-viewer converts it to USDZ itself). On a computer we show a QR code to the same design.
const MODEL_VIEWER = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';
const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
const arDlg = $('#ar-dlg');
const isPhone = () => matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
let arUrl = null;

async function exportGLB() {
  leaveTopView();
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  stoneMat.map = await slabTexture(stone()); applyFinish(); applyPlacement(); // texture may still be loading
  stoneMat.map.userData.mimeType = 'image/jpeg'; // keep the file small
  const clone = model.group.clone(true), drop = [];
  clone.rotation.set(0, 0, 0); clone.position.set(0, 0, 0);
  clone.traverse(o => { if (o.userData.noExport) drop.push(o); });
  drop.forEach(o => o.parent.remove(o));
  clone.scale.setScalar(0.001); // scene is in mm; glTF is in metres, so AR shows it life-size
  const root = new THREE.Scene(); root.add(clone);
  const glb = await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 2048 });
  return URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
}

function loadScript(src) {
  return new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = rej; document.head.appendChild(el); });
}

async function openAR() {
  const phone = isPhone();
  $('#ar-mobile').hidden = !phone; $('#ar-desktop').hidden = phone; $('#ar-status').textContent = '';
  $('#ar-sub').textContent = `Your ${piece().name.toLowerCase()} in ${stone().name}, ${size().label} mm, at its real size.`;
  arDlg.showModal();
  if (!phone) {
    try {
      if (!window.qrcode) await loadScript(QR_LIB);
      const qr = window.qrcode(0, 'M');
      const u = new URL(designUrl()); u.searchParams.set('ar', '1');
      qr.addData(u.toString()); qr.make();
      $('#ar-qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } catch (_) { $('#ar-status').textContent = 'Could not make the QR code. Open this page on your phone instead.'; }
    return;
  }
  const go = $('#ar-go'), stage = $('#ar-stage');
  go.disabled = true;
  stage.innerHTML = '<div class="ar-loading">Preparing your piece…</div>';
  try {
    await import(MODEL_VIEWER);
    if (arUrl) URL.revokeObjectURL(arUrl);
    arUrl = await exportGLB();
    const mv = document.createElement('model-viewer');
    Object.entries({
      src: arUrl, ar: '', 'ar-modes': 'webxr scene-viewer quick-look', 'ar-scale': 'fixed', 'ar-placement': 'floor',
      'camera-controls': '', 'auto-rotate': '', 'camera-orbit': '25deg 58deg auto', 'shadow-intensity': '1', 'tone-mapping': 'neutral',
      alt: `${piece().name} in ${stone().name}`,
    }).forEach(([k, v]) => mv.setAttribute(k, v));
    mv.innerHTML = '<span slot="ar-button" hidden></span>';
    mv.addEventListener('load', () => {
      stage.querySelector('.ar-loading')?.remove();
      if (mv.canActivateAR) go.disabled = false;
      else $('#ar-status').textContent = "This phone's browser can't do AR. On iPhone, open the page in Safari; on Android, in Chrome.";
    }, { once: true });
    mv.addEventListener('ar-status', e => { if (e.detail.status === 'failed') $('#ar-status').textContent = 'AR could not start. Try again, or move to a brighter spot.'; });
    stage.appendChild(mv);
    go.onclick = () => mv.activateAR();
  } catch (err) {
    stage.innerHTML = '';
    $('#ar-status').textContent = 'Something went wrong preparing your piece. Please try again.';
  }
}
$('#ar-open').addEventListener('click', openAR);
arDlg.addEventListener('click', e => { if (e.target === arDlg || e.target.closest('[data-close]')) arDlg.close(); });

// ───────────────────────── Request flow ─────────────────────────
const dialog = $('#request');
function specLines() {
  const L = layout(), st = stone();
  return {
    style: piece().shape === 'box' ? MATCH_STYLES[state.style].label : null,
    cuts: cutList(L, size(), state.cx, state.cy, state.rot),
    where: `centre ${Math.round(state.cx)} mm from left, ${Math.round(state.cy)} mm from top of the ${st.name} slab photo (${st.w} × ${st.h} mm), rotated ${state.rot}°`,
  };
}
function openRequest() {
  const [lo, hi] = price(), sp = specLines();
  $('#req-summary').innerHTML = `
    <div><span>Piece</span>${escHtml(piece().name)}</div>
    <div><span>Size</span>${escHtml(size().label)} mm</div>
    <div><span>Stone</span>${escHtml(stone().name)} · ${escHtml(stone().type)}</div>
    ${sp.style ? `<div><span>Matching</span>${escHtml(sp.style)}</div>` : ''}
    ${activePick >= 0 ? `<div><span>Cut</span>James's pick: ${escHtml(pickLabel(picks()[activePick]))}</div>` : ''}
    <div><span>${feasible ? 'Indicative' : 'Price'}</span>${feasible ? `NZD ${fmt(lo)} – ${fmt(hi).slice(1)}` : 'Custom quote (this slab is too small for this size)'}</div>
    <div><span>Timing</span>${escHtml(piece().lead)}</div>
    <div><span>Design</span>No. ${designNumber()}</div>`;
  $('#req-status').textContent = '';
  dialog.showModal();
}
$('#request-open').addEventListener('click', openRequest);
$('#quote-open').addEventListener('click', openRequest);
dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });

// One image for James: the 3D render beside the slab with the full cutting layout marked.
function designSnapshot() {
  const W = 1600, H = 800, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5f1ea'; ctx.fillRect(0, 0, W, H);
  if (HAS_GL && mode === 'studio') {
    const wasDims = dimGroup.visible; dimGroup.visible = false;
    renderer.render(scene, camera);
    const src = renderer.domElement, sc = Math.min(800 / src.width, 720 / src.height);
    ctx.drawImage(src, (800 - src.width * sc) / 2, (H - src.height * sc) / 2, src.width * sc, src.height * sc);
    dimGroup.visible = wasDims;
  }
  const st = stone(), sw = 760, sh = Math.round(sw * st.h / st.w);
  const off = document.createElement('canvas'); off.width = sw; off.height = sh;
  drawSlab(off.getContext('2d'), off, sw, 1);
  ctx.drawImage(off, 820, (H - sh) / 2);
  drawSlab();
  ctx.fillStyle = '#2c2a26'; ctx.font = '500 20px sans-serif';
  ctx.fillText(`${piece().name} · ${size().label} mm · ${st.name} · No. ${designNumber()}`, 24, 36);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#554f45';
  const sp = specLines();
  ctx.fillText(`Cut ${sp.where}${sp.style ? ' · ' + sp.style : ''}`, 820, (H - sh) / 2 + sh + 26);
  return c.toDataURL('image/jpeg', 0.86);
}

$('#req-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget, data = Object.fromEntries(new FormData(f));
  const btn = f.querySelector('button[type=submit]'), status = $('#req-status');
  const [lo, hi] = price(), st = stone(), sp = specLines();
  const notes = [
    `Designed in the Design Studio. Design No. ${designNumber()}.`,
    `Size: ${size().label} mm.`,
    `Cut: ${sp.where}.`,
    sp.style ? `Vein matching: ${sp.style}.` : '',
    `Cut list: ${sp.cuts.join('; ')}.`,
    feasible ? `Indicative price shown: NZD ${fmt(lo)}–${fmt(hi)}.` : 'No price shown: custom quote requested (slab too small for this size).',
    data.phone ? `Phone: ${data.phone}.` : '',
    activePick >= 0 ? `James's pick: ${pickLabel(picks()[activePick])}.` : '',
    !feasible ? 'Note: the slab as photographed is too small for fully matched sides at this size.' : '',
    data.notes ? `Customer notes: ${data.notes}` : '',
    `Design link: ${designUrl()}`,
  ].filter(Boolean).join('\n');
  btn.disabled = true; status.textContent = 'Sending…';
  try {
    const shot = designSnapshot();
    const res = await fetch('/api/enquire', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: data.name, email: data.email, phone: data.phone,
        piece: `Design Studio — ${piece().name} ${size().label}`,
        stone: `${st.name} (${st.type})`, notes,
        imageBase64: shot.split(',')[1], imageMime: 'image/jpeg',
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.success === false) throw new Error(out.error || 'Failed');
    f.reset();
    $('#req-body').hidden = true; $('#req-done').hidden = false;
    if (window.gtag) gtag('event', 'generate_lead', { method: 'design_studio', item_name: piece().name });
  } catch (err) {
    status.textContent = 'Something went wrong sending that. Please try again, or text James on 021 146 6990.';
  } finally { btn.disabled = false; }
});
dialog.addEventListener('close', () => { $('#req-body').hidden = false; $('#req-done').hidden = true; });


// ───────────────────────── Boot ─────────────────────────
const startPick = readDesign();
renderPieces(); renderStones(); renderSizes();
settlePlacement();
resize();
buildModel();
renderText();
setStone(state.stone).then(() => viewer.classList.add('ready'), () => viewer.classList.add('ready'));
renderPicks();
if (startPick !== null && picks()[+startPick]) setActivePick(+startPick);
if (new URLSearchParams(location.search).has('ar') && isPhone()) setTimeout(openAR, 600);
new ResizeObserver(() => drawSlab()).observe(slabCanvas.parentElement);
setMode('studio');

// Shared with the feature modules.
export const app = {
  THREE, scene, camera, controls, renderer, HAS_GL, state, key, fill, hemi, floor, stoneMat, steelMat,
  stone, piece, size, layout, price, picks, pickLabel, get activePick() { return activePick; },
  get model() { return model; }, get feasible() { return feasible; }, get mode() { return mode; },
  TIER, TS, updateContact, refreshShadows, stoneMaterialParams: () => stoneMaterialParams(stone()),
  slabTexture, slabImage, placeUV, applyPlacement, buildModel, frameCamera, setLightsFor, drawSlab, flyTo,
  setStone, setPiece, setSize, choosePick, applyDesign, designParams, setActivePick, saveDesign, designUrl, designNumber, specLines,
  shareDesign, openRequest, toast, escHtml, reducedMotion, shortName, mountCanvas, setMode, on, emit,
  frameHooks, setCamera(c) { activeCamera = c || camera; resize(); }, resize, isPhone, fmt,
};

app.vein = initVein(app);
app.reveal = initReveal(app);
app.room = initRoom(app);
if (new URLSearchParams(location.search).has('debug')) window.ppStudio = app;
