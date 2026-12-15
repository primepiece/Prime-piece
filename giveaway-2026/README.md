# Prime Piece × Simone Anderson giveaway — entry tooling

Post: https://www.instagram.com/p/DgHORz7Tv2F/ · closes Sun 29 Nov 2026 18:00 NZDT · draw 20:00 (physical, by host).

Entrant data lives only in `output/` and `inputs/`, which are git-ignored (never committed, never deployed).
This folder is in `.vercelignore`.

## Run

1. **Extract** (official Instagram Graph API; needs an access token for the account that owns the post):
   `python3 fetch_graph.py --shortcode DgHORz7Tv2F`
   Fallback if only a CSV export is available:
   `python3 import_csv.py export.csv --source "<tool + time>" --reported-count <N shown on post>`
2. **Inputs (host-supplied, optional):** `inputs/story_shares.csv` (`username,verified_by,evidence`),
   `inputs/overrides.csv` (`target,decision,reason`; target = comment ID or `@username`;
   decision = include | exclude | review | verified).
3. **Build:**
   `python3 build.py --extractions output/extractions/<run1>/comments.json [<run2>/comments.json …] --story-shares inputs/story_shares.csv --overrides inputs/overrides.csv --label final`
   Exits non-zero with "VERIFICATION FAILED - do not print" if the PDF slip count read back from the
   PDF differs from the entry total for any user.

## Rules applied (edit `config.json`)
- One entry per eligible comment; repeat comments by the same user each count (distinct comment IDs).
- Eligible = posted at or before close, by a non-host account, tagging ≥1 account other than themself and the hosts.
- Replies that tag a friend count (`replies_policy`: count | review | exclude).
- Hidden comments, and comments that vanish between extractions, go to "Needs review" (not counted until decided).
- +5 per host-verified Story share, once per person, only if they have an eligible comment.
- Follows, likes, age and residency cannot be read from Instagram's API: nobody is excluded for them; every
  counted entry is marked unverified unless the host marks the user `verified` in overrides.

`tests/make_fixture.py` builds synthetic (fake-name) data covering the edge cases.
