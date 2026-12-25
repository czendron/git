"""Scout: find short cat videos on YouTube and rank them.

The API key goes in YOUTUBE_API_KEY, or is added to the request by the
environment's network proxy (header X-goog-api-key), in which case no
variable is needed. Standard library only.
"""

import argparse
import csv
import datetime as dt
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

API = "https://youtube.googleapis.com/youtube/v3/"

# One search costs 100 of the 10,000 daily quota units.
QUERIES = [
    ("en", "cat story"),
    ("en", "funny cat shorts"),
    ("pt", "gato engraçado"),
    ("pt", "história de gato emocionante"),
    ("es", "historia de gato"),
    ("ja", "猫 アニメ 感動"),
    ("ko", "고양이 감동"),
    ("ru", "кот история"),
    ("it", "gatto divertente"),
]


def call(path, **params):
    req = urllib.request.Request(API + path + "?" + urllib.parse.urlencode(params))
    key = os.environ.get("YOUTUBE_API_KEY")
    if key:
        req.add_header("X-goog-api-key", key)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", "replace")[:500]
        sys.exit(f"YouTube API error {err.code} on {path}: {body}")


def seconds(duration):
    """Convert an ISO 8601 duration such as PT1M5S to seconds."""
    m = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", duration or "")
    if not m:
        return 0
    d, h, mi, s = (int(x or 0) for x in m.groups())
    return d * 86400 + h * 3600 + mi * 60 + s


def chunks(items, size=50):
    for i in range(0, len(items), size):
        yield items[i : i + size]


def score(views, likes, comments, subs, age_days):
    """Higher is better: reach per day, reach beyond the channel, engagement.

    Returns (total, views_per_day, views_per_subscriber, engagement).
    """
    per_day = views / max(age_days, 1.0)
    # A floor of 1,000 keeps tiny or hidden subscriber counts from dominating.
    per_sub = views / max(subs, 1000)
    engagement = (likes + 3 * comments) / max(views, 1)
    total = (
        math.log10(per_day + 1) * 2
        + math.log10(per_sub + 1) * 3
        + min(engagement, 0.15) * 20
    )
    return total, per_day, per_sub, engagement


def collect(days, max_seconds, min_views, now):
    after = (now - dt.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
    found = {}
    for lang, query in QUERIES:
        data = call(
            "search",
            part="id",
            type="video",
            videoDuration="short",
            order="viewCount",
            publishedAfter=after,
            relevanceLanguage=lang,
            maxResults=50,
            q=query,
        )
        for item in data.get("items", []):
            found.setdefault(item["id"]["videoId"], lang)

    videos = []
    for batch in chunks(list(found)):
        videos += call("videos", part="snippet,statistics,contentDetails", id=",".join(batch)).get("items", [])

    channel_ids = sorted({v["snippet"]["channelId"] for v in videos})
    subs = {}
    for batch in chunks(channel_ids):
        for c in call("channels", part="statistics", id=",".join(batch)).get("items", []):
            subs[c["id"]] = int(c["statistics"].get("subscriberCount", 0))

    rows = []
    for v in videos:
        stats, snip = v.get("statistics", {}), v["snippet"]
        views = int(stats.get("viewCount", 0))
        length = seconds(v["contentDetails"].get("duration"))
        if views < min_views or not 0 < length <= max_seconds:
            continue
        published = dt.datetime.fromisoformat(snip["publishedAt"].replace("Z", "+00:00"))
        channel_subs = subs.get(snip["channelId"], 0)
        total, per_day, per_sub, engagement = score(
            views,
            int(stats.get("likeCount", 0)),
            int(stats.get("commentCount", 0)),
            channel_subs,
            (now - published).total_seconds() / 86400,
        )
        rows.append(
            {
                "score": round(total, 2),
                "title": " ".join(snip["title"].split()),
                "channel": snip["channelTitle"],
                "language": found[v["id"]],
                "seconds": length,
                "views": views,
                "views_per_day": round(per_day),
                "views_per_subscriber": round(per_sub, 1),
                "engagement_pct": round(engagement * 100, 1),
                "url": f"https://www.youtube.com/shorts/{v['id']}",
            }
        )
    rows.sort(key=lambda r: r["score"], reverse=True)

    # At most two videos per channel, so one channel cannot fill the list.
    seen, top = {}, []
    for r in rows:
        seen[r["channel"]] = seen.get(r["channel"], 0) + 1
        if seen[r["channel"]] <= 2:
            top.append(r)
    return top


def write(rows, out, top, now):
    os.makedirs(out, exist_ok=True)
    stamp = now.strftime("%Y-%m-%d")
    rows = rows[:top]
    csv_path = os.path.join(out, f"ranking-{stamp}.csv")
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    md_path = os.path.join(out, f"ranking-{stamp}.md")
    with open(md_path, "w", encoding="utf-8") as f:
        f.write(f"# Olheiro: vídeos de gato no YouTube, {stamp}\n\n")
        f.write("Ordenado só por números; ninguém assistiu aos vídeos ainda.\n\n")
        f.write("| # | Vídeo | Canal | Idioma | s | Views | Views/dia | Views/inscrito | Engaj. % |\n")
        f.write("|---|---|---|---|---|---|---|---|---|\n")
        for i, r in enumerate(rows, 1):
            title = r["title"].replace("|", "/").replace("[", "(").replace("]", ")")[:80]
            channel = r["channel"].replace("|", "/")
            f.write(
                f"| {i} | [{title}]({r['url']}) | {channel} | {r['language']} | {r['seconds']} "
                f"| {r['views']:,} | {r['views_per_day']:,} | {r['views_per_subscriber']} | {r['engagement_pct']} |\n"
            )
    return md_path, csv_path


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--days", type=int, default=30, help="only videos published in the last N days")
    p.add_argument("--max-seconds", type=int, default=90)
    p.add_argument("--min-views", type=int, default=50000)
    p.add_argument("--top", type=int, default=30)
    p.add_argument("--out", default="resultados")
    a = p.parse_args()
    now = dt.datetime.now(dt.timezone.utc)
    rows = collect(a.days, a.max_seconds, a.min_views, now)
    if not rows:
        sys.exit("No video passed the filters.")
    print(*write(rows, a.out, a.top, now), sep="\n")


if __name__ == "__main__":
    main()
