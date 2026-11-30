// Prime Piece Design Studio — furniture geometry, built the way the pieces are made.
// All dimensions in millimetres; y is up from the floor.
import * as THREE from 'three';

// ───────────────────────── Mitred plinth ─────────────────────────
// A plinth is a box of stone panels mitred at 45°. Where two panels meet, the workshop leaves a
// small arris (a narrow 45° bevel) so the edge isn't razor sharp, and the join runs down the
// middle of it as a fine line. Each half of an arris belongs to the panel it was cut from, so it
// takes that panel's stone; the join line is where the two pieces of stone meet.
//
// mapFn(face, x, up, z) → [lx, ly] : where that point of that panel sits in the cutting layout.
export function mitredBox(L, W, H, arris, mapFn, joinShade = 0.84) {
  const h = [L / 2, H / 2, W / 2], c = arris, cy = H / 2;
  const pos = [], loc = [], col = [];
  const FACE = { '0,1': 'right', '0,-1': 'left', '1,1': 'top', '1,-1': 'bottom', '2,1': 'front', '2,-1': 'back' };
  const faceName = (i, s) => FACE[`${i},${s}`];
  const push = (pts, faces, shades, normal) => {
    // pts: 3 points [x,y,z] (centred), faces: face per point, shades per point. Fix winding to normal.
    const [a, b, d] = pts;
    const n = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a))
      .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...d), new THREE.Vector3(...a)));
    let order = [0, 1, 2];
    if (n.dot(normal) < 0) order = [0, 2, 1];
    for (const k of order) {
      const [x, y, z] = pts[k];
      pos.push(x, y + cy, z);
      loc.push(...mapFn(faces[k], x, y + cy, z));
      const sh = shades[k]; col.push(sh, sh, sh);
    }
  };
  const quad = (p, f, s, normal) => { push([p[0], p[1], p[2]], [f[0], f[1], f[2]], [s[0], s[1], s[2]], normal); push([p[0], p[2], p[3]], [f[0], f[2], f[3]], [s[0], s[2], s[3]], normal); };
  const axisVec = (i, s) => { const v = [0, 0, 0]; v[i] = s; return new THREE.Vector3(...v); };

  // Faces (inset by the arris).
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
    const [j, k] = [0, 1, 2].filter(a => a !== i), name = faceName(i, s);
    const corner = (sj, sk) => { const p = [0, 0, 0]; p[i] = s * h[i]; p[j] = sj * (h[j] - c); p[k] = sk * (h[k] - c); return p; };
    quad([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], [name, name, name, name], [1, 1, 1, 1], axisVec(i, s));
  }
  // Arrises: each split along its middle into two halves, one per panel, with the join line between.
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (const s of [1, -1]) for (const t of [1, -1]) {
    const k = 3 - i - j, A = faceName(i, s), B = faceName(j, t);
    const P = (ci, cj, sk) => { const p = [0, 0, 0]; p[i] = ci; p[j] = cj; p[k] = sk * (h[k] - c); return p; };
    const aEdge = sk => P(s * h[i], t * (h[j] - c), sk);
    const mid = sk => P(s * (h[i] - c / 2), t * (h[j] - c / 2), sk);
    const bEdge = sk => P(s * (h[i] - c), t * h[j], sk);
    const n = axisVec(i, s).add(axisVec(j, t)).normalize();
    quad([aEdge(-1), aEdge(1), mid(1), mid(-1)], [A, A, A, A], [1, 1, joinShade, joinShade], n);
    quad([mid(-1), mid(1), bEdge(1), bEdge(-1)], [B, B, B, B], [joinShade, joinShade, 1, 1], n);
  }
  // Corners: the small triangle where three arrises meet (belongs to the top or bottom panel).
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
    const f = sy > 0 ? 'top' : 'bottom';
    const a = [sx * h[0], sy * (h[1] - c), sz * (h[2] - c)], b = [sx * (h[0] - c), sy * h[1], sz * (h[2] - c)], d = [sx * (h[0] - c), sy * (h[1] - c), sz * h[2]];
    push([a, b, d], [f, f, f], [joinShade, joinShade, joinShade], new THREE.Vector3(sx, sy, sz).normalize());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('slabLocal', new THREE.Float32BufferAttribute(loc, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(loc.length), 2));
  g.computeVertexNormals();
  return g;
}

// ───────────────────────── Side table ─────────────────────────
// Stone disc with a small eased top edge, sitting 3 mm below the lip of a powder-coated steel
// tray; three square-tube legs with a triangular brace and floor glides.
export const SIDE_TABLE = { trayWall: 3, gap: 1.5, recess: 3, plate: 4, ease: 2, leg: 20, brace: 15, braceAt: 0.3, legInset: 30, glide: 4 };

export function sideTableStone(R, T, segments) {
  const e = SIDE_TABLE.ease, pts = [new THREE.Vector2(0, T)];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(R - e + Math.sin(a) * e, T - e + Math.cos(a) * e)); }
  pts.push(new THREE.Vector2(R, 0), new THREE.Vector2(0, 0));
  // Lathe faces point outward when the profile runs base → edge → top (inward across the top).
  return new THREE.LatheGeometry(pts.reverse(), segments);
}

export function sideTableFrame(R, H, T, segments, steel) {
  const S = SIDE_TABLE, g = new THREE.Group();
  const rIn = R + S.gap, rOut = rIn + S.trayWall;
  const stoneTop = H - S.recess, stoneBottom = stoneTop - T, plateBottom = stoneBottom - S.plate;
  // Tray: outer wall, inner wall, top lip ring, base plate.
  const wallH = H - plateBottom;
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(rOut, rOut, wallH, segments, 1, true), steel);
  outer.position.y = plateBottom + wallH / 2;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(rIn, rIn, H - stoneBottom, segments, 1, true), steel);
  inner.material = steel.clone(); inner.material.side = THREE.BackSide; inner.position.y = stoneBottom + (H - stoneBottom) / 2;
  const lip = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, segments).rotateX(-Math.PI / 2), steel); lip.position.y = H;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(rOut, rOut, S.plate, segments), steel); plate.position.y = plateBottom + S.plate / 2;
  g.add(outer, inner, lip, plate);
  // Legs and brace.
  const legR = R - S.legInset, legH = plateBottom - S.glide, braceY = H * S.braceAt, legPts = [];
  for (let k = 0; k < 3; k++) {
    const a = (90 + 120 * k) * Math.PI / 180, x = Math.cos(a) * legR, z = Math.sin(a) * legR;
    legPts.push(new THREE.Vector3(x, braceY, z));
    const leg = new THREE.Mesh(new THREE.BoxGeometry(S.leg, legH, S.leg), steel);
    leg.position.set(x, S.glide + legH / 2, z); leg.rotation.y = -a;
    const glide = new THREE.Mesh(new THREE.CylinderGeometry(S.leg * 0.42, S.leg * 0.45, S.glide, 24), new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.8 }));
    glide.position.set(x, S.glide / 2, z);
    g.add(leg, glide);
  }
  for (let k = 0; k < 3; k++) {
    const a = legPts[k], b = legPts[(k + 1) % 3], len = a.distanceTo(b) - S.leg;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, S.brace, S.brace), steel);
    bar.position.copy(a).add(b).multiplyScalar(0.5);
    bar.lookAt(b.x, braceY, b.z); bar.rotateY(Math.PI / 2);
    g.add(bar);
  }
  return { group: g, stoneBottom };
}

// ───────────────────────── Vessel basin ─────────────────────────
// Turned from a solid block: a flat polished rim with small round-overs, 18 mm walls, a deep
// curved bowl, flat base and a 44 mm waste opening. Each profile point is tagged so the stone
// can be mapped honestly (rim exact; carved surfaces indicative, kept within the block).
export const BASIN = { wall: 15, floor: 20, drain: 22, round: 3, baseRatio: 0.4 };

export function basinProfile(D, H) {
  const R = D / 2, B = BASIN, t = B.wall, r = B.round, Rb = R * B.baseRatio, N = 22;
  const P = []; const add = (x, y, kind) => P.push({ r: x, y, kind });
  add(B.drain, 0, 'base');
  add(Rb, 0, 'base');
  // Outer wall: from the base edge, curving out and up to just below the rim.
  // A full, rounded belly like the turned vessels: the wall swells out early and rises steeply.
  for (let i = 1; i <= N; i++) { const a = (i / N) * Math.PI / 2; add(Rb + (R - Rb) * Math.pow(Math.sin(a), 0.62), (H - r) * (1 - Math.cos(a)), 'outer'); }
  // Rim: outer round-over, flat top, inner round-over.
  for (let i = 1; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; add(R - r + Math.cos(a) * r, H - r + Math.sin(a) * r, 'rim'); }
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; add(R - t + r - Math.sin(a) * r, H - r + Math.cos(a) * r, 'rim'); }
  // Inner wall down to the floor of the bowl.
  const Ri = R - t, Rf = Rb - t * 0.4;
  for (let i = N; i >= 0; i--) { const a = (i / N) * Math.PI / 2; add(Rf + (Ri - Rf) * Math.sin(a), B.floor + (H - r - B.floor) * (1 - Math.cos(a)), 'inner'); }
  add(B.drain + 3, B.floor, 'inner');
  // Waste opening: a polished chamfer, then the bore.
  add(B.drain + 1, B.floor - 2, 'hole');
  add(B.drain, B.floor - 4, 'hole');
  add(B.drain, 0, 'hole');
  return { points: P, R, Ri };
}

// Radial position on the block face (mm from centre) for each profile point.
export function basinRho(profile) {
  const { points: P, R, Ri } = profile;
  const d = (a, b) => Math.hypot(a.r - b.r, a.y - b.y);
  const rho = new Array(P.length).fill(0);
  // Outer + base: distance along the surface from the rim, compressed to stay inside the face.
  const firstRim = P.findIndex(p => p.kind === 'rim');
  let s = 0; const sOut = new Array(P.length).fill(0);
  for (let i = firstRim - 1; i >= 0; i--) { s += d(P[i], P[i + 1]); sOut[i] = s; }
  const outLen = s || 1;
  // Inner: distance along the surface from the waste up to the rim, scaled to the inner disc.
  const lastInner = P.map(p => p.kind).lastIndexOf('inner'), firstInner = P.findIndex(p => p.kind === 'inner');
  let si = 0; const sIn = new Array(P.length).fill(0);
  for (let i = lastInner - 1; i >= firstInner; i--) { si += d(P[i], P[i + 1]); sIn[i] = si; }
  const inLen = si || 1;
  P.forEach((p, i) => {
    if (p.kind === 'rim') rho[i] = p.r;
    else if (p.kind === 'outer' || p.kind === 'base') rho[i] = R - sOut[i] * (0.8 * R / outLen); // gentle compression: less stretch
    else if (p.kind === 'inner') rho[i] = BASIN.drain + 3 + sIn[i] * ((Ri - BASIN.drain - 3) / inLen);
    else rho[i] = BASIN.drain;
  });
  return rho;
}
