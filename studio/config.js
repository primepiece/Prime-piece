// Prime Piece Design Studio — product + slab data.
//
// This is the only file that needs editing to run the studio day to day:
//   - STONES: one entry per physical slab in the workshop. Photograph the slab square-on in even
//     light, crop to the stone, save it in studio/slabs/, and enter its real size in millimetres.
//     `reserved` lists areas already cut or promised (x, y from the slab photo's top-left corner,
//     in mm) so nobody can place a piece over them. `finish` is 'polished' (default) or 'honed'.
//     For a true-to-life result: shoot the whole slab landscape, straight-on, in daylight or under
//     even diffused light with no glare, and export at least 5000px wide (that's ~0.5 mm per pixel
//     on a 2.4 m slab). The studio stretches the photo to exactly w × h mm, so the veining on the
//     3D piece is life-size.
//   - PIECES: the sizes offered and the base price for each (Classic-tier stone). Premium and
//     Rare stones multiply the base price by the TIERS multiplier.
//
// Prices marked "real" match a piece currently or previously listed on the site. Prices marked
// "estimate" are placeholders for James to confirm before the studio goes live.

// While true, the studio tells customers the slabs shown are samples, not current stock.
export const SAMPLE_SLABS = true;

export const TIERS = {
  classic: { label: 'Classic', mult: 1,    marks: '$'   },
  premium: { label: 'Premium', mult: 1.15, marks: '$$'  },
  rare:    { label: 'Rare',    mult: 1.35, marks: '$$$' },
};

// w/h: the slab's real size in mm (the photo is stretched to exactly this).
export const STONES = [
  { id: 'maroon-magic',  name: 'Maroon Magic',  type: 'Burgundy marble',      tier: 'classic', w: 2400, h: 1600,
    desc: 'Deep oxblood ground cracked with ivory veins.', reserved: [] },
  { id: 'silver-drift',  name: 'Silver Drift',  type: 'White marble',         tier: 'classic', w: 2400, h: 1600,
    desc: 'Soft white with grey veining drifting on the diagonal.', reserved: [] },
  { id: 'blush-granite', name: 'Blush Granite', type: 'White granite',        tier: 'classic', w: 2400, h: 1600,
    desc: 'Chalk-white stone with a fine web of lilac and charcoal lines.', reserved: [] },
  { id: 'emerald-vein',  name: 'Emerald Vein',  type: 'Deep green marble',    tier: 'premium', w: 2400, h: 1600,
    desc: 'Forest green packed with bright white crystalline veining.',
    reserved: [{ x: 1650, y: 0, w: 750, h: 900, label: 'Reserved' }] },
  { id: 'lava-vein',     name: 'Lava Vein',     type: 'Black & gold marble',  tier: 'premium', w: 2400, h: 1600,
    desc: 'Near-black stone with gold and white veins torn across it.', reserved: [] },
  { id: 'teal-tide',     name: 'Teal Tide',     type: 'Teal quartzite',       tier: 'premium', w: 2400, h: 1600,
    desc: 'Cool sea-green bands washing across a pale ground.', reserved: [] },
  { id: 'pink-storm',    name: 'Pink Storm',    type: 'Rose & grey marble',   tier: 'rare',    w: 2400, h: 1600,
    desc: 'Wild bands of rose, rust and storm grey.', reserved: [] },
  { id: 'jade-cloud',    name: 'Jade Cloud',    type: 'Green onyx',           tier: 'rare',    w: 2400, h: 1600,
    desc: 'Translucent lime-jade onyx crossed by honey-coloured fault lines.', reserved: [] },
].map(s => ({ ...s, img: `studio/slabs/${s.id}.jpg`, thumb: `studio/slabs/${s.id}-thumb.jpg` }));

const AUCKLAND = 'Auckland delivery · NZ freight';

export const PIECES = {
  coffee: {
    name: 'Coffee Table Plinth', icon: 'coffee', shape: 'box',
    blurb: 'Mitred from one slab, so the veining runs unbroken over every edge.',
    lead: 'Handcrafted in 2–3 weeks', delivery: AUCKLAND,
    sizes: [
      { label: '800 × 650 × 300',  L: 800,  W: 650, H: 300, price: 3400 },   // estimate
      { label: '950 × 760 × 300',  L: 950,  W: 760, H: 300, price: 4000 },   // real: Verde Alpi / Green Calacatta tables
      { label: '1100 × 850 × 300', L: 1100, W: 850, H: 300, price: 4700 },   // estimate
    ],
    defaultSize: 1,
  },
  plinth: {
    name: 'Pedestal Plinth', icon: 'plinth', shape: 'box',
    blurb: 'A solid-looking stone column, mitred so the veins wrap the corners.',
    lead: 'Handcrafted in 2–3 weeks', delivery: AUCKLAND,
    sizes: [
      { label: '300 × 300 × 300', L: 300, W: 300, H: 300, price: 1400 },     // real: Rosso Levanto plinth
      { label: '300 × 300 × 550', L: 300, W: 300, H: 550, price: 2900 },     // estimate (Navarro H550 listed at $3,499)
      { label: '300 × 300 × 800', L: 300, W: 300, H: 800, price: 3500 },     // estimate (marble H800 listed at $3,800–4,000)
    ],
    defaultSize: 2,
  },
  side: {
    name: 'Side Table', icon: 'side', shape: 'side',
    blurb: 'A solid stone top set into a black steel tray on a three-leg frame.',
    lead: 'Handcrafted in 2–3 weeks', delivery: AUCKLAND,
    sizes: [
      { label: 'Ø450 × 500 high', D: 450, H: 500, T: 30, price: 490 },       // real: Serpentine Storm / Midnight River
      { label: 'Ø500 × 550 high', D: 500, H: 550, T: 30, price: 580 },       // estimate
    ],
    defaultSize: 0,
  },
  basin: {
    name: 'Vessel Basin', icon: 'basin', shape: 'basin',
    blurb: 'Carved from a single block. Choose the area of stone the bowl is cut from.',
    lead: 'Made to order in 6–8 weeks', delivery: 'Insured NZ-wide delivery',
    sizes: [
      { label: 'Ø430 × 135', D: 430, H: 135, price: 1300 },                  // real range $1,100–2,300 by stone
    ],
    defaultSize: 0,
  },
};

export const PIECE_ORDER = ['coffee', 'plinth', 'side', 'basin'];
