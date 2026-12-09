# Prime Piece, 2026 recap reel

`renders/prime-piece-2026-recap.mp4`: 12 s, 1080x1920, 30 fps, original score at -14 LUFS. In Canva it is video
`VAHdMLMMbWo`. Not published.

| Time | Section | Footage |
|---|---|---|
| 0.0-1.0 | Hook: "2026 / A YEAR IN STONE" | pink-veined boards slider (IMG_1745) |
| 1.0-3.5 | *Made by hand.* | Calacatta Viola offcut, grinder, build (Prime Piece Reveal); the board racks (enhanced walk-through); the PRIME PIECE wall (IMG_1764) |
| 3.5-6.0 | *Made to gather.* | the platter in five stones, a quarter-beat each (Smooth Final); deep red and green Christmas boards |
| 6.0-8.5 | *Made for your space.* | market table and side tables (IMG_1712); the collab video; Clinic 1, Karaka |
| 8.5-10.0 | *Thank you for 2026.* | the Christmas table, natural speed |
| 10.0-12.0 | Lock-up, fade to black | same close and lock-up as From Slab to Space and the Christmas reel |

Every cut sits on a beat or half-beat of the 120 bpm score. Clips with text burnt in are cropped so that text stays
out of frame. All type is in the site's fonts; the subtitles use the From Slab to Space v5 style on the same 330 px
baseline.

## Not in the repository (for now)

The source clips (`assets/footage/`, about 155 MB, renamed `c01`-`c10` in the order they were supplied) and the
render (`renders/`) are git-ignored until the owner decides whether footage showing other people should be stored
here. To rebuild, put the clips back in `assets/footage/` under those names.

## Build

From this folder:

    NODE_PATH=$(npm root -g) node scripts/render-type.mjs   # build/type-*.png
    python3 scripts/audio.py                                # build/score.wav
    python3 scripts/build.py                                # renders/prime-piece-2026-recap.mp4

Edit the shot list (`SHOTS`) and type timings (`TYPE_TIMES`) at the top of `scripts/build.py`.
