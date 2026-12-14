# Rosso Levanto: A Bespoke Commission

## v2 (current): faster, stone-isolating grade

`renders/prime-piece-rosso-levanto-commission_v2.mp4`: 20.6 s, cut to a 96 bpm score with every cut on a beat.
In Canva it is video `VAHdv96iGEs`. Not published. Built by `scripts/build.py` and `scripts/audio.py`.

- Same story and lines as v1, in 33 beats: stone 4, design 4, making 8 (one detail a beat, then the top lowered into
  place), reveal 6, home 6, close 5.
- Detail inserts cropped from the photos: the steel joint, the cut top's veining, the top close-up, a top corner.
- The grade isolates the stone: everything that is not burgundy marble loses most of its colour and drops a little,
  so the workshop falls back; deeper S-curve, bloom on the highlights, stronger vignette.
- The reveal: the music drops out for a beat, the picture dips to black, then a hit and a slow punch-out on the pair.
- The two opening slab clips are toned back to match the stills' burgundy.

## v1: the 30 s cut


`renders/prime-piece-rosso-levanto-commission.mp4`: 30 s, 1080x1920, 30 fps, original score at -14 LUFS.
In Canva it is video `VAHdvh7SbRk`. Not published. The brief that came with the assets is in `brief.txt`.

| Time | Section | Media | Line |
|---|---|---|---|
| 0.00-3.00 | The stone | IMG_1472 (veining close-up), IMG_1471 (slab washed down on its A-frame) | It started with a piece of marble. |
| 3.00-7.50 | The design | the two concept boards, shown whole as boards on a dark plate; the second pushes in to option 03, dark bronze, while the other finishes dim | A client's vision. A bespoke design. |
| 7.50-14.25 | The making | IMG_0182 (raw steel frames), IMG_1873 (the cut top), IMG_1557 (finished frame), IMG_1556 (top lowered onto the frame) | Every detail, considered. |
| 14.25-20.25 | The reveal | IMG_1875, IMG_1558 (orbit), IMG_1874 | Rosso Levanto. / *Dark bronze steel.* |
| 20.25-26.25 | The home | Lynn_2, Lynn_1, Lynn_3 (the client's photographs) | Exactly where they belong. |
| 26.25-30.00 | The close | the opening veining, held deep in shadow | PRIME PIECE / One of One. / BESPOKE COMMISSIONS WELCOME / primepiece.co.nz |

The score is 80 bpm: every cut inside a section lands on a beat; sections join with short dissolves, and the reveal
lands on a hit at 14.25 s. Nothing is generated: only the supplied photographs and footage are used, the concept
boards only in the design section. Not used: IMG_1470, IMG_1473, IMG_1503, IMG_1876, IMG_1877, IMG_1999.

## Not in the repository (for now)

The supplied media (`assets/photos/`, `assets/footage/`, `assets/concept/`; it includes the client's home and a
workshop worker) and the render (`renders/`) are git-ignored until the owner decides whether they should be stored
here. To rebuild, unpack the asset ZIP into those folders under the same names (IMG_1470(1).jpeg as IMG_1470.jpeg; the
concept boards as `concept-board-overview.png` and `concept-board-options.png`).

## Build

From this folder:

    NODE_PATH=$(npm root -g) node scripts/render-type.mjs   # build/type-*.png
    python3 scripts/audio.py                                # build/score.wav
    python3 scripts/build.py                                # v2: renders/prime-piece-rosso-levanto-commission_v2.mp4
    # v1: python3 scripts/audio-v1.py && python3 scripts/build-v1.py

The shot list (`SHOTS`), dissolves (`DISSOLVE`) and type timings (`TYPE_TIMES`) are at the top of `scripts/build.py`.
