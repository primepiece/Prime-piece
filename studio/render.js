// Prime Piece Design Studio — rendering: studio lighting, stone materials, contact shadows,
// and quality tiers.
//
// Principles: the slab photograph is the only source of the stone's colour and veining. Anything
// added here changes how light meets the surface (polish, micro-relief), never the pattern.
import * as THREE from 'three';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';

// ───────────────────────── Quality tiers ─────────────────────────
// 'mobile' keeps interaction smooth on phones; 'desktop' turns detail up; 'ultra' is used only
// for the reveal and saved images, where a moment's extra work buys a cleaner picture.
export function detectTier() {
  const phone = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const lowMem = (navigator.deviceMemory || 8) < 4, fewCores = (navigator.hardwareConcurrency || 8) < 4;
  return phone || lowMem || fewCores ? 'mobile' : 'desktop';
}
export const TIER_SETTINGS = {
  mobile:  { pixelRatio: 1.5, shadowMap: 1024, contact: 256, surfaceMap: 1024, segments: 96 },
  desktop: { pixelRatio: 2,   shadowMap: 2048, contact: 512, surfaceMap: 2048, segments: 160 },
};

// ───────────────────────── The photo studio (what polished stone reflects) ─────────────────────────
// A dim, warm studio: one large overhead softbox, a tall key softbox front-left, a weaker fill
// right, a thin rim strip behind and a warm floor bounce. Reflections in polished stone are soft
// rectangles of light, as in real furniture photography, rather than a generic room.
export function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(0x6f6a63) }));
  box.scale.set(16, 9, 16); box.position.y = 3.5;
  env.add(box);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xa99f91) }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.99;
  env.add(floor);
  const panel = (w, h, intensity, tint, pos, look = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); env.add(m);
  };
  panel(5, 5, 4.2, 0xfff8ef, [0, 7.8, 0.6]);            // overhead softbox
  panel(2.6, 4.2, 6.5, 0xfff6ea, [-6.5, 3.2, 4.2]);     // key, front-left
  panel(2.2, 3.4, 2.2, 0xf3f1ff, [6.8, 2.6, 3]);        // fill, right
  panel(6, 0.9, 3.0, 0xffffff, [0, 3.4, -7.6]);         // rim strip, behind
  panel(3.5, 1.6, 1.1, 0xffe9cf, [2, 0.4, 6.8]);        // low warm bounce card
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.035).texture;
  pmrem.dispose();
  env.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return tex;
}

// ───────────────────────── Stone materials ─────────────────────────
// How each kind of stone meets light. Values are physically based: polished calcite-based
// marble is a dielectric (IOR ≈ 1.49–1.66) with a near-mirror surface; quartzite polishes
// harder; honed stone scatters its reflections. No lacquer-style clearcoat.
export const STONE_LOOKS = {
  // Tuned against Prime Piece product photos: polished pieces show crisp softbox reflections.
  'white-marble': { roughness: 0.065, ior: 1.55, specular: 0.9, veinPolish: 0.05, relief: 0.3,  haze: 0.01 },
  'breccia':      { roughness: 0.075, ior: 1.55, specular: 0.9, veinPolish: 0.08, relief: 0.45, haze: 0.012 },
  'dark-marble':  { roughness: 0.05, ior: 1.57, specular: 1.0, veinPolish: 0.06, relief: 0.25, haze: 0.008 },
  'quartzite':    { roughness: 0.06, ior: 1.54, specular: 1.0, veinPolish: 0.09, relief: 0.5,  haze: 0.01 },
  'onyx':         { roughness: 0.07, ior: 1.57, specular: 0.95, veinPolish: 0.04, relief: 0.2,  haze: 0.008 },
};
export const HONED = { roughness: 0.55, specular: 0.55, reliefBoost: 2.2 };

export function stoneMaterialParams(stone) {
  const look = STONE_LOOKS[stone.character] || STONE_LOOKS['white-marble'];
  const honed = stone.finish === 'honed';
  return {
    roughness: honed ? HONED.roughness : look.roughness,
    ior: look.ior,
    specularIntensity: honed ? HONED.specular : look.specular,
    bumpScale: (honed ? look.relief * HONED.reliefBoost : look.relief),
    clearcoat: 0,
    envMapIntensity: 1,
    look,
  };
}

// Surface maps derived from the slab photograph itself:
//  - roughness: veins and inclusions take a polish slightly differently from the body of the
//    stone, so where the photo shows fine detail the surface is a touch less glossy; plus a very
//    faint, fine haze so the polish isn't perfectly mirror-flat.
//  - bump: a whisper of relief at veins and fissures, strongest on honed stone.
// These change only how light meets the surface. Colour and veining stay exactly the photo's.
export function deriveSurfaceMaps(image, maxSize, look) {
  const k = Math.min(1, maxSize / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
  const w = Math.max(2, Math.round((image.naturalWidth || image.width) * k)), h = Math.max(2, Math.round((image.naturalHeight || image.height) * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, w, h);
  const src = g.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = (0.2126 * src[j] + 0.7152 * src[j + 1] + 0.0722 * src[j + 2]) / 255;
  const blur = boxBlur(lum, w, h, Math.max(2, Math.round(w / 220)));
  // Local detail = difference from the smoothed photo.
  let maxD = 1e-6; const det = new Float32Array(lum.length);
  for (let i = 0; i < lum.length; i++) { det[i] = lum[i] - blur[i]; maxD = Math.max(maxD, Math.abs(det[i])); }
  const norm = 1 / Math.min(maxD, 0.25);
  const rough = g.createImageData(w, h), bump = g.createImageData(w, h);
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0, j = 0; i < lum.length; i++, j += 4) {
    const d = Math.min(1, Math.abs(det[i]) * norm);
    // Roughness map is multiplied by the material roughness; 1 = base value.
    const r = 1 + d * look.veinPolish * 9 + (rnd() - 0.5) * look.haze * 18;
    const rv = Math.max(0, Math.min(255, Math.round(r * 128)));
    rough.data[j] = rough.data[j + 1] = rough.data[j + 2] = rv; rough.data[j + 3] = 255;
    const bv = Math.max(0, Math.min(255, Math.round(128 + det[i] * norm * 60)));
    bump.data[j] = bump.data[j + 1] = bump.data[j + 2] = bv; bump.data[j + 3] = 255;
  }
  const toTex = (data, colorSpace) => {
    const cc = document.createElement('canvas'); cc.width = w; cc.height = h; cc.getContext('2d').putImageData(data, 0, 0);
    const t = new THREE.CanvasTexture(cc); t.colorSpace = colorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
    return t;
  };
  // Roughness is stored around mid-grey (128 = ×1); the material roughness is doubled to suit.
  return { roughnessMap: toTex(rough, THREE.NoColorSpace), bumpMap: toTex(bump, THREE.NoColorSpace) };
}

function boxBlur(a, w, h, r) {
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0; const o = y * w;
    for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}

// ───────────────────────── Contact shadow ─────────────────────────
// A shadow shaped by the piece's real footprint: the piece is rendered from below as depth,
// darker where it is nearer the floor, then blurred. It's re-rendered only when the piece
// changes (or turns in the room view), so it costs nothing while the customer designs.
export class ContactShadow {
  constructor(renderer, scene, resolution = 512) {
    this.renderer = renderer; this.scene = scene;
    this.rt = new THREE.WebGLRenderTarget(resolution, resolution);
    this.rtBlur = new THREE.WebGLRenderTarget(resolution, resolution);
    this.rt.texture.generateMipmaps = this.rtBlur.texture.generateMipmaps = false;
    this.group = new THREE.Group(); this.group.position.y = 0.4;
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: this.rt.texture, transparent: true, depthWrite: false, opacity: 1 }));
    this.plane.renderOrder = -1; this.plane.scale.y = -1;
    this.group.add(this.plane);
    this.blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2)); this.blurPlane.visible = false;
    this.group.add(this.blurPlane);
    this.cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
    this.cam.rotation.x = Math.PI / 2; this.group.add(this.cam);
    this.depthMat = new THREE.MeshDepthMaterial();
    this.depthMat.userData.darkness = { value: 1 };
    this.depthMat.onBeforeCompile = shader => {
      shader.uniforms.darkness = this.depthMat.userData.darkness;
      shader.fragmentShader = 'uniform float darkness;\n' + shader.fragmentShader.replace(
        'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        'gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 1.6 ) * darkness );');
    };
    this.depthMat.depthTest = false; this.depthMat.depthWrite = false;
    this.hBlur = new THREE.ShaderMaterial(HorizontalBlurShader); this.hBlur.depthTest = false;
    this.vBlur = new THREE.ShaderMaterial(VerticalBlurShader); this.vBlur.depthTest = false;
    scene.add(this.group);
    this.group.userData.noExport = true;
  }
  // footprint: width/depth on the floor in mm; height: how far up the piece casts.
  update(target, { width, depth, height, darkness = 1.1, blur = 3.2, opacity = 0.85 }) {
    const { renderer, scene } = this;
    const W = width, D = depth;
    this.plane.scale.set(W, -1, D);
    this.blurPlane.scale.set(W, 1, D);
    Object.assign(this.cam, { left: -W / 2, right: W / 2, top: D / 2, bottom: -D / 2, near: 0, far: height });
    this.cam.updateProjectionMatrix();
    this.depthMat.userData.darkness.value = darkness;
    this.plane.material.opacity = opacity;
    // Render only the piece.
    const hidden = [];
    scene.traverse(o => { if (o.visible && (o.isMesh || o.isLine) && !isInside(o, target)) { hidden.push(o); o.visible = false; } });
    const bg = scene.background; scene.background = null;
    scene.overrideMaterial = this.depthMat;
    const prevRT = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, this.cam);
    scene.overrideMaterial = null;
    hidden.forEach(o => { o.visible = true; });
    // Two blur passes, the second finer, for a soft but grounded edge.
    this.blur(blur / 256); this.blur(blur * 0.4 / 256);
    renderer.setRenderTarget(prevRT); renderer.setClearAlpha(prevAlpha);
    scene.background = bg;
  }
  blur(amount) {
    const { renderer } = this;
    this.blurPlane.visible = true;
    this.blurPlane.material = this.hBlur; this.hBlur.uniforms.tDiffuse.value = this.rt.texture; this.hBlur.uniforms.h.value = amount;
    renderer.setRenderTarget(this.rtBlur); renderer.render(this.blurPlane, this.cam);
    this.blurPlane.material = this.vBlur; this.vBlur.uniforms.tDiffuse.value = this.rtBlur.texture; this.vBlur.uniforms.v.value = amount;
    renderer.setRenderTarget(this.rt); renderer.render(this.blurPlane, this.cam);
    this.blurPlane.visible = false;
  }
}
function isInside(o, root) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }
