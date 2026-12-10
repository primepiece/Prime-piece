# GTM report: week ending Fri 11 Dec 2026

**Weeks 2–4 combined.** The 27 Nov and 4 Dec reports were skipped, so this one compares against the 20 Nov baseline. Sources: `pipeline.mjs report` and `due`, accounts.json, the activity log (17 Nov to 11 Dec), the Christmas gifting playbook, the content calendar, and this morning's facts from James.

**Data warning.** accounts.json has not had a real update since 24 Nov. The only change since then is the automatic rescore. Everything below that happened after 24 Nov comes from the activity log: Hamelbras, Mainfreight, James's 10 gift emails and the retail orders. None of it is in the pipeline yet, so the script's numbers understate this week.

## 1. Funnel

| Stage | 20 Nov | 11 Dec (pipeline) | Not in the pipeline yet |
|---|---|---|---|
| new | 38 | 38 | |
| ready (draft waiting) | 14 | 14 | |
| in_sequence | 34 | 34 | +9 firms James emailed on 8 Dec |
| replied | 5 | 7 (added retail customer L (benchtop repurpose) 23 Nov, The Following 24 Nov) | |
| meeting | 0 | 0 | Mainfreight site visit, moved to Thu 17 Dec (freight partner, not a customer) |
| proposal | 0 | 0 | **Hamelbras Construction, $6,619** |
| won | 1 | 1 | 4 retail board customers, tracked outside the pipeline |
| lost / nurture | 2 / 15 | 2 / 15 | |

- **Outbound, all-time:** 68 contacted (59 + 9 new on 8 Dec) → 10 replied (15%, down from 17%) → 1 meeting → 0 proposals → 0 won. **No new outbound replies in 3 weeks.**
- **Inbound since 20 Nov:** 3 commercial enquiries (retail customer L, The Following, Hamelbras) → 2 priced (Hamelbras sent; The Following drafted) → 1 live proposal.
- **Pipeline value: $6,619** (Hamelbras, 3 plinths, incl. GST). The Following's 10-display quote has no value logged.
- **Won value: still $0 recorded.** Clinic client O's table and this week's retail orders have no `deal.value_nzd`. The only amounts in the log are NZ$100 AU postage and a NZ$28 web-order line for retail customer K. The NZ$28 looks low for two boards, so check it.
- The script line `contacted 44 → replied+ 8 (18%)` still undercounts, for the same reason as last time: it counts by current stage.

## 2. What drove replies and revenue

**This week, every reply and every dollar came from inbound and retail. Outbound produced neither.**

| Source | This fortnight | Result |
|---|---|---|
| Trade application (Hamelbras director, 2 Dec) | 1 | Proposal: $6,619 for Navarro + Rosso Levanto + Indian Green |
| Website custom enquiry (The Following, 24 Nov) | 1 | Spec'd 10 engraved displays (8 Dec); quote drafted |
| Freight partner inbound (Mainfreight, 7 Dec) | 1 | Site visit Thu 17 Dec, 1:30pm |
| Retail boards | 4 customers | AU customer (first boards to Australia, shipped 2 Dec); K (2 boards, shipping today after a delay); C (boards awaiting pickup, asked about courier cost); D (2 charcuterie boards, posted a delighted Google review) |
| Outbound gifting emails | 10 sent 8 Dec | 0 replies |

**Hamelbras negotiation:**
- List price was $8,899.
- James first offered 15% trade off ($7,550). The director rejected it because the website already gives 10% at signup plus free delivery.
- The director then benchmarked against Crafter.
- Revised offer, sent 8 Dec: $6,619, which is 25.6% below list. That's Navarro $2,625, Rosso Levanto $999 and Indian Green $2,995, with free delivery. James nudged on 10 Dec.
- No reply yet, and the director starts his holiday today. The 9 Dec "final offer" Gmail draft is superseded, so delete it.

**By offer (all-time, outbound only):**

| Offer | Sent | Replied | Read |
|---|---|---|---|
| None: James's personal intros, Sep–Oct | 37 | 8 (22%) | Still the best cold performer |
| Legacy template to info@ inboxes | 10 | 0 | Dead (and some addresses bounced) |
| `corporate-gifting` | 15 firms | 1 (7%) | Weak (see section 3) |
| render / samples / placement / trade-account | 0 cold sends | – | Never tested cold. Used only on accounts that were already warm |

**By segment and by signal family:** no new data. The only new outbound was the 8 Dec batch, and those firms aren't in the pipeline, so they carry no segment or signal tags. Interior design is still the only segment with a usable rate: 5/22, from the 20 Nov report.

**By step:** all 10 outbound replies ever came on step 1. No step 2 has been recorded as sent since the baseline, so follow-ups remain untested.

## 3. Christmas gifting campaign

| Batch | Sent | Replies | Orders |
|---|---|---|---|
| 18 Nov first touch: 3 Bayleys offices, 2 builders, 1 law firm | 6 | 1. Bayleys Takapuna invited flyers for the agents' lunchroom; the drop has never been logged | 0 |
| 23 Nov follow-up #2 to the 5 who didn't reply | Drafted; not recorded as sent | – | – |
| 17 Nov first touch to 14 individual agents | **0. Still drafts after 24 days** | – | – |
| 8 Dec, James's own client-gift emails: Holmden Horrocks, BDO, Jurado, Becroft Howie, Continental Cars BMW, Bayleys Takapuna, Turner Hopkins, Ingham Driven, Andrew Simms, North Shore Honda | 10 | 0 after 3 days | 0 |
| **Total** | **15 firms** (Bayleys Takapuna emailed twice) | **1 (7%)** | **0 ($0)** |

- **Reading:** the 20 Nov baseline found that replies come within a median of 1.5 days or not at all. On that pattern, 0/10 after 3 days points to a weak result for the 8 Dec batch, not a slow one. By type, car dealers are 0/4 and the other firms 0/5. Each group is under 5, so it's too early to read by segment.
- **Timing was the main problem.** The plan was 20 sends by 23 Nov, with a target of 3 replies. In practice 6 went out on 18 Nov and 10 on 8 Dec, the day after the playbook's suggested "order by end of November".
- **Deadlines that remain:**
  - Printed voucher cards: today, 11 Dec. This closes today.
  - Boards with NZ-wide delivery: order by Tue 15 Dec.
  - Emailed vouchers: any time up to Christmas.
- **Capacity:** none of the 20–40 boards polished for ~12 Dec are committed to a corporate order. Every board is available for retail and markets.
- **Markets coming up:**
  - Mewburn Friday Night Vibes: tonight, 11 Dec.
  - Mewburn Takapuna and St Heliers Gift & Glow: both Sun 13 Dec, which is a clash.
  - Last Britomart market: 19 Dec. Last Takapuna market: 20 Dec.
  - Market Collaborative (Smales Farm) accepted James's application. The $65 to secure the stall isn't confirmed as paid.

## 4. Speed

- **Inbound response is fast.** Hamelbras applied on 2 Dec and had a priced offer within about 2 days, then a revised one on 8 Dec. The Following's spec arrived 8 Dec and the quote was drafted the same day. Mainfreight got in touch around 7 Dec and a visit was booked for 10 Dec.
- **Outbound first touch to reply:** no new replies, so no new data. The baseline median is still 1.5 days (n=8).
- **Replies older than 24h with no drafted response: 0.** Every inbound message in the log got a draft. The gap is drafts that have been written but not confirmed as sent:

| Item | Waiting since | Status |
|---|---|---|
| Zarby, Rarebirds, Spatial Studio warm follow-ups | drafted 17 Nov (24 days) | Pipeline still shows `drafted`. Zarby's draft offers 19/20 Nov dates, which have passed |
| Mainfreight confirmation for 17 Dec | drafted 11 Dec | Send today |
| Thank-you to retail customer D | drafted 11 Dec | Send today |
| The Following, quote for 10 displays | drafted 8 Dec, with [JAMES] prices | Not confirmed as sent |
| Halliburton Gibbons follow-up (due 20 Nov); customer L nudge (due 27 Nov) | 2–3 weeks | Not logged as done |
| Clinic client O: photo and referral request | due 1 Dec | Not logged |

## 5. Coverage and what's blocked

- **Tier A/B not in a sequence: 0.** All 5 Tier A accounts are warm: Trove, Bayleys Takapuna, Halliburton Gibbons, customer L (benchtop) and The Following. Zarby and Rarebirds have dropped out of Tier A as their intent scores decayed with no contact. **106 of 111 accounts are unscored**, and 0 have a `fit` score (104/109 on 20 Nov).
- **Stalled: 108 of 108 open accounts** have had no real history entry in 14+ days. The last one was 24 Nov.
- **Legacy accounts unconfirmed:** unchanged. 38 accounts at `new`, 0 with verified named contacts, and 4 dead addresses (RTA, Patterson, Whitespace, Koush).
- **Blocked: web research.** gtm-signal, gtm-monitor, gtm-enrichment and gtm-research have no web access in this environment. Since 17 Nov, signal and monitor have been logged as skipped on 7+ morning runs. 0 accounts have been added or enriched since the gifting import on 17 Nov, and the sequence agent reports "all due steps blocked on enrichment".
- **Not actually blocked:** the 29 overdue intro follow-ups don't need enrichment. Their Sep–Oct intros were delivered and didn't bounce, so gtm-copywriter can draft them now.
- **Blocked: commits.** Pipeline and log commits have been paused since about 25 Nov while repo privacy is confirmed. The working tree has uncommitted changes to accounts.json (rescore only) and the activity log (10 lines).

## 6. Content

- **Published: 0 of 12** planned posts are marked published in the calendar: 6 for the week of 23 Nov and 6 for the week of 7 Dec. All are at `draft`, and Jade Mist is on hold for James's facts. Some may have been posted without the calendar being updated, so James should mark what went out.
- **Ready but unused:** 2 finished reels that James emailed himself on 9 Dec ("From slab to space" and "Christmas in Stone").
- **Due today:** the X post on the voucher-card deadline. It only works if it goes out this morning.
- **New proof:** retail customer D's Google review. Ask permission before quoting it, and use a first name at most.

## Against the 20 Nov plan

| # | Instruction | Done? |
|---|---|---|
| 1 | Send 3 warm drafts, the Bayleys reply and flyers, and the Halliburton follow-up | Not logged as done |
| 2 | 20/20 gifting drafts sent by 23 Nov, at least 3 replies | 6/20 sent, 1 reply. James sent 10 different emails on 8 Dec instead |
| 3 | Draft the 29 overdue intro follow-ups | 0 drafted |
| 4 | Unblock research hosts | No. Still blocked |
| 5 | 15 accounts enriched and scored | 0 |
| 6 | Log clinic client O's deal value; photo and permission | No |

## Next week's plan (week of 14 Dec, the last full week before Christmas)

1. **James, today (Fri 11 Dec):**
   - Post the voucher-deadline X post and one of the two reels this morning.
   - Send the Mainfreight confirmation for Thu 17 Dec, 1:30pm, and the thank-you to customer D.
   - **Hamelbras:** don't chase a third time. He has the $6,619 offer and a nudge. If his out-of-office gives a return date, diarise a re-contact for that day. Delete the superseded 9 Dec draft.
2. **gtm-copywriter, then James, Mon 14 Dec: one last gifting push to 15 firms.** That's the 10 firms emailed 8 Dec plus the 5 who didn't reply on 18 Nov (Bayleys Devonport, Bayleys Remuera, Cain Built, Eye for Detail, Sweetman Law).
   - Keep it to 70 words or fewer: "boards ordered by Tue 15 Dec still arrive before Christmas; emailed vouchers any time."
   - Don't send the 14 individual-agent drafts from 17 Nov. They say "order by end of November", and a cold first touch one day before the cut-off won't land. Move them to nurture as January settlement-gift first touches.
   - Target: 2 replies or 1 order by Wed 16 Dec.
3. **James: treat markets as the main sales channel this week.** All 20–40 boards are uncommitted, and retail is where this fortnight's sales came from.
   - Pick one of the two Sun 13 Dec markets.
   - Confirm the 19 Dec Britomart and 20 Dec Takapuna stalls.
   - Bring emailed-voucher sign-up for people who aren't ready to buy a board.
   - Pay the $65 Market Collaborative fee if it's still unpaid.
4. **gtm-crm (one interactive run, by Tue 15 Dec): bring accounts.json up to date.**
   - Add Hamelbras as a proposal with `deal.value_nzd: 6619`.
   - Add the 9 new gifting firms as `in_sequence` with step 1 sent on 8 Dec.
   - Record the true send status of the 5 follow-up #2s and the 3 warm drafts. Re-date Zarby, Rarebirds and Spatial to January if they haven't gone.
   - Close out Halliburton, customer L and The Following (quote sent? value?).
   - Log deal values for clinic client O and the 4 retail orders.
   - Then James decides on repo privacy, so the 2+ weeks of uncommitted pipeline work can be saved.
5. **gtm-copywriter (no web needed): draft the 29 overdue intro follow-ups this week, to send Mon 11 Jan** when design studios are back.
   - Start with the 17 interior-design accounts (5/22 replied historically). Use James's personal voice, one new angle each: a render or a specific stone.
   - Include the plinth trade proof, without naming Hamelbras or any prices.
6. **James, by Fri 18 Dec: decide what to do with the web-dependent agents.** Either approve research hosts or book one interactive enrichment and signal session for the week of 5 Jan. Until then, pause the gtm-signal, gtm-monitor, gtm-enrichment and gtm-research morning steps; they've logged 7+ skipped runs and produced 0 accounts.
