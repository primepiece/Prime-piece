# Prime Piece website — notes for Claude

Static HTML site deployed on Vercel from `main`. No build step: every `*.html` file at the repo root is served as-is.

## Brand facts (keep identical everywhere)

- Brand name: **Prime Piece** (registered company: Prime Piece Limited)
- What it is: a sculptural stone furniture and design studio in Auckland, New Zealand
- Founder: James Hopwood, founded 2025, Auckland
- Website: https://www.primepiece.co.nz/
- Instagram: https://www.instagram.com/prime.piece/ (always this exact URL, with the trailing slash)
- About page: `about.html` (nav and footer "About" links point here, never to `/#story`)
- Structured data: the Organization (`https://www.primepiece.co.nz/#organization`) and the founder Person (`https://www.primepiece.co.nz/about.html#james-hopwood`) are defined in full in `index.html` and `about.html`, and must stay identical in both. Other pages reference them by `@id`.

## Writing a new blog post (`blog-*.html`)

1. Start from a current post, e.g. `blog-marble-care-nz.html`, so the nav, footer and styles match.
2. The post needs one `Article` JSON-LD block with `headline`, `description`, `image`, `datePublished` and `mainEntityOfPage`, plus a canonical URL of `https://www.primepiece.co.nz/<file name>`.
3. Add the post to `sitemap.xml`.
4. Run `node scripts/brand-seo.mjs --fix`. It sets the Article author and publisher to the Prime Piece Organization, fixes About and Instagram links, and applies the standard footer brand description. It then checks every post and exits non-zero if anything still needs a manual fix.
5. Commit the result. The same check runs in CI on every PR that touches a blog post (`.github/workflows/blog-brand-check.yml`).

## Do not change

Product and category page SEO (titles, meta descriptions, Product/ItemList/Offer structured data on `tables.html`, `plinths.html`, `boards.html`, `basins.html`, etc.) unless explicitly asked.
