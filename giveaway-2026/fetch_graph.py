#!/usr/bin/env python3
"""Extract every comment (and reply) on an Instagram post via Meta's official
Instagram Graph API, saving each raw API page for audit.

Requires an access token for the Instagram professional account that OWNS the
post (permissions: instagram_basic, instagram_manage_comments,
pages_show_list, pages_read_engagement). In the cloud session the token is
injected by the network proxy, so no token is passed on the command line; for
local use set GRAPH_TOKEN.

Usage:
  python3 fetch_graph.py --shortcode DgHORz7Tv2F --out output/extractions

Writes  <out>/<UTC timestamp>/raw/*.json   (every API response, unmodified)
        <out>/<UTC timestamp>/comments.json (normalised, de-duplicated by ID)
        <out>/<UTC timestamp>/post.json     (caption, comments_count, like_count)
"""
import argparse
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://graph.facebook.com/"
COMMENT_FIELDS = "id,text,timestamp,username,like_count,hidden,parent_id,from{id,username}"
MEDIA_FIELDS = "id,shortcode,permalink,timestamp,caption,comments_count,like_count,username,media_type"


class Graph:
    def __init__(self, raw_dir):
        self.raw_dir = raw_dir
        self.n = 0
        # Real token only if supplied locally; in the cloud the proxy injects it.
        self.token = os.environ.get("GRAPH_TOKEN", "proxy-injected")

    def get(self, path_or_url, params=None, label="req"):
        url = path_or_url if path_or_url.startswith("http") else BASE + path_or_url
        if params:
            url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
        req = urllib.request.Request(url, headers={"Authorization": "Bearer " + self.token})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    body = json.loads(r.read().decode("utf-8"))
                break
            except urllib.error.HTTPError as e:
                detail = e.read().decode("utf-8", "replace")
                if e.code in (429, 500, 502, 503) and attempt < 4:
                    time.sleep(2 ** attempt * 3)
                    continue
                raise SystemExit(f"Graph API error {e.code} on {label}: {detail[:800]}")
            except urllib.error.URLError as e:
                if attempt < 4:
                    time.sleep(2 ** attempt * 3)
                    continue
                raise SystemExit(f"Network error on {label}: {e}")
        self.n += 1
        safe_url = url.split("access_token=")[0]
        with open(os.path.join(self.raw_dir, f"{self.n:04d}_{label}.json"), "w") as f:
            json.dump({"request": safe_url, "fetched_at_utc": now_utc(), "response": body}, f, indent=1)
        return body

    def paged(self, path, params, label):
        body = self.get(path, params, label)
        while True:
            for item in body.get("data", []):
                yield item
            nxt = body.get("paging", {}).get("next")
            if not nxt:
                return
            body = self.get(nxt, None, label)


def now_utc():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def find_media(g, shortcode, max_pages):
    accounts = g.get("me/accounts", {"fields": "name,instagram_business_account{id,username}", "limit": 100}, "accounts")
    ig_users = [a["instagram_business_account"] for a in accounts.get("data", []) if a.get("instagram_business_account")]
    if not ig_users:
        raise SystemExit("Token has no linked Instagram professional account (check pages_show_list / instagram_basic).")
    for igu in ig_users:
        body = g.get(f"{igu['id']}/media", {"fields": MEDIA_FIELDS, "limit": 50}, f"media_{igu['username']}")
        for _ in range(max_pages):
            for m in body.get("data", []):
                if m.get("shortcode") == shortcode:
                    return igu, m
            nxt = body.get("paging", {}).get("next")
            if not nxt:
                break
            body = g.get(nxt, None, f"media_{igu['username']}")
    # Not owned by this token's accounts — try reading public metadata via Business Discovery.
    owners = ", ".join("@" + u["username"] for u in ig_users)
    for other in ("simone_anderson", "prime.piece"):
        try:
            bd = g.get(ig_users[0]["id"], {"fields": f"business_discovery.username({other}){{media.limit(50){{{MEDIA_FIELDS}}}}}"}, f"discovery_{other}")
            for m in bd.get("business_discovery", {}).get("media", {}).get("data", []):
                if m.get("shortcode") == shortcode:
                    raise SystemExit(
                        f"Post {shortcode} is owned by @{other}, not by {owners}. Instagram only exposes the full "
                        f"comment list to the owning account, so a token from @{other}'s account is needed. "
                        f"Public metadata found: comments_count={m.get('comments_count')} like_count={m.get('like_count')}.")
        except SystemExit as e:
            if "owned by" in str(e):
                raise
    raise SystemExit(f"Post {shortcode} not found in recent media of {owners}.")


def norm(c, source_parent=None):
    frm = c.get("from") or {}
    return {
        "comment_id": c.get("id"),
        "username": (c.get("username") or frm.get("username") or "").strip(),
        "from_id": frm.get("id"),
        "text": c.get("text") or "",
        "timestamp_utc": c.get("timestamp"),
        "parent_id": c.get("parent_id") or source_parent,
        "is_reply": bool(c.get("parent_id") or source_parent),
        "hidden": c.get("hidden"),
        "like_count": c.get("like_count"),
        "source": "Instagram Graph API",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shortcode", required=True)
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "output", "extractions"))
    ap.add_argument("--max-media-pages", type=int, default=20)
    a = ap.parse_args()

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    run_dir = os.path.join(a.out, stamp)
    raw_dir = os.path.join(run_dir, "raw")
    os.makedirs(raw_dir, exist_ok=True)
    g = Graph(raw_dir)

    igu, media = find_media(g, a.shortcode, a.max_media_pages)
    started = now_utc()
    seen, out, dupes = set(), [], 0

    def add(c):
        nonlocal dupes
        if c["comment_id"] in seen:
            dupes += 1
            return
        seen.add(c["comment_id"])
        out.append(c)

    top = list(g.paged(f"{media['id']}/comments", {"fields": COMMENT_FIELDS, "limit": 50}, "comments"))
    for c in top:
        add(norm(c))
    for c in top:
        # Fetch replies separately with full pagination (nested replies can be truncated).
        for r in g.paged(f"{c['id']}/replies", {"fields": COMMENT_FIELDS, "limit": 50}, f"replies_{c['id']}"):
            add(norm(r, source_parent=c["id"]))

    # Re-read the post counts AFTER pulling comments, so the comparison is like-for-like.
    post = g.get(media["id"], {"fields": MEDIA_FIELDS}, "post_after")
    meta = {
        "shortcode": a.shortcode,
        "media_id": media["id"],
        "owner": igu["username"],
        "permalink": post.get("permalink"),
        "posted_at_utc": post.get("timestamp"),
        "caption": post.get("caption"),
        "comments_count_reported": post.get("comments_count"),
        "like_count_reported": post.get("like_count"),
        "extraction_started_utc": started,
        "extraction_finished_utc": now_utc(),
        "top_level_comments": len(top),
        "replies": len(out) - len(top),
        "total_unique_comments": len(out),
        "duplicate_ids_dropped": dupes,
        "api_requests": g.n,
    }
    with open(os.path.join(run_dir, "post.json"), "w") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    with open(os.path.join(run_dir, "comments.json"), "w") as f:
        json.dump({"meta": meta, "comments": out}, f, indent=1, ensure_ascii=False)
    print(json.dumps({k: v for k, v in meta.items() if k != "caption"}, indent=2))
    print("RUN_DIR", run_dir)


if __name__ == "__main__":
    sys.exit(main())
