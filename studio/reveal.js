// Prime Piece Design Studio — "Reveal My One-of-One".
//
// A full-screen, editorial presentation of the customer's configured piece: the live 3D model
// (same scene, same cut) under softer light with a slow cinematic camera move, their design
// details, and Request / Save / Share / Continue. "Save My Design" renders a 1080 × 1350 branded
// image of their actual piece. Nothing about the design changes; Continue returns to the studio.
import { MATCH_STYLES } from './layout.js';

const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function initReveal(app) {
  const { THREE } = app;
  const $ = s => document.querySelector(s);
  const root = $('#reveal'), stage = $('#rv-stage');
  let session = null;

  function heroPose(aspect) {
    const box = new THREE.Box3().setFromObject(app.model.group);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const fov = app.camera.fov * Math.PI / 180;
    const dist = sphere.radius / Math.sin(fov / 2) / Math.min(1, Math.max(aspect, 0.55)) * 1.08;
    const tgt = new THREE.Vector3(0, box.max.y * 0.46, 0);
    const dir = new THREE.Vector3(0.82, 0.46, 1).normalize();
    return { pos: tgt.clone().addScaledVector(dir, dist), tgt, dist, r: sphere.radius };
  }

  function fillSpecs() {
    const p = app.piece(), st = app.stone(), s = app.size(), sp = app.specLines(), pick = app.picks()[app.activePick];
    const rows = [
      ['Piece', p.name],
      ['Stone', `${st.name} · ${st.type}`],
      ['Dimensions', `${s.label} mm`],
      ['Cut', pick ? `James's pick · ${app.pickLabel(pick)}` : `From the ${st.name} slab, at ${Math.round(app.state.cx)}, ${Math.round(app.state.cy)} mm`],
      p.shape === 'box' ? ['Vein matching', MATCH_STYLES[app.layout().style].label] : null,
      ['Design', `No. ${app.designNumber()}`],
    ].filter(Boolean);
    $('#rv-specs').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${app.escHtml(v)}</dd></div>`).join('');
    $('#rv-no').textContent = `No. ${app.designNumber()}`;
  }

  function open() {
    if (!app.HAS_GL || !app.model || session) return;
    fillSpecs();
    const cam = app.camera, ctl = app.controls;
    session = {
      cam: { pos: cam.position.clone(), tgt: ctl.target.clone(), min: ctl.minDistance, max: ctl.maxDistance, rotate: ctl.autoRotate, speed: ctl.autoRotateSpeed },
      light: { key: app.key.intensity, hemi: app.hemi.intensity, floor: app.floor.material.opacity, exp: app.renderer.toneMappingExposure },
      t: 0,
    };
    root.hidden = false;
    document.documentElement.classList.add('rv-open');
    requestAnimationFrame(() => root.classList.add('in'));
    session.pr = app.renderer.getPixelRatio();
    app.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    session.unmount = app.mountCanvas(stage);
    app.setMode('reveal');
    // Softer, gallery light.
    app.key.intensity = 1.05; app.hemi.intensity = 0.55; app.floor.material.opacity = 0.2;
    app.renderer.toneMappingExposure = 0.96;
    const hero = heroPose(app.camera.aspect);
    app.setLightsFor(hero.r);
    ctl.minDistance = hero.dist * 0.5; ctl.maxDistance = hero.dist * 1.8;
    ctl.autoRotate = false;
    // Open close on the stone, then draw back and around to the hero view.
    const start = hero.tgt.clone().add(new THREE.Vector3(-0.55, 0.62, 0.58).normalize().multiplyScalar(hero.dist * 0.42));
    start.y = Math.max(start.y, hero.tgt.y + hero.r * 0.35);
    session.from = { pos: start, tgt: hero.tgt.clone().add(new THREE.Vector3(0, hero.r * 0.15, 0)) };
    session.to = hero;
    const dur = app.reducedMotion() ? 0.01 : 4.6;
    session.hook = dt => {
      if (!session || session.done) return;
      session.t = Math.min(1, session.t + dt / dur);
      const k = ease(session.t);
      // Arc around the piece rather than a straight line.
      const a = session.from.pos.clone().sub(hero.tgt), b = session.to.pos.clone().sub(hero.tgt);
      const sa = new THREE.Spherical().setFromVector3(a), sb = new THREE.Spherical().setFromVector3(b);
      const s = new THREE.Spherical(sa.radius + (sb.radius - sa.radius) * k, sa.phi + (sb.phi - sa.phi) * k, sa.theta + (sb.theta - sa.theta) * k);
      cam.position.copy(hero.tgt).add(new THREE.Vector3().setFromSpherical(s));
      ctl.target.lerpVectors(session.from.tgt, session.to.tgt, k);
      if (session.t >= 1) { session.done = true; ctl.autoRotate = true; ctl.autoRotateSpeed = 0.35; }
    };
    app.frameHooks.add(session.hook);
    setTimeout(() => $('#rv-request').focus({ preventScroll: true }), 50);
  }

  function close() {
    if (!session) return;
    const s = session; session = null;
    app.frameHooks.delete(s.hook);
    root.classList.remove('in');
    document.documentElement.classList.remove('rv-open');
    s.unmount();
    app.renderer.setPixelRatio(s.pr); app.resize();
    Object.assign(app.controls, { minDistance: s.cam.min, maxDistance: s.cam.max, autoRotate: s.cam.rotate, autoRotateSpeed: s.cam.speed });
    app.camera.position.copy(s.cam.pos); app.controls.target.copy(s.cam.tgt);
    app.key.intensity = s.light.key; app.hemi.intensity = s.light.hemi; app.floor.material.opacity = s.light.floor;
    app.renderer.toneMappingExposure = s.light.exp;
    app.setMode('studio');
    app.frameCamera();
    root.hidden = true;
    $('#reveal-open')?.focus({ preventScroll: true });
  }

  // ── The saved image: 1080 × 1350, like a campaign photograph ──
  async function poster() {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { await Promise.all(['400 66px "Cormorant Garamond"', 'italic 400 28px "Cormorant Garamond"', '500 16px "Inter Tight"', '400 16px "Inter Tight"'].map(f => document.fonts.load(f))); } catch (_) {}
    // Ground: warm ivory with a soft glow behind the piece.
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#f9f6f0'); bg.addColorStop(1, '#ece5d8');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, 520, 40, W / 2, 520, 620); glow.addColorStop(0, 'rgba(255,255,255,0.85)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);

    // The piece, rendered fresh at poster size from the hero angle.
    const r = app.renderer, cam = app.camera, ctl = app.controls;
    const keep = { pr: r.getPixelRatio(), size: r.getSize(new THREE.Vector2()), aspect: cam.aspect, pos: cam.position.clone(), tgt: ctl.target.clone() };
    // Rendered at twice the final size and scaled down (supersampling) with a finer shadow map:
    // slower, but it's a single frame and the result is the cleanest the browser can make.
    const RW = 1080, RH = 820, SS = 2;
    r.setPixelRatio(1); r.setSize(RW * SS, RH * SS, false);
    const keyShadow = app.key.shadow, mapWas = keyShadow.mapSize.x;
    keyShadow.mapSize.set(4096, 4096); keyShadow.map?.dispose(); keyShadow.map = null; app.refreshShadows();
    cam.aspect = RW / RH; cam.updateProjectionMatrix();
    const hero = heroPose(cam.aspect);
    cam.position.copy(hero.pos).sub(hero.tgt).multiplyScalar(0.84).add(hero.tgt); cam.lookAt(hero.tgt);
    r.render(app.scene, cam);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(r.domElement, 0, 150, RW, RH);
    keyShadow.mapSize.set(mapWas, mapWas); keyShadow.map?.dispose(); keyShadow.map = null; app.refreshShadows();
    r.setPixelRatio(keep.pr); r.setSize(keep.size.x, keep.size.y, false);
    cam.aspect = keep.aspect; cam.position.copy(keep.pos); ctl.target.copy(keep.tgt); cam.updateProjectionMatrix();
    app.resize();

    // Type.
    const ink = '#2c2a26', soft = '#6f675c', gold = '#a8854a';
    const spaced = (text, x, y, spacing, align = 'center') => {
      const chars = [...text], widths = chars.map(ch => g.measureText(ch).width);
      const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
      let cx = align === 'center' ? x - total / 2 : x;
      chars.forEach((ch, i) => { g.fillText(ch, cx, y); cx += widths[i] + spacing; });
    };
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = ink; g.font = '400 30px "Cormorant Garamond", serif';
    spaced('PRIME PIECE', W / 2, 96, 11);
    g.fillStyle = gold; g.font = '500 13px "Inter Tight", sans-serif';
    spaced(`ONE OF ONE  ·  NO. ${app.designNumber()}`, W / 2, 130, 3.2);
    g.fillStyle = gold; g.fillRect(W / 2 - 36, 1002, 72, 1.5);
    g.textAlign = 'center';
    g.fillStyle = ink; g.font = '400 66px "Cormorant Garamond", serif';
    g.fillText('Yours. And Yours Alone.', W / 2, 1078);
    const p = app.piece(), st = app.stone(), s = app.size();
    g.font = '500 20px "Inter Tight", sans-serif'; g.fillStyle = ink;
    g.fillText(`${p.name}  ·  ${st.name}`, W / 2, 1130);
    g.font = '400 17px "Inter Tight", sans-serif'; g.fillStyle = soft;
    const pick = app.picks()[app.activePick];
    g.fillText(`${s.label} mm${p.shape === 'box' ? '  ·  ' + MATCH_STYLES[app.layout().style].short : ''}${pick ? '  ·  ' + app.pickLabel(pick) : ''}`, W / 2, 1162);
    g.font = 'italic 400 28px "Cormorant Garamond", serif'; g.fillStyle = ink;
    g.fillText('Designed by You. Crafted by James.', W / 2, 1238);
    g.textAlign = 'left'; g.fillStyle = soft; g.font = '500 12px "Inter Tight", sans-serif';
    spaced('PRIMEPIECE.CO.NZ  ·  HANDCRAFTED IN AUCKLAND', W / 2, 1300, 2.6);
    return c;
  }

  async function save() {
    const btn = $('#rv-save'); btn.disabled = true;
    try {
      const c = await poster();
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.93));
      const name = `prime-piece-one-of-one-${app.designNumber().toLowerCase()}.jpg`;
      const file = new File([blob], name, { type: 'image/jpeg' });
      if (app.isPhone() && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'My one-of-one — Prime Piece', text: app.designUrl() }); } catch (_) {}
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        app.toast('Your design image is saved');
      }
    } finally { btn.disabled = false; }
  }

  $('#reveal-open').addEventListener('click', open);
  $('#vein-reveal')?.addEventListener('click', () => { app.vein?.close(); open(); });
  $('#rv-continue').addEventListener('click', close);
  $('#rv-close').addEventListener('click', close);
  $('#rv-request').addEventListener('click', () => app.openRequest());
  $('#rv-share').addEventListener('click', () => app.shareDesign());
  $('#rv-save').addEventListener('click', save);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && session && !document.querySelector('dialog[open]')) close(); });
  return { open, close, poster, get open_() { return !!session; } };
}
