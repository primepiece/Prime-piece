#!/usr/bin/env python3
"""Apply the giveaway rules to extracted comments and produce:
  - master Excel workbook (Summary, Master Entries, Entrant Totals, Excluded & Review,
    Story Shares, Raw Comments, Rules & Checks)
  - print-ready A4 slip PDF (3 x 20 per page)
  - verification report (Markdown)

Usage:
  python3 build.py --extractions output/extractions/<run>/comments.json [more runs, oldest first] \
      [--story-shares story_shares.csv] [--overrides overrides.csv] [--label provisional|final]

story_shares.csv : username[,verified_by,evidence]   (host-verified Story shares only)
overrides.csv    : target,decision,reason
                   target   = a comment ID, or @username for every comment by that user
                   decision = include | exclude | review | verified
                   ("verified" = host has checked follows / like / age / residency for that user)
"""
import argparse
import csv
import datetime as dt
import json
import os
import re
from collections import Counter, OrderedDict, defaultdict
from zoneinfo import ZoneInfo

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

import slips

HERE = os.path.dirname(os.path.abspath(__file__))
MENTION_RE = re.compile(r"(?<![A-Za-z0-9._@])@([A-Za-z0-9._]{1,30})")

ELIGIBLE = "Eligible (provisional)"
ELIGIBLE_CONFIRMED = "Eligible (host confirmed)"
BONUS = "Eligible (verified bonus)"
EXCLUDED = "Excluded"
REVIEW = "Needs review"
COUNTED = {ELIGIBLE, ELIGIBLE_CONFIRMED, BONUS}
UNVERIFIED_REQS = "Follows @prime.piece; follows @simone_anderson; liked post; age; residency"


def parse_utc(s):
    if not s or s.startswith("UNPARSED"):
        return None
    return dt.datetime.strptime(s.replace("Z", "+0000"), "%Y-%m-%dT%H:%M:%S%z")


def mentions(text):
    return [m.rstrip(".").lower() for m in MENTION_RE.findall(text or "") if m.rstrip(".")]


def load_csv(path):
    if not path or not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8-sig") as f:
        return [r for r in csv.DictReader(f) if any((v or "").strip() for v in r.values())]


def merge_extractions(paths):
    """Union by comment ID across runs (oldest first). The last run is authoritative for
    the post metadata; comments seen earlier but missing later are flagged, not dropped."""
    merged, first_seen, runs = OrderedDict(), {}, []
    for i, p in enumerate(paths, start=1):
        with open(p, encoding="utf-8") as f:
            d = json.load(f)
        ids = set()
        for c in d["comments"]:
            ids.add(c["comment_id"])
            if c["comment_id"] not in merged:
                merged[c["comment_id"]] = dict(c)
                first_seen[c["comment_id"]] = i
        runs.append({"n": i, "path": p, "meta": d["meta"], "ids": ids})
    last_ids = runs[-1]["ids"] if runs else set()
    for cid, c in merged.items():
        c["extraction_first_seen"] = first_seen[cid]
        c["missing_from_latest"] = cid not in last_ids
    return list(merged.values()), runs


def evaluate(comments, cfg, overrides):
    tz = ZoneInfo(cfg["timezone"])
    close = dt.datetime.fromisoformat(cfg["entries_close_local"]).replace(tzinfo=tz)
    hosts = {h.lower() for h in cfg["host_accounts"]}
    by_id = {c["comment_id"]: c for c in comments}
    ov_comment = {r["target"].strip(): r for r in overrides if not r["target"].strip().startswith("@")}
    ov_user = {r["target"].strip().lstrip("@").lower(): r for r in overrides if r["target"].strip().startswith("@")}
    friends_used = defaultdict(set)
    rows = []
    for c in sorted(comments, key=lambda c: (c.get("timestamp_utc") or "9999", c["comment_id"])):
        u = c["username"]
        ul = u.lower()
        ts = parse_utc(c.get("timestamp_utc"))
        tagged = mentions(c["text"])
        friends = [m for m in OrderedDict.fromkeys(tagged) if m != ul and m not in hosts]
        notes = []
        status = None
        if not u:
            status, reason = REVIEW, "Username missing from extracted data"
        elif ul in hosts:
            status, reason = EXCLUDED, "Host/brand account comment"
        elif ts is None:
            status, reason = REVIEW, "Timestamp missing or unreadable - cannot confirm it was before close"
        elif ts > close:
            status, reason = EXCLUDED, f"Posted after entries closed ({close:%d %b %Y %H:%M} NZ time)"
        elif len(friends) < cfg["min_friend_tags_per_comment"]:
            if not tagged:
                reason = "No friend tagged"
            elif all(m in hosts for m in tagged):
                reason = "Only host accounts tagged - no friend tagged"
            elif all(m == ul or m in hosts for m in tagged):
                reason = "Only tagged themself - no friend tagged"
            else:
                reason = f"Fewer than {cfg['min_friend_tags_per_comment']} friends tagged"
            status = EXCLUDED
        else:
            status, reason = ELIGIBLE, ""
            key = tuple(sorted(friends))
            if cfg.get("require_distinct_friend_per_comment") and key in friends_used[ul]:
                status, reason = EXCLUDED, "Repeats a friend this entrant already tagged (rule: distinct friend per comment)"
            elif key in friends_used[ul]:
                notes.append("Tags the same friend(s) as an earlier entry by this user - counted (no distinct-friend rule)")
            if status == ELIGIBLE and c.get("is_reply"):
                parent = by_id.get(c.get("parent_id"))
                pinfo = f" to @{parent['username']}" if parent else ""
                if cfg["replies_policy"] == "exclude":
                    status, reason = EXCLUDED, "Reply to another comment (replies policy: exclude)"
                elif cfg["replies_policy"] == "review":
                    status, reason = REVIEW, f"Reply{pinfo} - host to decide whether replies count"
                else:
                    notes.append(f"Reply{pinfo}; counted under replies policy 'count'")
            if status == ELIGIBLE and c.get("hidden"):
                status, reason = REVIEW, "Comment is hidden on Instagram (possibly spam-filtered)"
            if status == ELIGIBLE and c.get("missing_from_latest"):
                status, reason = REVIEW, "Present in an earlier extraction but missing from the latest (deleted?)"
            if status == ELIGIBLE:
                friends_used[ul].add(key)
        # Host overrides (applied last, always recorded)
        o = ov_comment.get(c["comment_id"]) or ov_user.get(ul)
        verified_user = False
        if o:
            d = o["decision"].strip().lower()
            why = (o.get("reason") or "").strip()
            if d == "exclude":
                status, reason = EXCLUDED, f"Host decision: {why}"
            elif d == "include":
                status, reason = ELIGIBLE, f"Host decision: include ({why})"
            elif d == "review":
                status, reason = REVIEW, f"Host flag: {why}"
            elif d == "verified":
                verified_user = True
                if status == ELIGIBLE:
                    status = ELIGIBLE_CONFIRMED
                notes.append(f"Host verified follows/like/age/residency ({why})")
        if reason:
            notes.insert(0, reason)
        rows.append({
            "username": u, "text": c["text"], "ref": c["comment_id"],
            "ts_local": ts.astimezone(tz).replace(tzinfo=None) if ts else None,
            "valid": cfg["entries_per_eligible_comment"] if status in COUNTED else 0,
            "bonus": 0, "status": status, "notes": "; ".join(notes),
            "friends": ", ".join("@" + f for f in friends), "is_reply": "Yes" if c.get("is_reply") else "No",
            "unverified": "" if (verified_user or status not in COUNTED) else UNVERIFIED_REQS,
            "fully_verified": "Yes" if verified_user else ("No" if status in COUNTED else "n/a"),
        })
    # Identical-text repeats: flag, never drop (separate comment IDs = separate comments)
    seen_text = Counter((r["username"].lower(), r["text"].strip().lower()) for r in rows if r["status"] in COUNTED)
    for r in rows:
        n = seen_text.get((r["username"].lower(), r["text"].strip().lower()), 0)
        if r["status"] in COUNTED and n > 1:
            r["notes"] = (r["notes"] + "; " if r["notes"] else "") + \
                f"Identical text posted {n} times by this user under separate comment IDs - each counted"
    return rows


def story_bonus(rows, shares, cfg):
    eligible_users = {r["username"].lower(): r["username"] for r in rows if r["status"] in COUNTED}
    all_users = {r["username"].lower() for r in rows}
    out, share_log, done = [], [], set()
    for i, s in enumerate(shares, start=2):
        u = (s.get("username") or "").strip().lstrip("@")
        ul = u.lower()
        evidence = "; ".join(x for x in [(s.get("verified_by") or "").strip(), (s.get("evidence") or "").strip()] if x)
        if not u:
            continue
        if ul in done:
            share_log.append([u, evidence, "Duplicate line in share list - bonus already applied once", 0])
            continue
        done.add(ul)
        if ul in eligible_users:
            n = cfg["story_bonus_entries"]
            out.append({
                "username": eligible_users[ul], "text": "[Story share bonus - verified by host]",
                "ref": f"STORY-SHARE row {i} of story_shares.csv", "ts_local": None, "valid": 0, "bonus": n,
                "status": BONUS, "notes": f"Verified Story share tagging @prime.piece{(' - ' + evidence) if evidence else ''}",
                "friends": "", "is_reply": "", "unverified": UNVERIFIED_REQS, "fully_verified": "No",
            })
            share_log.append([u, evidence, f"Bonus applied (+{n})", n])
        elif ul in all_users:
            share_log.append([u, evidence, "NOT applied - user has no eligible comment entry (host to decide)", 0])
        else:
            share_log.append([u, evidence, "NOT applied - username not found among commenters (check spelling)", 0])
    # carry 'verified' status of the user onto the bonus row
    ver = {r["username"].lower() for r in rows if r["fully_verified"] == "Yes"}
    for b in out:
        if b["username"].lower() in ver:
            b["unverified"], b["fully_verified"] = "", "Yes"
    return out, share_log


# ---------------------------------------------------------------- workbook
HDR_FILL = PatternFill("solid", start_color="1F3B4D")
HDR_FONT = Font(name="Arial", bold=True, color="FFFFFF", size=10)
BODY = Font(name="Arial", size=10)
BOLD = Font(name="Arial", size=10, bold=True)
INPUT = Font(name="Arial", size=10, color="0000FF")
THIN = Border(bottom=Side(style="thin", color="D0D0D0"))
STATUS_FILL = {EXCLUDED: "F8D7DA", REVIEW: "FFF3CD", BONUS: "D1E7DD"}


def put(ws, r, c, v, font=BODY, fmt=None, wrap=False):
    cell = ws.cell(row=r, column=c)
    if isinstance(v, str):
        v = ILLEGAL_CHARACTERS_RE.sub("", v)
    cell.value = v
    if isinstance(v, str) and v.startswith("="):
        cell.data_type = "s"   # comment text starting with '=' must never become a formula
    cell.font = font
    if fmt:
        cell.number_format = fmt
    cell.alignment = Alignment(vertical="top", wrap_text=wrap)
    return cell


def formula(ws, r, c, f, font=BODY, fmt=None):
    cell = ws.cell(row=r, column=c, value=f)
    cell.font = font
    if fmt:
        cell.number_format = fmt
    return cell


def header(ws, row, names, widths):
    for i, (n, w) in enumerate(zip(names, widths), start=1):
        cell = ws.cell(row=row, column=i, value=n)
        cell.font, cell.fill = HDR_FONT, HDR_FILL
        cell.alignment = Alignment(vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = ws.cell(row=row + 1, column=1)
    ws.auto_filter.ref = f"A{row}:{get_column_letter(len(names))}{row}"


def build_workbook(path, cfg, runs, comments, rows, bonus_rows, share_log, pdf_info, readback, label):
    wb = Workbook()
    ws_sum = wb.active
    ws_sum.title = "Summary"
    ws_m = wb.create_sheet("Master Entries")
    ws_e = wb.create_sheet("Entrant Totals")
    ws_x = wb.create_sheet("Excluded & Review")
    ws_s = wb.create_sheet("Story Shares")
    ws_r = wb.create_sheet("Raw Comments")
    ws_c = wb.create_sheet("Rules & Checks")

    # --- Master Entries
    cols = ["Instagram username", "Comment", "Comment ID or other source reference", "Comment timestamp (NZ time)",
            "Valid comment entries", "Verified bonus entries", "Total entries", "Eligibility status", "Notes",
            "Friend(s) tagged", "Reply?", "Requirements not independently verified", "Fully verified?"]
    header(ws_m, 1, cols, [24, 50, 26, 20, 11, 11, 10, 22, 60, 28, 8, 40, 10])
    master = rows + bonus_rows
    for i, r in enumerate(master, start=2):
        put(ws_m, i, 1, r["username"])
        put(ws_m, i, 2, r["text"], wrap=True)
        put(ws_m, i, 3, r["ref"])
        put(ws_m, i, 4, r["ts_local"], fmt="yyyy-mm-dd hh:mm:ss")
        put(ws_m, i, 5, r["valid"], fmt="0")
        put(ws_m, i, 6, r["bonus"], fmt="0")
        formula(ws_m, i, 7, f"=E{i}+F{i}", fmt="0")
        c = put(ws_m, i, 8, r["status"])
        if r["status"] in STATUS_FILL:
            c.fill = PatternFill("solid", start_color=STATUS_FILL[r["status"]])
        put(ws_m, i, 9, r["notes"], wrap=True)
        put(ws_m, i, 10, r["friends"])
        put(ws_m, i, 11, r["is_reply"])
        put(ws_m, i, 12, r["unverified"], wrap=True)
        put(ws_m, i, 13, r["fully_verified"])
    mlast = max(2, len(master) + 1)
    M = lambda col: f"'Master Entries'!${col}$2:${col}${mlast}"

    # --- Entrant Totals (formulas pull from Master; slip count comes from reading the PDF back)
    header(ws_e, 1, ["Instagram username", "Eligible comment entries", "Verified bonus entries", "Total entries",
                     "Slips printed in PDF (read back from PDF)", "PDF check", "Separate comment IDs counted",
                     "Repeat-entry confirmation"], [24, 12, 12, 10, 16, 10, 12, 60])
    per_user = OrderedDict()
    for r in sorted(master, key=lambda r: r["username"].lower()):
        if r["status"] in COUNTED:
            per_user.setdefault(r["username"], []).append(r)
    for i, (u, rs) in enumerate(per_user.items(), start=2):
        ids = [x["ref"] for x in rs if x["valid"]]
        put(ws_e, i, 1, u)
        formula(ws_e, i, 2, f'=SUMIFS({M("E")},{M("A")},A{i})', fmt="0")
        formula(ws_e, i, 3, f'=SUMIFS({M("F")},{M("A")},A{i})', fmt="0")
        formula(ws_e, i, 4, f"=B{i}+C{i}", fmt="0")
        put(ws_e, i, 5, readback["counts"].get(u, 0), font=INPUT, fmt="0")
        formula(ws_e, i, 6, f'=IF(D{i}=E{i},"OK","MISMATCH")')
        put(ws_e, i, 7, len(set(ids)), fmt="0")
        put(ws_e, i, 8, ("Each entry is a distinct Instagram comment ID - repeats are genuine separate comments, "
                         "not extraction duplicates") if len(ids) > 1 else "", wrap=True)
    elast = max(2, len(per_user) + 1)
    tr = elast + 2
    put(ws_e, tr, 1, "TOTAL", font=BOLD)
    for col in "BCDE":
        formula(ws_e, tr, " ABCDE".index(col), f"=SUM({col}2:{col}{elast})", font=BOLD, fmt="0")
    formula(ws_e, tr, 6, f'=IF(D{tr}=E{tr},"OK","MISMATCH")', font=BOLD)
    put(ws_e, tr + 1, 1, "Column E (blue) is not a formula: it is the number of times each username was found "
                         "when the finished PDF was re-read independently.", wrap=False)

    # --- Excluded & Review
    header(ws_x, 1, ["Instagram username", "Comment", "Comment ID", "Comment timestamp (NZ time)", "Status", "Reason / notes"],
           [24, 50, 26, 20, 16, 70])
    xr = [r for r in rows if r["status"] in (EXCLUDED, REVIEW)]
    xr.sort(key=lambda r: (r["status"] != REVIEW, r["notes"], r["username"].lower()))
    for i, r in enumerate(xr, start=2):
        put(ws_x, i, 1, r["username"]); put(ws_x, i, 2, r["text"], wrap=True); put(ws_x, i, 3, r["ref"])
        put(ws_x, i, 4, r["ts_local"], fmt="yyyy-mm-dd hh:mm:ss")
        c = put(ws_x, i, 5, r["status"]); c.fill = PatternFill("solid", start_color=STATUS_FILL[r["status"]])
        put(ws_x, i, 6, r["notes"], wrap=True)

    # --- Story Shares
    header(ws_s, 1, ["Username (as supplied)", "Verified by / evidence", "Outcome", "Bonus entries applied"], [26, 40, 60, 12])
    if not share_log:
        put(ws_s, 2, 1, "No verified Story-share list supplied yet. Bonus entries = 0 until the host supplies it.")
    for i, s in enumerate(share_log, start=2):
        for j, v in enumerate(s, start=1):
            put(ws_s, i, j, v)

    # --- Raw Comments (audit: every extracted comment, unfiltered)
    rawcols = ["Comment ID", "Username", "Commenter account ID", "Comment text (verbatim)", "Timestamp (UTC, as supplied)",
               "Timestamp (NZ time)", "Reply?", "Parent comment ID", "Hidden on Instagram", "Likes on comment",
               "First seen in extraction #", "Missing from latest extraction", "Source"]
    header(ws_r, 1, rawcols, [24, 22, 18, 50, 24, 20, 8, 24, 10, 8, 10, 10, 28])
    tz = ZoneInfo(cfg["timezone"])
    for i, c in enumerate(sorted(comments, key=lambda c: (c.get("timestamp_utc") or "9999", c["comment_id"])), start=2):
        ts = parse_utc(c.get("timestamp_utc"))
        vals = [c["comment_id"], c["username"], c.get("from_id"), c["text"], c.get("timestamp_utc"),
                ts.astimezone(tz).replace(tzinfo=None) if ts else None, "Yes" if c.get("is_reply") else "No",
                c.get("parent_id"), c.get("hidden"), c.get("like_count"), c.get("extraction_first_seen"),
                "Yes" if c.get("missing_from_latest") else "No", c.get("source")]
        for j, v in enumerate(vals, start=1):
            put(ws_r, i, j, v, fmt="yyyy-mm-dd hh:mm:ss" if j == 6 else None, wrap=(j == 4))
    rlast = max(2, len(comments) + 1)

    # --- Summary
    latest = runs[-1]["meta"] if runs else {}
    readback_total = sum(readback["counts"].values())
    reported = latest.get("comments_count_reported")
    ws_sum.column_dimensions["A"].width = 46
    ws_sum.column_dimensions["B"].width = 18
    ws_sum.column_dimensions["C"].width = 90
    put(ws_sum, 1, 1, f"Prime Piece x Simone Anderson giveaway - {label.upper()} entry list", font=Font(name="Arial", bold=True, size=13))
    put(ws_sum, 2, 1, f"Built {dt.datetime.now(ZoneInfo(cfg['timezone'])):%d %b %Y %H:%M} NZ time. Post: {cfg['post_url']}")
    lines = [
        ("Total comments extracted", f"=COUNTA('Raw Comments'!A2:A{rlast})", "Unique comment IDs across all extractions (Raw Comments tab)"),
        ("Unique entrants", f"=COUNTIF('Entrant Totals'!D2:D{elast},\">0\")", "Usernames with at least one counted entry"),
        ("Eligible comment entries", f"=SUM({M('E')})", "One entry per eligible comment; repeat comments by the same user each count"),
        ("Bonus entries", f"=SUM({M('F')})", f"{cfg['story_bonus_entries']} per host-verified Story share"),
        ("Excluded comments", f"=COUNTIF({M('H')},\"{EXCLUDED}\")", "See Excluded & Review tab for reasons"),
        ("Comments needing host review (not yet counted)", f"=COUNTIF({M('H')},\"{REVIEW}\")", "Not counted or printed until the host decides"),
        ("Unverified entries", f"=SUMIFS({M('G')},{M('M')},\"No\")",
         "Counted entries whose follows / like / age / residency could not be independently verified"),
        ("Total slips required", f"=SUM({M('G')})", "Eligible comment entries + bonus entries"),
        ("Slips printed in PDF (read back from PDF)", readback_total,
         "Hard-coded: counted by re-reading the generated PDF, not from the spreadsheet"),
        ("Slip count check", "=IF(B11=B12,\"OK - PDF matches entry total\",\"MISMATCH - do not print\")", ""),
        ("Instagram displayed comment count", reported if reported is not None else "Not yet retrieved",
         "Source: " + ("Instagram Graph API comments_count at extraction time" if reported is not None else "n/a")),
        ("Difference (displayed minus extracted)", "=IF(ISNUMBER(B14),B14-B4,\"n/a\")",
         "See Rules & Checks tab for explanation"),
    ]
    put(ws_sum, 3, 1, "Measure", font=BOLD); put(ws_sum, 3, 2, "Value", font=BOLD); put(ws_sum, 3, 3, "Definition / source", font=BOLD)
    for i, (k, v, note) in enumerate(lines, start=4):
        put(ws_sum, i, 1, k, font=BOLD if k == "Total slips required" else BODY)
        if isinstance(v, str) and v.startswith("="):
            formula(ws_sum, i, 2, v, font=BOLD if k == "Total slips required" else BODY, fmt="#,##0")
        else:
            put(ws_sum, i, 2, v, font=INPUT, fmt="#,##0")
        put(ws_sum, i, 3, note)
    put(ws_sum, 17, 1, "Blue values are hard-coded inputs (PDF read-back count, Instagram's reported count); black are formulas.")
    put(ws_sum, 18, 1, "The winner is drawn physically by the host. This workbook does not select a winner.")

    # --- Rules & Checks
    ws_c.column_dimensions["A"].width = 40
    ws_c.column_dimensions["B"].width = 110
    r = 1
    def kv(k, v, bold=False):
        nonlocal r
        put(ws_c, r, 1, k, font=BOLD if bold else BODY); put(ws_c, r, 2, v, wrap=True); r += 1
    kv("RULES AS APPLIED", "", True)
    kv("Rules source", cfg["rules_source"])
    kv("Caption verified against brief?", "Yes" if cfg.get("caption_verified") else "NO - caption not yet retrieved; rules below are from the host brief")
    kv("Published caption (verbatim)", latest.get("caption") or "NOT RETRIEVED")
    kv("Entries close", f"{cfg['entries_close_local']} {cfg['timezone']} (comments timestamped after this are excluded)")
    kv("Host accounts (comments excluded)", ", ".join("@" + h for h in cfg["host_accounts"]))
    kv("Tag a friend", f"At least {cfg['min_friend_tags_per_comment']} @mention of an account other than the commenter and the host accounts")
    kv("Entries per eligible comment", str(cfg["entries_per_eligible_comment"]))
    kv("Distinct friend per comment required?", "Yes" if cfg.get("require_distinct_friend_per_comment") else "No (same friend may be tagged again; flagged in Notes)")
    kv("Replies policy", cfg["replies_policy"])
    kv("Story share bonus", f"+{cfg['story_bonus_entries']} per host-verified Story share tagging @prime.piece (once per person, only if they have an eligible comment)")
    kv("Follow @prime.piece / @simone_anderson", "NOT VERIFIABLE via Instagram API - not used to exclude anyone; listed as unverified")
    kv("Like the post", "NOT VERIFIABLE via Instagram API (liker lists are not exposed) - listed as unverified")
    kv("Age requirement", cfg.get("age_requirement") or "")
    kv("Residency requirement", cfg.get("residency_requirement") or "")
    r += 1
    kv("EXTRACTIONS", "", True)
    for run in runs:
        m = run["meta"]
        kv(f"Extraction #{run['n']}", f"{m.get('source', 'Instagram Graph API')} | finished {m.get('extraction_finished_utc')} UTC | "
           f"{m.get('total_unique_comments')} unique comments ({m.get('replies')} replies) | "
           f"duplicate IDs dropped: {m.get('duplicate_ids_dropped')} | Instagram count: {m.get('comments_count_reported')}")
    if not runs:
        kv("Extraction", "NONE - no comment data has been extracted yet")
    r += 1
    kv("VERIFICATION", "", True)
    kv("Extraction duplicates", "De-duplicated by Instagram comment ID within and across extractions. "
       "Repeat entries by one user are separate comment IDs and are all counted.")
    kv("PDF slips vs entry total", f"PDF re-read independently: {readback_total} '@username' slips found; "
       f"entry total {pdf_info['slips']}; per-user mismatches: {pdf_info['mismatches']}. "
       f"Font {pdf_info['font']} {pdf_info['font_size_pt']}pt throughout; slips {pdf_info['slip_width_mm']} x {pdf_info['slip_height_mm']} mm; "
       f"usernames outside padding: {readback['text_outside_padding']}.")
    wb.save(path)


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--extractions", nargs="*", default=[])
    ap.add_argument("--story-shares")
    ap.add_argument("--overrides")
    ap.add_argument("--config", default=os.path.join(HERE, "config.json"))
    ap.add_argument("--label", default="provisional")
    ap.add_argument("--out", default=os.path.join(HERE, "output"))
    a = ap.parse_args()
    cfg = json.load(open(a.config))
    os.makedirs(a.out, exist_ok=True)

    comments, runs = merge_extractions(a.extractions)
    rows = evaluate(comments, cfg, load_csv(a.overrides))
    bonus_rows, share_log = story_bonus(rows, load_csv(a.story_shares), cfg)

    expected = Counter()
    for r in rows + bonus_rows:
        if r["status"] in COUNTED:
            expected[r["username"]] += r["valid"] + r["bonus"]
    slip_list = [u for u in sorted(expected, key=str.lower) for _ in range(expected[u])]

    stamp = dt.datetime.now(ZoneInfo(cfg["timezone"])).strftime("%Y%m%d-%H%M")
    base = f"giveaway-{a.label}-{stamp}"
    pdf_path = os.path.join(a.out, base + "-slips.pdf")
    xlsx_path = os.path.join(a.out, base + "-master.xlsx")
    pdf_info = slips.make_pdf(slip_list, pdf_path)
    rb = slips.read_back(pdf_path)
    mism = {u: (expected.get(u, 0), rb["counts"].get(u, 0)) for u in set(expected) | set(rb["counts"])
            if expected.get(u, 0) != rb["counts"].get(u, 0)}
    pdf_info["mismatches"] = len(mism)
    build_workbook(xlsx_path, cfg, runs, comments, rows, bonus_rows, share_log, pdf_info, rb, a.label)

    st = Counter(r["status"] for r in rows)
    summary = {
        "label": a.label, "extractions": len(runs), "comments_extracted": len(comments),
        "instagram_reported_count": runs[-1]["meta"].get("comments_count_reported") if runs else None,
        "eligible_comment_entries": sum(r["valid"] for r in rows),
        "bonus_entries": sum(r["bonus"] for r in bonus_rows),
        "unique_entrants": len(expected), "excluded": st[EXCLUDED], "needs_review": st[REVIEW],
        "exclusion_reasons": Counter(r["notes"].split(";")[0] for r in rows if r["status"] == EXCLUDED),
        "total_slips_required": sum(expected.values()), "slips_read_back_from_pdf": sum(rb["counts"].values()),
        "per_user_mismatches": mism, "pdf_pages": pdf_info["pages"], "font_size_pt": pdf_info["font_size_pt"],
        "font_sizes_found_in_pdf": rb["font_sizes"], "text_outside_padding": rb["text_outside_padding"],
        "slips_per_page_read_back": rb["per_page"],
        "max_repeat_user": max(expected.items(), key=lambda kv: kv[1]) if expected else None,
        "xlsx": xlsx_path, "pdf": pdf_path,
    }
    with open(os.path.join(a.out, base + "-verification.json"), "w") as f:
        json.dump(summary, f, indent=2, default=str)
    print(json.dumps(summary, indent=2, default=str))
    if mism or summary["total_slips_required"] != summary["slips_read_back_from_pdf"] or rb["text_outside_padding"]:
        raise SystemExit("VERIFICATION FAILED - do not print")


if __name__ == "__main__":
    main()
