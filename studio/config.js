// Prime Piece Design Studio — product + slab data.
//
// This is the only file that needs editing to run the studio day to day:
//   - STONES: one entry per physical slab in the workshop. Photograph the slab square-on in even
//     light, crop to the stone, save it in studio/slabs/, and enter its real size in millimetres.
//     `reserved` lists areas already cut or promised (x, y from the slab photo's top-left corner,
//     in mm) so nobody can place a piece over them. `finish` is 'polished' (default) or 'honed'.
//     `picks` are James's picks: the best spots on the slab (centre of the top, in mm), shown to
//     customers as markers with James's note. To find a spot's x/y, open design.html?edit=1 and
//     click the slab: the coordinates are copied, ready to paste here.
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
  // Sizes below are estimates from the photos: replace w/h with each slab's measured size.
  // Picks are starter placeholders: James to rewrite in his own words.
  { id: 'carrara',         name: 'Carrara',         type: 'White marble',        tier: 'classic', w: 3000, h: 1890,
    desc: 'Cool white ground with fine grey veining raking across on the diagonal.', reserved: [],
    picks: [
      { x: 1350, y: 1040, title: 'Calm diagonal rake', note: 'Fine grey veins raking evenly across. The classic, quiet Carrara look.' },
      { x: 750,  y: 570,  title: 'More movement', note: 'Denser veining up here gives the top a bit more energy.' },
    ] },
  { id: 'calacatta-gold',  name: 'Calacatta Gold',  type: 'White & gold marble', tier: 'premium', w: 2400, h: 1350,
    desc: 'Warm ivory broken into large clasts by soft gold and taupe veins.', reserved: [],
    picks: [
      { x: 1200, y: 610, title: 'Gold through the centre', note: 'Two gold veins cross right through the middle of the top.' },
      { x: 480,  y: 950, title: 'Bright and quiet', note: 'Big white clasts with softer veining. Lighter and cleaner.' },
    ] },
  { id: 'nero-marquina',   name: 'Nero Marquina',   type: 'Black marble',        tier: 'premium', w: 1500, h: 1500,
    desc: 'Deep black with a bright white web of fine veining.', reserved: [],
    picks: [
      { x: 1100, y: 330, title: 'The brightest web', note: 'The densest white veining on the slab. The most dramatic cut.' },
      { x: 600,  y: 850, title: 'The swirl', note: 'A rare swirl in the stone, right in your top. A true one-off.' },
    ] },
  { id: 'calacatta-viola', name: 'Calacatta Viola', type: 'White & violet marble', tier: 'rare', w: 3200, h: 1600,
    desc: 'Bold white breccia set in rivers of plum, burgundy and charcoal.', reserved: [],
    picks: [
      { x: 1450, y: 800,  title: 'The plum river', note: 'The heaviest burgundy and plum runs straight through the middle.' },
      { x: 2650, y: 1250, title: 'Framed white', note: 'A big clean white clast framed in plum. Bold but balanced.' },
    ] },
  { id: 'amazonite',       name: 'Amazonite',       type: 'Quartzite',           tier: 'rare',    w: 1800, h: 1013,
    desc: 'Turquoise crystal fields in a silver-grey matrix, laced with white.', reserved: [],
    picks: [
      { x: 1080, y: 700, title: 'Richest turquoise', note: 'The deepest, brightest turquoise crystals on the slab.' },
      { x: 900,  y: 380, title: 'Turquoise and silver', note: 'Turquoise fields either side of a silver channel.' },
    ] },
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
    // Mitre layouts to offer, in order of preference (see MATCH_STYLES in layout.js).
    matching: ['cross', 'band'],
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
    matching: ['band', 'cross'],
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
