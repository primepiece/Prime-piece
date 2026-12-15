"""SYNTHETIC test data only - every username is fake ('sample_...'). Used to prove the
rules, de-duplication, slip counts and PDF layout before real data exists."""
import json
import os
import sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def c(cid, user, text, ts, parent=None, hidden=False):
    return {"comment_id": cid, "username": user, "from_id": None, "text": text, "timestamp_utc": ts,
            "parent_id": parent, "is_reply": bool(parent), "hidden": hidden, "like_count": 0, "source": "SYNTHETIC TEST"}


run1 = [c(f"T{i:03d}", "sample_repeat_entrant", f"@sample_friend_{i % 4} love this!", f"2026-11-28T0{i % 9}:00:00+0000") for i in range(10)]
run1 += [
    c("T100", "sample_user_a", "@sample_friend_x 😍 we need this", "2026-11-28T01:00:00+0000"),
    c("T101", "sample_user_a", "@sample_friend_x 😍 we need this", "2026-11-28T01:05:00+0000"),
    c("T102", "prime.piece", "@sample_user_a thank you, good luck!", "2026-11-28T01:10:00+0000", parent="T100"),
    c("T103", "sample_no_tag", "So beautiful", "2026-11-28T02:00:00+0000"),
    c("T104", "sample_brand_only", "@prime.piece @simone_anderson", "2026-11-28T02:00:00+0000"),
    c("T105", "sample_self_tag", "@sample_self_tag me!", "2026-11-28T02:00:00+0000"),
    c("T106", "sample_friend_x", "@sample_user_a yesss", "2026-11-28T03:00:00+0000", parent="T100"),
    c("T107", "sample_hidden", "@sample_friend_y check", "2026-11-28T03:00:00+0000", hidden=True),
    c("T108", "sample_formula", "=HYPERLINK(\"x\") @sample_friend_z", "2026-11-28T03:00:00+0000"),
    c("T109", "abcdefghijklmnopqrstuvwxyz_mmm", "@sample_friend_w", "2026-11-28T03:00:00+0000"),
    c("T110", "sample_deleted_later", "@sample_friend_v", "2026-11-28T03:00:00+0000"),
    c("T111", "sample_email_only", "contact me at someone@example.com", "2026-11-28T03:00:00+0000"),
]
run2 = [x for x in run1 if x["comment_id"] != "T110"] + [
    c("T001", "sample_repeat_entrant", "@sample_friend_1 love this!", "2026-11-28T01:00:00+0000"),  # duplicate ID
    c("T200", "sample_late", "@sample_friend_q", "2026-11-29T05:00:01+0000"),   # 18:00:01 NZDT -> late
    c("T201", "sample_just_in_time", "@sample_friend_q", "2026-11-29T05:00:00+0000"),  # exactly 18:00 -> in
]
for name, rows in (("run1", run1), ("run2", run2)):
    d = os.path.join(out, name)
    os.makedirs(d, exist_ok=True)
    json.dump({"meta": {"source": "SYNTHETIC TEST", "comments_count_reported": len(rows) + 2, "caption": None,
                        "total_unique_comments": len(rows), "replies": 2, "duplicate_ids_dropped": 0,
                        "extraction_finished_utc": "test"}, "comments": rows},
              open(os.path.join(d, "comments.json"), "w"), indent=1, ensure_ascii=False)
open(os.path.join(out, "story_shares.csv"), "w").write(
    "username,verified_by,evidence\nsample_user_a,host,screenshot 1\n@Sample_User_A,host,dup line\nsample_no_tag,host,x\nsample_nobody,host,x\n")
open(os.path.join(out, "overrides.csv"), "w").write(
    "target,decision,reason\n@sample_formula,verified,host checked profile\n")
print("ok")
