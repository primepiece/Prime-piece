# Prime Piece — "Gone." (One of One reel)

Vertical 1080 × 1920, 30 fps, 16.65 s. **Status: v1, ready to post.** No voice; add music in the Instagram app.

- Render: `renders/prime-piece-one-of-one_v1.mp4` · feed crop `renders/prime-piece-one-of-one_v1_4x5.mp4` (1080×1350)
- Check: `npm run check` · Preview: `npx hyperframes preview` · Re-render: `npx hyperframes render -q high -o renders/<name>.mp4`
- In a cloud container without a system Chrome, export `HYPERFRAMES_BROWSER_PATH` and `PRODUCER_HEADLESS_SHELL_PATH` to the Playwright Chromium builds first.

## Timeline

| Film time | What | File |
| --- | --- | --- |
| 0.0 – 2.5 | Emerald Vein II, III, IV lit in a dimmed grid. "Listed Friday." → "Gone by Monday." Sold stamps at 1.3 / 1.52 / 1.74 | `compositions/collection.html` |
| 2.5 – 3.5 | Camera pulls back: the three are tiles in the 38-piece boards & platters collection | same |
| 3.6 – 4.97 | The other 21 sold pieces darken one by one; count runs 3 → 24 | same |
| 5.05 – 7.6 | "of 38 already found a home." Source line on screen | same |
| 7.6 – 10.9 | Engraved "one of one" sign → book on red marble. "Nobody can recreate it." | `compositions/oneofone.html` |
| 10.9 – 13.35 | Plinths. / Basins. / Tables. | `compositions/range.html` |
| 13.35 – 16.65 | Logo, "When it's gone, it's gone.", primepiece.co.nz, Link in bio | `compositions/endcard.html` |

## Every claim, checked (30 Nov 2026)

| On screen | Source |
| --- | --- |
| Emerald Vein II, III, IV "Listed Friday. Gone by Monday." | Added to boards.html Fri 27 Nov ~12:53 NZDT; marked sold Mon 30 Nov 08:06 NZDT (git history) |
| "24 of 38 already found a home." | boards.html product data: 38 serving boards & platters, 24 with `sold: true` |
| Which tiles darken | The real sold flags, tile by tile. The grid shows every board & platter on the site |

No revenue, order counts, discount codes or collab details appear in the film. Re-check the count before reposting after
new boards are listed: the grid and the number come from boards.html as of 30 Nov.

## Media

- `assets/footage/plinth-collection.mp4`: Prime Piece's own One of One plinth collection reel. Only caption-free stretches are
  used (15.25–16.85 s, 24.6–25.4 s, 27.4–29.1 s); its own audio is muted.
- `assets/grid/`: the 38 board & platter photos from the site, cropped to 432 × 480.
- `assets/products/`: Emerald Vein II–IV, the tiger onyx basin, a real-home side table photo (no watermark), the cream logo.
- Fonts: Cormorant Garamond and Inter Tight (the site's fonts, OFL). SFX: HyperFrames' bundled set.

## Music

Add a track in Instagram at upload, with the original audio (the stamps, whoosh and impact) at about 100% and music at about
25–35%. Pick a track with a strong hit you can line up with 4.97 s, where the count lands on 24. On a business account use
Instagram's sounds cleared for commercial use.

## Review notes (v1)

- Measured: `hyperframes check` passes (one warning kept: nested media timing in `oneofone.html` is local on purpose).
  Loudness of the effects-only mix measured, not heard.
- Fixed in review: tiles 1–2 vanished because they shared ids with the title lines; sold tiles lost their dimming because
  `fromTo` rendered its start state at build time (`immediateRender: false`); "Plinths."/"Tables." switched to charcoal for contrast.
- Weakest shot: "Tables." uses a phone photo with flat light. Swap in a better real-room table shot when you have one.
