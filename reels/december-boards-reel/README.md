# Prime Piece — December serving board reel

1080 × 1920, 30 fps, 12.9 s. Render: `renders/prime-piece-december-boards_v4_9x16.mp4` (v4: 20-board flash hook). Earlier cuts: `_v3` ("Over 50" over the six-board swap), `_v2`, and the first cut. `_9x16.mp4` without `_v2` is the first cut. No voice; add music in Instagram.

| Film time | Footage | Line |
| --- | --- | --- |
| 0.0 – 3.0 | 20 boards, platters and grazing boards flash: first frame 0.3 s, then 4–5 frames each. Frames in `assets/hook/`, built from the site originals: each board scaled to the same 1150 px outline, centred, Lanczos-resized and lightly sharpened; gaps filled by mirroring the photo's own surface | Only 14 *remain.* / From over 50 handcrafted in 2026. |
| 3.0 – 5.2 | Packing in bubble wrap (packaging footage 3.15 s) | (no text) |
| 5.2 – 7.75 | Name cards in hand (5.47 s), wrapped orders with cards (7.6 s) | Every single one, / *different.* |
| 7.75 – 10.15 | Remaining boards on display (10.95 s), cut before the banner | A gift unlike / any *other.* |
| 10.15 – 12.9 | Black | PRIME PIECE · *One of One.* · PRIMEPIECE.CO.NZ |

- Board shots are rebuilt from the V2.1 project's sources: the V2.1 render has its own captions burned in.
- `assets/footage/packaging-stabilised.mp4` is `prime-piece-enhanced_1.mp4` stabilised with vidstab (shakiness 7,
  smoothing 24, 6% zoom). The name cards are softened from 5.45–6.85 s so customer names and orders cannot be read;
  the 9.6 s close-up of a named card is not used.
- Type: Cormorant Garamond Light in white, one italic word per line; small letter-spaced PRIME PIECE (Inter Tight 28 px)
  at the top throughout. One restrained grade on both sources (warmer, lower highlights on the workshop footage).
- Re-render: `npx hyperframes render -q high -o renders/<name>.mp4` (cloud container: export HYPERFRAMES_BROWSER_PATH
  and PRODUCER_HEADLESS_SHELL_PATH to the Playwright Chromium builds).
