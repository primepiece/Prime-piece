#!/usr/bin/env python3
"""Fallback: normalise a comment export CSV (from a comment-export tool, or a
manual transcription) into the same comments.json format fetch_graph.py writes.

Column names are matched case-insensitively against common variants; pass
--map to override, e.g. --map username=Author text=Comment timestamp=Date id=ID

Usage:
  python3 import_csv.py export.csv --source "ExportComments CSV 29 Nov 18:05" \
      --reported-count 812 --caption-file caption.txt
"""
import argparse
import csv
import datetime as dt
import hashlib
import json
import os

ALIASES = {
    "username": ["username", "user", "author", "profile", "user name", "owner username", "commenter"],
    "text": ["text", "comment", "comment text", "message", "content"],
    "timestamp": ["timestamp", "date", "time", "created", "created_at", "datetime", "comment date"],
    "id": ["id", "comment id", "comment_id", "commentid"],
    "parent_id": ["parent_id", "parent id", "reply to", "parent"],
}


def parse_ts(s):
    s = (s or "").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%S.%f%z", "%Y-%m-%d %H:%M:%S%z",
                "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M"):
        try:
            t = dt.datetime.strptime(s.replace("Z", "+0000") if fmt.endswith("%z") else s, fmt)
            if t.tzinfo is None:
                raise ValueError("naive")
            return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+0000")
        except ValueError:
            continue
    return "UNPARSED:" + s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("--source", required=True, help="Describe where the CSV came from and when")
    ap.add_argument("--map", nargs="*", default=[])
    ap.add_argument("--reported-count", type=int, help="Comment count Instagram displays on the post")
    ap.add_argument("--caption-file")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "output", "extractions"))
    a = ap.parse_args()

    with open(a.csv, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    headers = {h.lower().strip(): h for h in rows[0].keys()} if rows else {}
    col = {}
    for k, names in ALIASES.items():
        col[k] = next((headers[n] for n in names if n in headers), None)
    for m in a.map:
        k, v = m.split("=", 1)
        col[k] = v
    if not col["username"] or not col["text"]:
        raise SystemExit(f"Could not find username/text columns in {list(headers.values())}; use --map")

    seen, out, dupes = set(), [], 0
    for i, r in enumerate(rows, start=2):
        u = (r.get(col["username"]) or "").strip().lstrip("@")
        text = r.get(col["text"]) or ""
        ts = parse_ts(r.get(col["timestamp"])) if col["timestamp"] else None
        cid = (r.get(col["id"]) or "").strip() if col["id"] else ""
        key = cid or hashlib.sha1(f"{u.lower()}|{text}|{ts}".encode()).hexdigest()[:16]
        if key in seen:
            dupes += 1
            continue
        seen.add(key)
        pid = (r.get(col["parent_id"]) or "").strip() if col["parent_id"] else ""
        out.append({
            "comment_id": cid or f"CSV-row{i}-{key}",
            "username": u, "from_id": None, "text": text, "timestamp_utc": ts,
            "parent_id": pid or None, "is_reply": bool(pid), "hidden": None, "like_count": None,
            "source": f"{a.source} (row {i})",
        })

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    run_dir = os.path.join(a.out, stamp + "_csv")
    os.makedirs(run_dir, exist_ok=True)
    caption = open(a.caption_file, encoding="utf-8").read() if a.caption_file else None
    meta = {
        "shortcode": "DgHORz7Tv2F", "source": a.source, "source_file": os.path.abspath(a.csv),
        "caption": caption, "comments_count_reported": a.reported_count,
        "extraction_finished_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "total_unique_comments": len(out), "duplicate_ids_dropped": dupes,
        "csv_rows": len(rows), "column_map": col,
        "replies": sum(c["is_reply"] for c in out),
    }
    with open(os.path.join(run_dir, "comments.json"), "w") as f:
        json.dump({"meta": meta, "comments": out}, f, indent=1, ensure_ascii=False)
    print(json.dumps(meta, indent=2, ensure_ascii=False))
    print("RUN_DIR", run_dir)


if __name__ == "__main__":
    main()
