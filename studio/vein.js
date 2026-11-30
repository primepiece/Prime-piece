// Prime Piece Design Studio — Vein Match: "Watch your piece come to life".
//
// Plays the making of the customer's piece from their own cutting layout (layout.js):
// the slab with the cut marked → the parts lifted free → the sides mitred up around the top →
// the finished piece. Every part is textured from exactly its own area of the slab photo, and
// the hinges are the real fold lines, so the veins that meet on the finished piece are the
// ones that sat side by side on the slab — nothing is mirrored or invented.
import { KERF, MATCH_STYLES, layoutExtents } from './layout.js';

const SLAB_T = 20;   // slab thickness for the flat stage, mm
const PART_T = 20;   // thickness of each cut part
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));

export function initVein(app) {
  const { THREE } = app;
  const $ = s => document.querySelector(s);
  const ui = $('#vein-ui'), caption = $('#vein-caption'), steps = [...document.querySelectorAll('#vein-steps span')];
  let run = null;

  // ── Build the rig: slab + parts on hinges, all in the layout frame (top centre at 0,0) ──
  function buildRig(tex) {
    const st = app.stone(), state = app.state, p = app.piece(), s = app.size(), L = app.layout();
    const look = app.stoneMaterialParams();
    const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: look.roughness, ior: look.ior, specularIntensity: look.specularIntensity, transparent: true });
    const slabMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, transparent: true, color: 0xffffff });
    const rig = new THREE.Group(), meshes = [];

    // Geometry whose vertices know where they sit in the layout, textured via the placement.
    const partBox = (x0, z0, x1, z1, t, toLayout) => {
      const g = new THREE.BoxGeometry(x1 - x0, t, z1 - z0);
      g.translate((x0 + x1) / 2, -t / 2, (z0 + z1) / 2);
      const pos = g.attributes.position, loc = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { const [lx, ly] = toLayout(pos.getX(i), pos.getZ(i)); loc[i * 2] = lx; loc[i * 2 + 1] = ly; }
      g.setAttribute('slabLocal', new THREE.BufferAttribute(loc, 2));
      const m = new THREE.Mesh(g, mat); m.castShadow = true;
      app.placeUV(m); meshes.push(m);
      return m;
    };

    // The slab, in the layout frame: rotate by the placement and offset so the cut sits at 0,0.
    const slabGeo = new THREE.BoxGeometry(st.w, SLAB_T, st.h);
    const sp = slabGeo.attributes.position, suv = slabGeo.attributes.uv;
    for (let i = 0; i < sp.count; i++) suv.setXY(i, (sp.getX(i) + st.w / 2) / st.w, 1 - (sp.getZ(i) + st.h / 2) / st.h);
    const slab = new THREE.Mesh(slabGeo, slabMat);
    const r = state.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
    const dx = st.w / 2 - state.cx, dy = st.h / 2 - state.cy;
    slab.position.set(c * dx + sn * dy, SLAB_T / 2, -sn * dx + c * dy);
    slab.rotation.y = r;
    slab.receiveShadow = true;
    rig.add(slab);

    // Gold cut lines on the slab surface.
    const lineMat = new THREE.LineBasicMaterial({ color: 0xc9a96e, transparent: true, opacity: 0 });
    for (const part of L.parts) {
      const [x0, y0, x1, y1] = part.rect, y = SLAB_T + 0.8, pts = [];
      if (part.circle) { const R = (x1 - x0) / 2; for (let k = 0; k <= 96; k++) { const a = k / 96 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R)); } }
      else pts.push(new THREE.Vector3(x0, y, y0), new THREE.Vector3(x1, y, y0), new THREE.Vector3(x1, y, y1), new THREE.Vector3(x0, y, y1), new THREE.Vector3(x0, y, y0));
      rig.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    }

    // The parts. `lift` holds everything cut free; hinges fold the sides.
    const lift = new THREE.Group(); lift.position.y = SLAB_T + 0.5; rig.add(lift);
    const hinges = [];   // { obj, axis: 'x'|'z', angle, delay, spread: [dx, dz] }
    let solid = null;    // side table top / basin block

    if (p.shape === 'box') {
      const { L: Lx, W, H } = s, K = KERF;
      const top = partBox(-Lx / 2, -W / 2, Lx / 2, W / 2, PART_T, (x, z) => [x, z]);
      lift.add(top);
      const hinge = (parent, px, pz) => { const h = new THREE.Group(); h.position.set(px, 0, pz); parent.add(h); return h; };
      if (L.style === 'band') {
        const fH = hinge(lift, 0, W / 2);
        fH.add(partBox(-Lx / 2, 0, Lx / 2, H, PART_T, (x, z) => [x, W / 2 + K + z]));
        const rH = hinge(fH, Lx / 2, 0);
        rH.add(partBox(0, 0, W, H, PART_T, (x, z) => [Lx / 2 + K + x, W / 2 + K + z]));
        const bH = hinge(rH, W, 0);
        bH.add(partBox(0, 0, Lx, H, PART_T, (x, z) => [Lx / 2 + 2 * K + W + x, W / 2 + K + z]));
        const lH = hinge(fH, -Lx / 2, 0);
        lH.add(partBox(-W, 0, 0, H, PART_T, (x, z) => [-Lx / 2 - K + x, W / 2 + K + z]));
        hinges.push(
          { obj: fH, axis: 'x', angle: Math.PI / 2, delay: 0, spread: [0, 30] },
          { obj: rH, axis: 'z', angle: -Math.PI / 2, delay: 0.28, spread: [24, 0] },
          { obj: lH, axis: 'z', angle: Math.PI / 2, delay: 0.28, spread: [-24, 0] },
          { obj: bH, axis: 'z', angle: -Math.PI / 2, delay: 0.52, spread: [24, 0] });
      } else {
        const fH = hinge(lift, 0, W / 2), bH = hinge(lift, 0, -W / 2), rH = hinge(lift, Lx / 2, 0), lH = hinge(lift, -Lx / 2, 0);
        fH.add(partBox(-Lx / 2, 0, Lx / 2, H, PART_T, (x, z) => [x, W / 2 + K + z]));
        bH.add(partBox(-Lx / 2, -H, Lx / 2, 0, PART_T, (x, z) => [x, -W / 2 - K + z]));
        rH.add(partBox(0, -W / 2, H, W / 2, PART_T, (x, z) => [Lx / 2 + K + x, z]));
        lH.add(partBox(-H, -W / 2, 0, W / 2, PART_T, (x, z) => [-Lx / 2 - K + x, z]));
        hinges.push(
          { obj: fH, axis: 'x', angle: Math.PI / 2, delay: 0, spread: [0, 30] },
          { obj: bH, axis: 'x', angle: -Math.PI / 2, delay: 0.12, spread: [0, -30] },
          { obj: rH, axis: 'z', angle: -Math.PI / 2, delay: 0.24, spread: [30, 0] },
          { obj: lH, axis: 'z', angle: Math.PI / 2, delay: 0.36, spread: [-30, 0] });
      }
      hinges.forEach(h => { h.base = h.obj.position.clone(); });
    } else {
      // Side table top (a disc) or basin block (a cylinder as tall as the bowl).
      const R = s.D / 2, t = p.shape === 'side' ? s.T : s.H;
      const g = new THREE.CylinderGeometry(R, R, t, 96, 1);
      g.translate(0, -t / 2, 0);
      const pos = g.attributes.position, loc = new Float32Array(pos.count * 2);
      const nrm = g.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, z);
        // Top face exact; the block's sides follow the same indicative rule as the basin's wall.
        const side = Math.abs(nrm.getY(i)) < 0.5 && p.shape === 'basin';
        const rho = side ? R - (-y) * (0.55 * R / t) : r;
        loc[i * 2] = r < 1e-6 ? 0 : x / r * rho; loc[i * 2 + 1] = r < 1e-6 ? 0 : z / r * rho;
      }
      g.setAttribute('slabLocal', new THREE.BufferAttribute(loc, 2));
      solid = new THREE.Mesh(g, mat); solid.castShadow = true;
      app.placeUV(solid); meshes.push(solid);
      lift.add(solid);
    }
    rig.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return { rig, slab, slabMat, mat, lineMat, lift, hinges, solid, kind: p.shape, H: s.H, T: s.T };
  }

  // ── Timeline ──
  const T = { mark: 1.4, cut: 2.6, clear: 3.6, fold: 4.4, done: 7.6, end: 8.6 };

  function captionFor(t) {
    const p = app.piece(), st = app.stone(), s = app.size(), L = app.layout();
    if (t < T.mark) return [0, `Your slab · ${st.name}, ${st.w.toLocaleString('en-NZ')} × ${st.h.toLocaleString('en-NZ')} mm`];
    if (t < T.clear) return [1, p.shape === 'box' ? `Cutting your ${L.parts.length} pieces, side by side on the slab` : p.shape === 'basin' ? 'Cutting your block from the slab' : 'Cutting your tabletop from the slab'];
    if (t < T.done) return [2, p.shape === 'box' ? `Mitring the edges · ${MATCH_STYLES[L.style].short}` : p.shape === 'basin' ? 'Carving the bowl from the block' : 'Setting the top into its steel frame'];
    return [3, p.shape === 'basin' ? 'Carved from the stone you chose.' : 'Every vein you see comes from the cut you chose.'];
  }

  function poses(R) {
    // Where the camera goes: over the slab, closer over the cut, then the studio's own framing.
    const st = app.stone(), cam = app.camera, ctl = app.controls;
    const p0 = { pos: cam.position.clone(), tgt: ctl.target.clone() };
    app.frameCamera();
    const p3 = { pos: cam.position.clone(), tgt: ctl.target.clone() };
    cam.position.copy(p0.pos); ctl.target.copy(p0.tgt);
    // Slab centre in the layout frame (same transform as the slab mesh).
    const c = R.slab.position;
    const span = Math.max(st.w, st.h) * 0.62;
    const dist = span / Math.tan(app.camera.fov * Math.PI / 360) / Math.min(1, Math.max(cam.aspect, 0.6));
    const p1 = { pos: new THREE.Vector3(c.x, dist, c.z + dist * 0.22), tgt: new THREE.Vector3(c.x, 0, c.z) };
    const e = layoutExtents(app.layout(), 0), mx = (e.x0 + e.x1) / 2, mz = (e.y0 + e.y1) / 2;
    const half = Math.max(e.x1 - e.x0, (e.y1 - e.y0) * Math.max(cam.aspect, 0.6)) * 0.62;
    const d2 = half / Math.tan(app.camera.fov * Math.PI / 360) / Math.min(1, Math.max(cam.aspect, 0.6));
    const p2 = { pos: new THREE.Vector3(mx, d2 * 0.86, mz + d2 * 0.5), tgt: new THREE.Vector3(mx, 0, mz) };
    return [p0, p1, p2, p3];
  }

  function lerpPose(a, b, k) {
    app.camera.position.lerpVectors(a.pos, b.pos, k);
    app.controls.target.lerpVectors(a.tgt, b.tgt, k);
    app.camera.lookAt(app.controls.target);
  }

  function apply(t) {
    const R = run.rig, [P0, P1, P2, P3] = run.poses;
    // Camera
    if (t < T.mark) lerpPose(P0, P1, ease(seg(t, 0, T.mark)));
    else if (t < T.clear) lerpPose(P1, P2, ease(seg(t, T.mark + 0.3, T.clear)));
    else lerpPose(P2, P3, ease(seg(t, T.clear, T.fold + 1.6)));
    // Cut lines draw in, then fade as the parts lift
    R.lineMat.opacity = Math.min(seg(t, 0.6, T.mark), 1 - seg(t, T.cut, T.clear));
    // Lift the parts free and part them a little (the saw cuts), slab dims and clears
    const lift = ease(seg(t, T.mark + 0.2, T.cut));
    const clear = ease(seg(t, T.cut, T.clear + 0.3));
    R.slabMat.opacity = 1 - clear;
    R.slabMat.color.setScalar(1 - 0.35 * lift);
    R.slab.visible = R.slabMat.opacity > 0.01;
    const fold = seg(t, T.fold, T.done - 0.6);
    // Rise to working height while folding
    const base = SLAB_T + 0.5 + lift * 40;
    if (R.kind === 'side') {
      // Lift well clear, then lower the top into its steel tray.
      const up = ease(seg(t, T.clear - 0.2, T.fold + 0.8)), settle = ease(seg(t, T.fold + 1.4, T.done - 0.3));
      const hover = R.H + 2 + 160;
      R.lift.position.y = base + up * (hover - base) - settle * 160;
    } else {
      const rise = ease(seg(t, T.clear - 0.2, T.fold + 1.2));
      R.lift.position.y = base + rise * (R.H - base);
    }
    for (const h of R.hinges) {
      const k = ease(seg(fold, h.delay, h.delay + 0.48));
      const spread = lift * (1 - ease(seg(fold, h.delay, h.delay + 0.3)));
      h.obj.position.set(h.base.x + h.spread[0] * spread, h.base.y, h.base.z + h.spread[1] * spread);
      h.obj.rotation[h.axis] = h.angle * k;
    }
    // Hand over to the finished model
    const swap = seg(t, T.done - 0.5, T.done + 0.4);
    const model = app.model;
    if (R.kind === 'side') {
      // The frame fades in under the top as it settles.
      model.group.visible = t > T.fold;
      model.group.traverse(o => { if (o.isMesh && o.material === app.steelMat) o.visible = true; });
      model.stone[0].visible = swap >= 1;
      app.steelMat.transparent = true; app.steelMat.opacity = ease(seg(t, T.fold, T.done));
      R.mat.opacity = 1 - seg(t, T.done, T.done + 0.3);
    } else if (R.kind === 'basin') {
      model.group.visible = t > T.fold + 0.8;
      model.group.traverse(o => { if (o.isMesh) { o.material.transparent = true; } });
      app.stoneMat.opacity = ease(seg(t, T.fold + 0.8, T.done));
      R.mat.opacity = 1 - ease(seg(t, T.fold + 0.8, T.done));
    } else {
      model.group.visible = swap > 0;
      app.stoneMat.transparent = swap < 1; app.stoneMat.opacity = swap;
      R.mat.opacity = 1 - swap;
    }
    R.lift.visible = R.mat.opacity > 0.01;
    // Caption + steps
    const [i, text] = captionFor(t);
    if (caption.dataset.text !== text) {
      caption.dataset.text = text;
      caption.classList.remove('in'); void caption.offsetWidth; caption.textContent = text; caption.classList.add('in');
    }
    steps.forEach((el, k) => el.classList.toggle('on', k <= i));
  }

  function cleanup() {
    if (!run) return;
    app.frameHooks.delete(run.hook);
    app.scene.remove(run.rig.rig);
    run.rig.rig.traverse(o => { o.geometry?.dispose?.(); });
    run.rig.mat.dispose(); run.rig.slabMat.dispose(); run.rig.lineMat.dispose();
    app.stoneMat.transparent = false; app.stoneMat.opacity = 1; app.stoneMat.needsUpdate = true;
    app.steelMat.transparent = false; app.steelMat.opacity = 1;
    const model = app.model;
    if (model) { model.group.visible = true; model.group.traverse(o => { if (o.isMesh) o.visible = true; }); }
    app.floor.material.opacity = 0.16;
    run = null;
  }

  async function play() {
    if (!app.HAS_GL || !app.model) return;
    cleanup();
    const tex = await app.slabTexture(app.stone());
    const rig = buildRig(tex);
    app.scene.add(rig.rig);
    app.setMode('vein');
    app.controls.autoRotate = false;
    ui.hidden = false; ui.classList.remove('done');
    const labels = { box: ['The slab', 'The cut', 'The mitre', 'Your piece'], side: ['The slab', 'The cut', 'The frame', 'Your piece'], basin: ['The slab', 'The block', 'The carving', 'Your piece'] }[app.piece().shape];
    steps.forEach((el, i) => { el.textContent = labels[i]; el.classList.remove('on'); });
    if (window.innerWidth < 900) window.scrollTo({ top: 0, behavior: 'smooth' });
    run = { rig, t: 0, poses: poses(rig) };
    app.controls.minDistance = 0; app.controls.maxDistance = Infinity; // the slab view is further out than the piece view
    app.setLightsFor(Math.max(app.stone().w, app.stone().h) * 0.75);
    app.floor.material.opacity = 0.1;
    app.model.group.visible = false;
    const total = app.reducedMotion() ? T.end : 0;
    run.t = total;
    run.hook = dt => {
      if (!run) return;
      if (!run.paused) run.t = Math.min(T.end, run.t + dt);
      apply(run.t);
      app.refreshShadows(); // parts are moving
      if (run.t >= T.end) finish();
    };
    app.frameHooks.add(run.hook);
  }

  function finish() {
    const last = run;
    app.frameHooks.delete(last.hook);
    cleanup();
    app.frameCamera();
    app.setMode('vein-done');
    app.controls.autoRotate = true; app.controls.autoRotateSpeed = 0.9;
    ui.classList.add('done');
  }

  function close() {
    cleanup();
    ui.hidden = true; ui.classList.remove('done');
    caption.dataset.text = '';
    app.controls.autoRotateSpeed = 0.6;
    app.setMode('studio');
    app.frameCamera();
  }

  $('#vein-open').addEventListener('click', play);
  $('#vein-replay').addEventListener('click', play);
  $('#vein-close').addEventListener('click', close);
  // Any change to the design returns to the studio with it.
  ['model', 'stone'].forEach(ev => app.on(ev, () => { if (app.mode === 'vein' || app.mode === 'vein-done') close(); }));
  // Test hook (design.html?debug=1): jump to a moment and hold it.
  const seek = (t, pause = true) => { if (run) { run.t = t; run.paused = pause; } };
  return { play, close, seek, get running() { return !!run; } };
}
