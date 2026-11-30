// Prime Piece Design Studio — product + slab data.
//
// This is the only file that needs editing to run the studio day to day:
//   - STONES: one entry per physical slab in the workshop. Photograph the slab square-on in even
//     light, crop to the stone, save it in studio/slabs/, and enter its real size in millimetres.
//     `reserved` lists areas already cut or promised (x, y from the slab photo's top-left corner,
//     in mm) so nobody can place a piece over them. `finish` is 'polished' (default) or 'honed'.
//     `character` sets how the stone meets light: 'white-marble', 'dark-marble', 'breccia',
//     'quartzite' or 'onyx' (render.js STONE_LOOKS). It never changes the stone's colour or veining.
//     `picks` are James's picks: his favourite cuts on the slab. Each has x/y (centre of the top,
//     in mm), a `type` from PICK_TYPES (or your own `label`), and a `quote` in James's words.
//     Optional: `rot` (0/90/180/270), `style` ('cross' or 'band' for plinths) and `pieces` (which
//     pieces it suits, e.g. ['coffee']; leave it out to show the pick for every piece).
//     To find a spot's x/y, open design.html?edit=1 and click the slab: it's copied, ready to paste.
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

// James's pick types and how they're titled to customers. Add your own freely.
export const PICK_TYPES = {
  favourite: "James's Favourite",
  statement: 'The Statement Cut',
  quiet:     'The Quiet Luxury Cut',
  waterfall: 'The Waterfall Pick',
};

export const TIERS = {
  classic: { label: 'Classic', mult: 1,    marks: '$'   },
  premium: { label: 'Premium', mult: 1.15, marks: '$$'  },
  rare:    { label: 'Rare',    mult: 1.35, marks: '$$$' },
};

// w/h: the slab's real size in mm (the photo is stretched to exactly this).
export const STONES = [
  // Sizes below are estimates from the photos: replace w/h with each slab's measured size.
  // Picks are starter placeholders: James to rewrite in his own words.
  { id: 'carrara',         name: 'Carrara',         type: 'White marble',        character: 'white-marble', tier: 'classic', w: 3000, h: 1890,
    desc: 'Cool white ground with fine grey veining raking across on the diagonal.', reserved: [],
    picks: [
      { x: 1350, y: 1040, type: 'quiet', quote: 'Fine grey veins raking evenly across. Calm, classic Carrara at its very best.' },
      { x: 750,  y: 570,  type: 'waterfall', pieces: ['coffee', 'plinth'], quote: 'The denser veining up here really comes alive running over the mitred edges.' },
    ] },
  { id: 'calacatta-gold',  name: 'Calacatta Gold',  type: 'White & gold marble', character: 'white-marble', tier: 'premium', w: 2400, h: 1350,
    desc: 'Warm ivory broken into large clasts by soft gold and taupe veins.', reserved: [],
    picks: [
      { x: 1200, y: 610, type: 'favourite', quote: 'I love the way two gold veins cross right through the middle of the top.' },
      { x: 480,  y: 950, type: 'quiet', quote: 'Big white clasts and softer veining. Bright, calm and beautifully understated.' },
    ] },
  { id: 'nero-marquina',   name: 'Nero Marquina',   type: 'Black marble',        character: 'dark-marble', tier: 'premium', w: 1500, h: 1500,
    desc: 'Deep black with a bright white web of fine veining.', reserved: [],
    picks: [
      { x: 1100, y: 330, type: 'statement', quote: 'The densest white web on the slab. This one stops people in their tracks.' },
      { x: 600,  y: 850, type: 'favourite', quote: "There's a rare swirl in the stone right here. A true one-off." },
    ] },
  { id: 'calacatta-viola', name: 'Calacatta Viola', type: 'White & violet marble', character: 'breccia', tier: 'rare', w: 3200, h: 1600,
    desc: 'Bold white breccia set in rivers of plum, burgundy and charcoal.', reserved: [],
    picks: [
      { x: 1450, y: 800, type: 'statement', pieces: ['coffee'], quote: 'Heavy plum and burgundy rivers straight through. Perfect for a bold, sculptural coffee table.' },
      { x: 2300, y: 800, type: 'waterfall', pieces: ['coffee', 'plinth'], quote: 'These plum veins would look incredible wrapping over the mitred edges.' },
      { x: 2650, y: 1250, type: 'quiet', pieces: ['side', 'basin'], quote: 'One big clean white clast framed in plum. Bold, but balanced.' },
    ] },
  { id: 'amazonite',       name: 'Amazonite',       type: 'Quartzite',           character: 'quartzite', tier: 'rare',    w: 1800, h: 1013,
    desc: 'Turquoise crystal fields in a silver-grey matrix, laced with white.', reserved: [],
    picks: [
      { x: 1080, y: 700, type: 'favourite', quote: 'The deepest, brightest turquoise on the slab. I love this section.' },
      { x: 900,  y: 380, type: 'quiet', quote: 'Softer turquoise fields either side of a silver channel.' },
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
