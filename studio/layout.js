// Prime Piece Design Studio — the cutting layout.
//
// How each piece is physically cut from the slab. Everything here is in millimetres, in the
// layout's own frame: the centre of the top piece is (0, 0), x runs across the slab and y runs
// down the slab photo. studio.js places this layout on the slab (centre + rotation) and the 3D
// model samples the slab photo through exactly these rectangles, so what the customer sees on
// the piece is what will be cut — no mirrored or invented stone.

// Width of stone lost to the saw blade between two adjacent pieces.
export const KERF = 4;

// Mitred box pieces (plinths) can be laid out two ways. A flat slab can't make every edge of a
// box continuous, so each style is honest about which edges match.
export const MATCH_STYLES = {
  cross: {
    label: 'Over the top edges',
    short: 'Top edges matched',
    detail: 'Each side is cut from the stone directly beside the top, so the veins run unbroken over all four top edges. The upright corners are joined from different parts of the slab.',
  },
  band: {
    label: 'Around the corners',
    short: 'Corners matched',
    detail: 'The four sides are cut as one continuous strip, so the veins wrap around three of the upright corners. The front top edge is matched; the other top edges are joined.',
  },
};

// Parts of the layout. rect = [x0, y0, x1, y1] in layout mm.
export function cutLayout(piece, size, style) {
  if (piece.shape === 'box') {
    const { L, W, H } = size, K = KERF;
    const top = { id: 'top', label: 'Top', rect: [-L / 2, -W / 2, L / 2, W / 2] };
    if (style === 'band') {
      const y0 = W / 2 + K, y1 = y0 + H;
      return { style, shape: 'rect', parts: [
        top,
        { id: 'front', label: 'Front', rect: [-L / 2, y0, L / 2, y1] },
        { id: 'right', label: 'Right', rect: [L / 2 + K, y0, L / 2 + K + W, y1] },
        { id: 'back', label: 'Back', rect: [L / 2 + 2 * K + W, y0, L / 2 + 2 * K + W + L, y1] },
        { id: 'left', label: 'Left', rect: [-L / 2 - K - W, y0, -L / 2 - K, y1] },
      ] };
    }
    return { style: 'cross', shape: 'rect', parts: [
      top,
      { id: 'front', label: 'Front', rect: [-L / 2, W / 2 + K, L / 2, W / 2 + K + H] },
      { id: 'back', label: 'Back', rect: [-L / 2, -W / 2 - K - H, L / 2, -W / 2 - K] },
      { id: 'right', label: 'Right', rect: [L / 2 + K, -W / 2, L / 2 + K + H, W / 2] },
      { id: 'left', label: 'Left', rect: [-L / 2 - K - H, -W / 2, -L / 2 - K, W / 2] },
    ] };
  }
  // Side table top: one disc. Basin: the face of the block it's carved from.
  const r = size.D / 2;
  return { style: piece.shape === 'basin' ? 'block' : 'disc', shape: 'circle', r,
    parts: [{ id: 'top', label: piece.shape === 'basin' ? 'Block' : 'Top', rect: [-r, -r, r, r], circle: true }] };
}

// Where a point on the finished box surface comes from in the layout.
// x, z: across / towards the front, centred; up: height from the floor; face: which face.
export function boxSurfaceToLayout(style, L, W, H, x, up, z, face) {
  const K = KERF, down = H - up;
  if (face === 'top' || face === 'bottom') return [x, z];
  if (style === 'band') {
    const y = W / 2 + K + down;
    if (face === 'front') return [x, y];
    if (face === 'right') return [L / 2 + K + (W / 2 - z), y];
    if (face === 'back') return [L / 2 + 2 * K + W + (L / 2 - x), y];
    return [-L / 2 - K - (W / 2 - z), y]; // left
  }
  if (face === 'front') return [x, W / 2 + K + down];
  if (face === 'back') return [x, -W / 2 - K - down];
  if (face === 'right') return [L / 2 + K + down, z];
  return [-L / 2 - K - down, z]; // left
}

// Layout mm → slab mm for a placement (centre cx, cy; rotation in degrees).
export function toSlab(cx, cy, rot, lx, ly) {
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  return [cx + lx * c - ly * s, cy + lx * s + ly * c];
}

// Bounding box of every part once rotated, relative to the placement centre.
export function layoutExtents(layout, rot) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of layout.parts) {
    for (const [lx, ly] of corners(p.rect)) {
      const [x, y] = toSlab(0, 0, rot, lx, ly);
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return { x0, y0, x1, y1 };
}

// Axis-aligned box of one part on the slab.
export function partBounds(part, cx, cy, rot) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [lx, ly] of corners(part.rect)) {
    const [x, y] = toSlab(cx, cy, rot, lx, ly);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

export function fits(layout, rot, slab) {
  const e = layoutExtents(layout, rot);
  return e.x1 - e.x0 <= slab.w + 0.5 && e.y1 - e.y0 <= slab.h + 0.5;
}

const corners = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// A cut list James can work from: each part's size, centre on the slab photo and rotation.
export function cutList(layout, size, cx, cy, rot) {
  return layout.parts.map(p => {
    const [x0, y0, x1, y1] = p.rect;
    const [mx, my] = toSlab(cx, cy, rot, (x0 + x1) / 2, (y0 + y1) / 2);
    const dims = p.circle ? `Ø${Math.round(x1 - x0)}` : `${Math.round(x1 - x0)} × ${Math.round(y1 - y0)}`;
    return `${p.label} ${dims} mm, centre ${Math.round(mx)}, ${Math.round(my)} mm`;
  });
}
