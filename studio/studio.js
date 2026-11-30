// Prime Piece Design Studio — 3D viewer, slab placement and request flow.
// Product and slab data live in studio/config.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SAMPLE_SLABS, TIERS, STONES, PIECES, PIECE_ORDER } from './config.js';

const $ = sel => document.querySelector(sel);
const fmt = n => '$' + Math.round(n).toLocaleString('en-NZ');
const round10 = n => Math.round(n / 10) * 10;
const DEG = Math.PI / 180;

// ───────────────────────── State ─────────────────────────
const state = { piece: 'coffee', size: 1, stone: STONES[0].id, cx: 0, cy: 0, rot: 0 };
const stoneById = id => STONES.find(s => s.id === id) || STONES[0];
const piece = () => PIECES[state.piece];
const size = () => piece().sizes[state.size] || piece().sizes[0];
const stone = () => stoneById(state.stone);

// ───────────────────────── Footprint on the slab ─────────────────────────
// Everything about how a piece is laid out on the slab, in mm, in the piece's own frame
// (x across, y down the slab), before the placement transform (cx, cy, rot) is applied.
const BASIN_WALL = 14;
function basinProfile(sz) {
  const R = sz.D / 2, H = sz.H, Rb = R * 0.44, t = BASIN_WALL, N = 18;
  const outer = [], inner = [];
  for (let i = 0; i <= N; i++) { const p = (i / N) * Math.PI / 2; outer.push([Rb + (R - Rb) * Math.sin(p), H * (1 - Math.cos(p))]); }
  const Ri = R - t, Rbi = Rb - t * 0.6;
  for (let i = N; i >= 0; i--) { const p = (i / N) * Math.PI / 2; inner.push([Rbi + (Ri - Rbi) * Math.sin(p), t + (H - t) * (1 - Math.cos(p))]); }
  // Lathe profile: axis → base → outer wall → rim → inner wall → inner floor → axis
  const pts = [[0, 0], ...outer, ...inner, [0, t]];
  // ρ for each profile point = distance along the stone's surface from the bottom of the bowl,
  // i.e. the bowl unrolled flat onto the slab. Measuring along the surface (not straight down
  // from above) keeps the veining evenly scaled up the steep walls instead of streaking.
  const rho = new Array(pts.length), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const last = pts.length - 1;
  rho[last] = 0;
  for (let j = last - 1; j >= N + 2; j--) rho[j] = rho[j + 1] + dist(pts[j], pts[j + 1]);
  rho[N + 1] = rho[N + 2] + dist(pts[N + 1], pts[N + 2]);           // across the rim
  for (let j = N; j >= 0; j--) rho[j] = rho[j + 1] + dist(pts[j], pts[j + 1]); // down the outside
  return { pts, rho, rimRho: rho[N + 1], outerReach: rho[1] };
}

function footprint() {
  const p = piece(), s = size();
  if (p.shape === 'box') return { kind: 'rect', w: s.L, h: s.W, flap: s.H };
  if (p.shape === 'side') return { kind: 'circle', r: s.D / 2, flap: 0 };
  const bp = basinProfile(s);
  return { kind: 'circle', r: bp.rimRho, flap: bp.outerReach - bp.rimRho };
}

// Half-extents of the top shape's bounding box once rotated.
function halfExtents(fp = footprint(), rot = state.rot) {
  if (fp.kind === 'circle') return [fp.r, fp.r];
  const c = Math.abs(Math.cos(rot * DEG)), s = Math.abs(Math.sin(rot * DEG));
  return [fp.w / 2 * c + fp.h / 2 * s, fp.w / 2 * s + fp.h / 2 * c];
}

function overlapsReserved(cx, cy, fp = footprint(), rot = state.rot) {
  const [hx, hy] = halfExtents(fp, rot);
  return (stone().reserved || []).some(r =>
    cx + hx > r.x && cx - hx < r.x + r.w && cy + hy > r.y && cy - hy < r.y + r.h);
}

function clampCentre(cx, cy, rot = state.rot) {
  const st = stone(), [hx, hy] = halfExtents(footprint(), rot);
  return [Math.min(Math.max(cx, hx), st.w - hx), Math.min(Math.max(cy, hy), st.h - hy)];
}

function fitsSlab(fp = footprint(), rot = state.rot) {
  const [hx, hy] = halfExtents(fp, rot), st = stone();
  return hx * 2 <= st.w && hy * 2 <= st.h;
}

// Find a free spot: keep the current one if it's valid, otherwise search a grid.
function settlePlacement(preferRandom = false) {
  const st = stone(), fp = footprint();
  if (!fitsSlab(fp, state.rot)) state.rot = (state.rot + 90) % 360;
  let [cx, cy] = clampCentre(state.cx, state.cy);
  if (!preferRandom && !overlapsReserved(cx, cy)) { state.cx = cx; state.cy = cy; return true; }
  const cands = [];
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
    const [x, y] = clampCentre(st.w * i / 12, st.h * j / 12);
    if (!overlapsReserved(x, y)) cands.push([x, y]);
  }
  if (!cands.length) return false;
  const pick = preferRandom ? cands[Math.floor(Math.random() * cands.length)]
    : cands.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))[0];
  [state.cx, state.cy] = pick;
  return true;
}

// ───────────────────────── Three.js scene ─────────────────────────
const viewer = $('#viewer');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
// PBR Neutral tone mapping keeps the stone's hue and saturation true to the slab photo
// (ACES, the usual default, darkens and desaturates it).
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewer.prepend(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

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

const key = new THREE.DirectionalLight(0xfff6ea, 1.3);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 6;
key.shadow.bias = -0.0002;
const fill = new THREE.DirectionalLight(0xf3f0ff, 0.45);
scene.add(key, key.target, fill, new THREE.HemisphereLight(0xffffff, 0xd9cfc0, 0.35));

const floor = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), new THREE.ShadowMaterial({ opacity: 0.16 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const loader = new THREE.TextureLoader();
const texCache = new Map();
function slabTexture(st) {
  if (!texCache.has(st.id)) {
    texCache.set(st.id, new Promise((res, rej) => loader.load(st.img, t => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      res(t);
    }, undefined, rej)));
  }
  return texCache.get(st.id);
}

// Finishes: polished pieces get a hard, glassy clearcoat; honed ones a soft satin.
const FINISH = {
  polished: { roughness: 0.22, clearcoat: 0.85, clearcoatRoughness: 0.06, envMapIntensity: 0.8 },
  honed:    { roughness: 0.62, clearcoat: 0, clearcoatRoughness: 0.5,  envMapIntensity: 0.6 },
};
const stoneMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, ...FINISH.polished });
let inTopView = false;
function applyFinish() {
  Object.assign(stoneMat, FINISH[stone().finish] || FINISH.polished);
  // Looking straight down, the overhead light's reflection would wash out the stone, so the
  // top view softens the gloss to show the veining clearly.
  if (inTopView) Object.assign(stoneMat, { clearcoat: Math.min(stoneMat.clearcoat, 0.15), envMapIntensity: 0.3, roughness: Math.max(stoneMat.roughness, 0.4) });
  stoneMat.needsUpdate = true;
}
function leaveTopView() { if (inTopView) { inTopView = false; applyFinish(); } }

// Soft contact shadow where the piece meets the floor (directional shadows alone look floaty).
const contactTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.25)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
function contactShadow(w, d, opacity = 0.5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.5; m.renderOrder = -1;
  m.userData.noExport = true; // AR viewers draw their own ground shadow
  return m;
}
const steelMat = new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.5, metalness: 0.55 });
const holeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6, metalness: 0.4 });

let model = null;           // THREE.Group for the current piece
let stoneMeshes = [];       // meshes whose UVs follow the slab placement

// Give a geometry a 'slabLocal' attribute: for each vertex, where it sits on the slab (mm),
// in the piece's own frame. UVs are then just slabLocal run through the placement transform.
function withSlabLocal(geo, fn) {
  const pos = geo.attributes.position, nrm = geo.attributes.normal, n = pos.count;
  const local = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [lx, ly] = fn(pos.getX(i), pos.getY(i), pos.getZ(i), nrm ? [nrm.getX(i), nrm.getY(i), nrm.getZ(i)] : null, i);
    local[i * 2] = lx; local[i * 2 + 1] = ly;
  }
  geo.setAttribute('slabLocal', new THREE.BufferAttribute(local, 2));
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return geo;
}

function buildBox(s) {
  const { L, W, H } = s;
  // Box faces unfold around the top like a cross: each side is the strip of slab next to the
  // matching top edge, so the veins run over every mitred edge exactly as they do in the workshop.
  // A 5 mm eased edge, as on the real pieces, so the arrises catch the light.
  const geo = withSlabLocal(new RoundedBoxGeometry(L, H, W, 4, 5), (x, y, z, n) => {
    const down = H / 2 - y; // distance below the top edge
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    if (n[1] > 0 && ay >= ax && ay >= az) return [x, z];
    if (n[1] < 0 && ay >= ax && ay >= az) return [x, z];
    if (az >= ax) return n[2] > 0 ? [x, W / 2 + down] : [x, -W / 2 - down];
    return n[0] > 0 ? [L / 2 + down, z] : [-L / 2 - down, z];
  });
  const mesh = new THREE.Mesh(geo, stoneMat);
  mesh.position.y = H / 2;
  const g = new THREE.Group();
  g.add(mesh, contactShadow(L * 1.12, W * 1.12, 0.55));
  return { group: g, stone: [mesh], dims: { kind: 'box', L, W, H } };
}

function buildSide(s) {
  const R = s.D / 2, H = s.H, T = s.T, g = new THREE.Group();
  const top = new THREE.Mesh(withSlabLocal(new THREE.CylinderGeometry(R, R, T, 128, 1), (x, y, z) => [x, z]), stoneMat);
  top.position.y = H - T / 2 + 2;
  // Steel tray: a lip round the stone and a plate underneath.
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(R + 6, R + 6, T + 6, 128, 1, true), steelMat);
  lip.position.y = H - T / 2;
  const lipIn = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.5, R + 0.5, T + 6, 128, 1, true), steelMat);
  lipIn.material = steelMat.clone(); lipIn.material.side = THREE.DoubleSide; lipIn.position.y = lip.position.y;
  const ringTop = new THREE.Mesh(new THREE.RingGeometry(R, R + 6, 128), steelMat);
  ringTop.rotation.x = -Math.PI / 2; ringTop.position.y = H + 3;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(R + 6, R + 6, 4, 128), steelMat);
  plate.position.y = H - T - 3;
  g.add(top, lip, lipIn, ringTop, plate, contactShadow(R * 2.2, R * 2.2, 0.28));
  // Three square-tube legs and a triangular brace a third of the way up.
  const legR = R - 28, legW = 20, braceY = H * 0.3, legPts = [];
  for (let k = 0; k < 3; k++) {
    const a = (90 + 120 * k) * DEG, x = Math.cos(a) * legR, z = Math.sin(a) * legR;
    legPts.push(new THREE.Vector3(x, braceY, z));
    const leg = new THREE.Mesh(new THREE.BoxGeometry(legW, H - T - 5, legW), steelMat);
    leg.position.set(x, (H - T - 5) / 2, z);
    leg.rotation.y = -a;
    g.add(leg);
  }
  for (let k = 0; k < 3; k++) {
    const a = legPts[k], b = legPts[(k + 1) % 3], len = a.distanceTo(b) - legW;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 14, 14), steelMat);
    bar.position.copy(a).add(b).multiplyScalar(0.5);
    bar.lookAt(b.x, braceY, b.z); bar.rotateY(Math.PI / 2);
    g.add(bar);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return { group: g, stone: [top], dims: { kind: 'round', D: s.D, H } };
}

function buildBasin(s) {
  const { pts, rho } = basinProfile(s);
  const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 128);
  const np = pts.length;
  withSlabLocal(geo, (x, y, z, n, i) => {
    const r = Math.hypot(x, z), p = rho[i % np];
    return r < 1e-6 ? [0, 0] : [x / r * p, z / r * p];
  });
  const bowl = new THREE.Mesh(geo, stoneMat);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(21, 48), holeMat);
  hole.rotation.x = -Math.PI / 2; hole.position.y = BASIN_WALL + 0.6;
  const g = new THREE.Group();
  g.add(bowl, hole, contactShadow(s.D * 0.75, s.D * 0.75, 0.5));
  return { group: g, stone: [bowl], dims: { kind: 'round', D: s.D, H: s.H } };
}

function buildModel() {
  if (model) { scene.remove(model.group); model.group.traverse(o => o.geometry && o.geometry.dispose()); }
  const p = piece(), s = size();
  model = p.shape === 'box' ? buildBox(s) : p.shape === 'side' ? buildSide(s) : buildBasin(s);
  model.group.traverse(o => { if (o.isMesh && o.material.map !== contactTex) { o.castShadow = true; } });
  stoneMeshes = model.stone;
  scene.add(model.group);
  applyPlacement();
  frameCamera();
  buildDims();
}

// Placement transform: piece-frame mm → slab mm → texture UV.
function applyPlacement() {
  const st = stone(), c = Math.cos(state.rot * DEG), s = Math.sin(state.rot * DEG);
  for (const m of stoneMeshes) {
    const loc = m.geometry.attributes.slabLocal, uv = m.geometry.attributes.uv;
    for (let i = 0; i < loc.count; i++) {
      const lx = loc.getX(i), ly = loc.getY(i);
      const sx = state.cx + lx * c - ly * s, sy = state.cy + lx * s + ly * c;
      uv.setXY(i, sx / st.w, 1 - sy / st.h);
    }
    uv.needsUpdate = true;
  }
}

function frameCamera() {
  leaveTopView();
  const box = new THREE.Box3().setFromObject(model.group);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = sphere.radius;
  const aspect = Math.max(camera.aspect, 0.6), narrow = viewer.clientWidth < 700;
  const dist = r / Math.sin((camera.fov * DEG) / 2) / Math.min(1, aspect) * (narrow ? 1.12 : 1.22);
  // Aim a little above the middle so the piece sits low in the frame, clear of the title.
  controls.target.set(0, box.max.y * 0.5 + r * (narrow ? 0.22 : 0.18), 0);
  const dir = new THREE.Vector3(0.75, 0.62, 1).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  controls.minDistance = dist * 0.45; controls.maxDistance = dist * 2.2;
  camera.near = dist / 50; camera.far = dist * 20; camera.updateProjectionMatrix();
  key.position.set(r * 2.2, r * 4, r * 1.6);
  fill.position.set(-r * 3, r * 1.5, r * 2);
  key.shadow.normalBias = r * 0.006; // keeps the eased edges free of shadow speckle
  const sc = key.shadow.camera; sc.left = sc.bottom = -r * 2; sc.right = sc.top = r * 2; sc.near = r * 0.5; sc.far = r * 10; sc.updateProjectionMatrix();
  controls.update();
}

// ───────────────────────── Dimension lines ─────────────────────────
const dimGroup = new THREE.Group();
scene.add(dimGroup);
const dimLabels = $('#dim-labels');
let dims = [];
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
  dimGroup.visible = showDims; dimLabels.hidden = !showDims;
}
let showDims = false;

function placeDimLabels() {
  if (!showDims) return;
  const w = viewer.clientWidth, h = viewer.clientHeight, v = new THREE.Vector3();
  for (const d of dims) {
    v.copy(d.at).project(camera);
    d.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
  }
}

// ───────────────────────── Render loop ─────────────────────────
function resize() {
  const w = viewer.clientWidth, h = viewer.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(() => { resize(); if (model) frameCamera(); }).observe(viewer);
renderer.setAnimationLoop(() => { stepFly(); controls.update(); renderer.render(scene, camera); placeDimLabels(); });

// ───────────────────────── Slab placement canvas ─────────────────────────
const slabCanvas = $('#slab-canvas');
const slabCtx = slabCanvas.getContext('2d');
const slabImgs = new Map();
function slabImage(st) {
  if (!slabImgs.has(st.id)) {
    const img = new Image(); img.src = st.img;
    img.decode().then(() => drawSlab(), () => {});
    slabImgs.set(st.id, img);
  }
  return slabImgs.get(st.id);
}

let slabView = { scale: 1 };
function drawSlab(ctx = slabCtx, canvas = slabCanvas, cssW = slabCanvas.clientWidth, dpr = Math.min(window.devicePixelRatio, 2)) {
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
  ctx.scale(scale, scale); // draw in slab millimetres from here on
  const drawPhoto = () => { if (img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, st.w, st.h); else { ctx.fillStyle = '#ddd5c8'; ctx.fillRect(0, 0, st.w, st.h); } };
  drawPhoto();
  ctx.fillStyle = 'rgba(20,18,15,0.5)'; ctx.fillRect(0, 0, st.w, st.h);
  for (const r of st.reserved || []) {
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.fillStyle = 'rgba(20,18,15,0.45)'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.2 / scale;
    for (let k = -r.h; k < r.w; k += 12 / scale) { ctx.beginPath(); ctx.moveTo(r.x + k, r.y); ctx.lineTo(r.x + k + r.h, r.y + r.h); ctx.stroke(); }
    ctx.restore();
  }
  const fp = footprint();
  const topPath = new Path2D(), outerPath = new Path2D();
  if (fp.kind === 'rect') {
    const f = fp.flap;
    topPath.rect(-fp.w / 2, -fp.h / 2, fp.w, fp.h);
    outerPath.rect(-fp.w / 2, -fp.h / 2 - f, fp.w, fp.h + 2 * f);
    outerPath.rect(-fp.w / 2 - f, -fp.h / 2, fp.w + 2 * f, fp.h);
  } else {
    topPath.arc(0, 0, fp.r, 0, Math.PI * 2);
    if (fp.flap) outerPath.arc(0, 0, fp.r + fp.flap, 0, Math.PI * 2);
  }
  const reveal = (path, alpha) => {
    ctx.save();
    ctx.translate(state.cx, state.cy); ctx.rotate(state.rot * DEG); ctx.clip(path);
    ctx.rotate(-state.rot * DEG); ctx.translate(-state.cx, -state.cy);
    ctx.globalAlpha = alpha; drawPhoto(); ctx.restore();
  };
  if (fp.flap) reveal(outerPath, 0.6);
  reveal(topPath, 1);
  ctx.translate(state.cx, state.cy); ctx.rotate(state.rot * DEG);
  if (fp.flap) { ctx.lineWidth = 1.4 / scale; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.setLineDash([5 / scale, 4 / scale]); ctx.stroke(outerPath); ctx.setLineDash([]); }
  ctx.lineWidth = 2 / scale; ctx.strokeStyle = '#fff'; ctx.stroke(topPath);
  ctx.restore();
  // Labels, in screen pixels
  const sx = state.cx * scale, sy = state.cy * scale;
  ctx.font = '600 10px "Inter Tight", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const label = state.piece === 'basin' ? 'YOUR BOWL' : 'YOUR TOP';
  const tw = ctx.measureText(label).width + 16;
  // On a James's pick, the pick's star already marks the spot.
  if (canvas !== slabCanvas || activePick < 0) {
    ctx.fillStyle = 'rgba(20,18,15,0.62)'; roundRect(ctx, sx - tw / 2, sy - 10, tw, 20, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, sx, sy + 0.5);
  }
  for (const r of st.reserved || []) {
    ctx.font = '600 10px "Inter Tight", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText((r.label || 'Reserved').toUpperCase(), (r.x + r.w / 2) * scale, (r.y + r.h / 2) * scale);
  }
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// Dragging: screen delta → slab delta (inverse of the 90° display rotation).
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
const endDrag = () => { if (!drag) return; drag = null; slabCanvas.classList.remove('dragging'); writeUrl(); };
slabCanvas.addEventListener('pointerup', endDrag);
slabCanvas.addEventListener('pointercancel', endDrag);
slabCanvas.addEventListener('keydown', e => {
  const step = e.shiftKey ? 100 : 20, mv = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (!mv) return;
  e.preventDefault();
  const [cx, cy] = clampCentre(state.cx + mv[0], state.cy + mv[1]);
  if (!overlapsReserved(cx, cy)) { state.cx = cx; state.cy = cy; setActivePick(-1); requestUpdate(); writeUrl(); }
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
  const next = (state.rot + 90) % 360;
  if (!fitsSlab(footprint(), next)) return;
  const [cx, cy] = clampCentre(state.cx, state.cy, next);
  state.rot = next; state.cx = cx; state.cy = cy;
  if (overlapsReserved(cx, cy)) settlePlacement();
  requestUpdate(); writeUrl();
});

// ───────────────────────── James's picks ─────────────────────────
// The best spots on each slab, marked by James in config.js. Tapping one moves the cut there
// and shows his note. Slabs without picks fall back to a random free spot ("Surprise me").
const picksLayer = $('#picks-layer');
let activePick = -1;
const picks = () => stone().picks || [];
const escHtml = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderPicks() {
  const st = stone();
  picksLayer.innerHTML = picks().map((p, i) => `
    <button type="button" class="pick" data-pick="${i}" aria-pressed="${i === activePick}"
      style="left:${(p.x / st.w * 100).toFixed(2)}%;top:${(p.y / st.h * 100).toFixed(2)}%"
      aria-label="James's pick: ${escHtml(p.title)}"><span aria-hidden="true">★</span></button>`).join('');
  $('#next-pick-label').textContent = picks().length ? "James's picks" : 'Surprise me';
}
function setActivePick(i) {
  if (i === activePick) return;
  activePick = i;
  const p = picks()[i], card = $('#pick-card');
  card.hidden = !p;
  if (p) { $('#pick-title').textContent = p.title; $('#pick-note').textContent = p.note || ''; }
  picksLayer.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.pick === i));
}
function choosePick(i) {
  const p = picks()[i];
  if (!p) return;
  const rot = [0, 90, 180, 270].includes(p.rot) ? p.rot : state.rot;
  state.rot = fitsSlab(footprint(), rot) ? rot : state.rot;
  [state.cx, state.cy] = clampCentre(p.x, p.y);
  if (overlapsReserved(state.cx, state.cy)) settlePlacement();
  controls.autoRotate = false;
  setActivePick(-1); setActivePick(i);
  requestUpdate(); writeUrl();
}
picksLayer.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) choosePick(+b.dataset.pick); });
$('#next-pick').addEventListener('click', () => {
  if (picks().length) return choosePick((activePick + 1) % picks().length);
  state.rot = [0, 90, 180, 270][Math.floor(Math.random() * 4)];
  settlePlacement(true); requestUpdate(); writeUrl();
});

// design.html?edit=1 — click the slab to copy a spot's coordinates for config.js.
const EDIT_MODE = new URLSearchParams(location.search).has('edit');
function copySpot(e) {
  const r = slabCanvas.getBoundingClientRect(), k = 1 / slabView.scale;
  const x = Math.round((e.clientX - r.left) * k), y = Math.round((e.clientY - r.top) * k);
  const line = `{ x: ${x}, y: ${y}, title: '', note: '' },`;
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

function renderPieces() {
  $('#pieces').innerHTML = PIECE_ORDER.map(id => `
    <button type="button" class="opt piece-opt" data-piece="${id}" aria-pressed="${id === state.piece}">
      <svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[PIECES[id].icon]}</svg>
      <span>${PIECES[id].name.replace('Coffee Table Plinth', 'Coffee plinth').replace('Pedestal Plinth', 'Pedestal').replace('Side Table', 'Side table').replace('Vessel Basin', 'Basin')}</span>
    </button>`).join('');
}
function renderStones() {
  $('#stones').innerHTML = STONES.map(s => `
    <button type="button" class="swatch" data-stone="${s.id}" aria-pressed="${s.id === state.stone}" title="${s.name} — ${s.type}">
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
  const p = piece(), s = size(), st = stone(), [lo, hi] = price();
  $('#piece-name').textContent = p.name;
  $('#piece-stone').textContent = `${st.name} · ${st.type}`;
  $('#piece-blurb').textContent = p.blurb;
  $('#stone-name').textContent = st.name;
  $('#stone-type').textContent = `${st.type} · ${TIERS[st.tier].label}`;
  $('#stone-desc').textContent = st.desc;
  $('#size-note').textContent = p.shape === 'box' ? 'Length × depth × height, mm' : p.shape === 'side' ? 'Diameter × height, mm' : 'Diameter × height, mm';
  $('#place-title').textContent = p.shape === 'basin' ? 'Choose your stone' : 'Place your top';
  $('#place-copy').textContent = p.shape === 'basin'
    ? 'Drag the circle to choose the part of the stone your bowl is carved from. The dashed ring is stone that wraps down the outside.'
    : p.shape === 'box'
      ? 'Drag to choose which part of the slab becomes your top. The dashed flaps are the sides, cut from the stone right next to it so the veins run over every edge.'
      : 'Drag to choose which part of the slab becomes your tabletop.';
  $('#price').textContent = `NZD ${fmt(lo)} – ${fmt(hi).slice(1)}`;
  $('#lead').textContent = p.lead;
  $('#delivery').textContent = p.delivery;
  $('#sample-note').hidden = !SAMPLE_SLABS;
  updateSlabNote();
  document.querySelectorAll('[data-piece]').forEach(b => b.setAttribute('aria-pressed', b.dataset.piece === state.piece));
  document.querySelectorAll('[data-stone]').forEach(b => b.setAttribute('aria-pressed', b.dataset.stone === state.stone));
  document.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.size === state.size));
}

async function setStone(id) {
  if (id !== state.stone) setActivePick(-1);
  state.stone = id;
  const st = stone();
  renderText();
  renderPicks();
  settlePlacement();
  drawSlab();
  const tex = await slabTexture(st);
  if (state.stone !== id) return;
  stoneMat.map = tex; applyFinish();
  applyPlacement();
}

function setPiece(id, keepSize) {
  state.piece = id;
  if (!keepSize) state.size = PIECES[id].defaultSize || 0;
  renderSizes();
  settlePlacement();
  buildModel(); renderText(); drawSlab();
}

$('#pieces').addEventListener('click', e => { const b = e.target.closest('[data-piece]'); if (b) { setPiece(b.dataset.piece); writeUrl(); } });
$('#stones').addEventListener('click', e => { const b = e.target.closest('[data-stone]'); if (b) { setStone(b.dataset.stone); writeUrl(); } });
$('#sizes').addEventListener('click', e => {
  const b = e.target.closest('[data-size]'); if (!b) return;
  state.size = +b.dataset.size; settlePlacement(); buildModel(); renderText(); drawSlab(); writeUrl();
});

$('#toggle-dims').addEventListener('click', e => {
  showDims = !showDims; e.currentTarget.setAttribute('aria-pressed', showDims);
  dimGroup.visible = showDims; dimLabels.hidden = !showDims;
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
function flyTo(pos, target) { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, k: 0 }; }
function stepFly() {
  if (!fly) return;
  fly.k = Math.min(1, fly.k + 0.06);
  const e = 1 - Math.pow(1 - fly.k, 3);
  camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e);
  if (fly.k >= 1) fly = null;
}

// ───────────────────────── Share link ─────────────────────────
function designUrl() {
  const q = new URLSearchParams({ p: state.piece, s: state.size, st: state.stone, x: Math.round(state.cx), y: Math.round(state.cy), r: state.rot });
  if (activePick >= 0) q.set('j', activePick);
  return `${location.origin}${location.pathname}?${q}`;
}
function writeUrl() {
  const u = new URL(designUrl()), cur = new URLSearchParams(location.search);
  if (cur.has('edit')) u.searchParams.set('edit', cur.get('edit'));
  history.replaceState(null, '', u);
}
function readUrl() {
  const q = new URLSearchParams(location.search);
  if (PIECES[q.get('p')]) state.piece = q.get('p');
  state.size = q.has('s') && PIECES[state.piece].sizes[+q.get('s')] ? +q.get('s') : (PIECES[state.piece].defaultSize || 0);
  if (STONES.some(s => s.id === q.get('st'))) state.stone = q.get('st');
  const st = stone();
  state.cx = q.has('x') ? +q.get('x') : st.w / 2;
  state.cy = q.has('y') ? +q.get('y') : st.h / 2;
  state.rot = [0, 90, 180, 270].includes(+q.get('r')) ? +q.get('r') : 0;
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
$('#share').addEventListener('click', async () => {
  const url = designUrl(), title = `My ${piece().name} in ${stone().name} — Prime Piece`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); return; } catch (_) { return; } }
  try { await navigator.clipboard.writeText(url); toast('Design link copied'); }
  catch (_) { prompt('Copy your design link:', url); }
});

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
$('#request-open').addEventListener('click', () => {
  const [lo, hi] = price();
  $('#req-summary').innerHTML = `
    <div><span>Piece</span>${piece().name}</div>
    <div><span>Size</span>${size().label} mm</div>
    <div><span>Stone</span>${stone().name} · ${stone().type}</div>
    ${activePick >= 0 ? `<div><span>Cut</span>James's pick: ${escHtml(picks()[activePick].title)}</div>` : ''}
    <div><span>Indicative</span>NZD ${fmt(lo)} – ${fmt(hi).slice(1)}</div>
    <div><span>Timing</span>${piece().lead}</div>`;
  $('#req-status').textContent = '';
  dialog.showModal();
});
dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });

// One image for James: the 3D render beside the slab with the cut marked on it.
function designSnapshot() {
  const W = 1600, H = 800, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5f1ea'; ctx.fillRect(0, 0, W, H);
  const wasDims = dimGroup.visible; dimGroup.visible = false;
  renderer.render(scene, camera);
  const src = renderer.domElement, sc = Math.min(800 / src.width, 720 / src.height);
  ctx.drawImage(src, (800 - src.width * sc) / 2, (H - src.height * sc) / 2, src.width * sc, src.height * sc);
  dimGroup.visible = wasDims;
  const st = stone(), sw = 760, sh = Math.round(sw * st.h / st.w);
  const off = document.createElement('canvas'); off.width = sw; off.height = sh;
  drawSlab(off.getContext('2d'), off, sw, 1);
  ctx.drawImage(off, 820, (H - sh) / 2);
  drawSlab();
  ctx.fillStyle = '#2c2a26'; ctx.font = '500 20px sans-serif';
  ctx.fillText(`${piece().name} · ${size().label} mm · ${st.name}`, 24, 36);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#554f45';
  ctx.fillText(`Cut centre ${Math.round(state.cx)} mm from left, ${Math.round(state.cy)} mm from top of slab photo · rotated ${state.rot}°`, 820, (H - sh) / 2 + sh + 26);
  return c.toDataURL('image/jpeg', 0.86);
}

$('#req-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget, data = Object.fromEntries(new FormData(f));
  const btn = f.querySelector('button[type=submit]'), status = $('#req-status');
  const [lo, hi] = price(), st = stone();
  const notes = [
    `Designed in the Design Studio.`,
    `Size: ${size().label} mm.`,
    `Cut: centre ${Math.round(state.cx)} mm from left, ${Math.round(state.cy)} mm from top of the ${st.name} slab photo (${st.w} × ${st.h} mm), rotated ${state.rot}°.`,
    `Indicative price shown: NZD ${fmt(lo)}–${fmt(hi)}.`,
    data.phone ? `Phone: ${data.phone}.` : '',
    activePick >= 0 ? `James's pick: ${picks()[activePick].title}.` : '',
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
readUrl();
renderPieces(); renderStones(); renderSizes();
settlePlacement();
resize();
buildModel();
renderText();
const startPick = new URLSearchParams(location.search).get('j');
setStone(state.stone).then(() => viewer.classList.add('ready'), () => viewer.classList.add('ready'));
renderPicks();
if (startPick !== null && picks()[+startPick]) setActivePick(+startPick);
if (new URLSearchParams(location.search).has('ar') && isPhone()) setTimeout(openAR, 600);
new ResizeObserver(() => drawSlab()).observe(slabCanvas.parentElement);
