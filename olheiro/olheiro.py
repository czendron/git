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


def call(path, optional=False, **params):
    req = urllib.request.Request(API + path + "?" + urllib.parse.urlencode(params))
    key = os.environ.get("YOUTUBE_API_KEY")
    if key:
        req.add_header("X-goog-api-key", key)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as err:
        if optional and err.code in (403, 404):
            body = err.read().decode("utf-8", "replace")
            if "quota" not in body.lower():
                return None
            sys.exit(f"YouTube API quota exhausted on {path}")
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


# Titles of compilations and hashtag bait, which hold no story to learn from.
JUNK_TITLE = re.compile(
    r"ranking|compilation|funniest .*moments|try not to laugh|can.t stop laughing", re.I
)
# "ai" and "ia" are ordinary words in several languages, so bare ones count only in capitals.
FAKE = re.compile(
    r"(?i:\bai[ -]?(slop|generated|video)\b|\b(is|it.?s|this|fake) ai\b|\bé ia\b|\bes ia\b"
    r"|feito (com|por) ia|hecho con ia|\bslop\b|нейросеть)|\bAI\b|\bIA\b|\bИИ\b"
)
MOVED = re.compile(
    r"(?i:\bcry(ing)?\b|\bcried\b|\btears\b|beautiful|wholesome|my heart|chorei|chorando|emocion"
    r"|que lindo|llor[ée]|hermoso|bellissimo|commovente|до слез|감동|눈물|泣|感動)|😭|🥹|😢"
)


def blocked_channels(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "bloqueados.txt")):
    """Channels the owner rejected, one name per line."""
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as f:
        return {line.strip() for line in f if line.strip() and not line.startswith("#")}


def comment_signals(comments):
    """Return the share of comments that call the video fake, and that were moved by it."""
    n = max(len(comments), 1)
    fake = sum(1 for c in comments if FAKE.search(c))
    moved = sum(1 for c in comments if MOVED.search(c))
    # One stray mention does not condemn a video.
    return (fake / n if fake >= 2 else 0.0), moved / n


def fetch_comments(video_id):
    """Top comments of a video, or None when they cannot be read (usually turned off)."""
    data = call(
        "commentThreads",
        optional=True,
        part="snippet",
        videoId=video_id,
        maxResults=100,
        order="relevance",
        textFormat="plainText",
    )
    if data is None:
        return None
    return [i["snippet"]["topLevelComment"]["snippet"]["textDisplay"] for i in data.get("items", [])]


def judge(rows, wanted, max_fake, min_comments):
    """Keep the best-scored videos whose comments do not call them fake."""
    kept = []
    # Each video costs one quota unit, so stop well before reading everything.
    for r in rows[: wanted * 6]:
        comments = fetch_comments(r["id"])
        if comments is None or len(comments) < min_comments:
            continue
        fake, moved = comment_signals(comments)
        if fake >= max_fake:
            continue
        r["moved_pct"] = round(moved * 100)
        r["fake_pct"] = round(fake * 100)
        r["score"] = round(r["score"] + min(moved, 0.4) * 20, 2)
        kept.append(r)
    kept.sort(key=lambda r: r["score"], reverse=True)
    return kept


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


def collect(days, min_seconds, max_seconds, min_views, now):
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

    blocked = blocked_channels()
    rows = []
    for v in videos:
        stats, snip = v.get("statistics", {}), v["snippet"]
        views = int(stats.get("viewCount", 0))
        length = seconds(v["contentDetails"].get("duration"))
        if views < min_views or not min_seconds <= length <= max_seconds:
            continue
        channel = snip["channelTitle"].strip()
        if channel in blocked or re.search(r"\bai\b", channel, re.I):
            continue
        if JUNK_TITLE.search(snip["title"]):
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
                "id": v["id"],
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
        f.write("Ordenado por números e comentários; ninguém assistiu aos vídeos ainda.\n\n")
        f.write("| # | Vídeo | Canal | Busca | s | Views | Views/dia | Emoção % | Fala em IA % |\n")
        f.write("|---|---|---|---|---|---|---|---|---|\n")
        for i, r in enumerate(rows, 1):
            title = r["title"].replace("|", "/").replace("[", "(").replace("]", ")")[:80]
            channel = r["channel"].replace("|", "/")
            f.write(
                f"| {i} | [{title}]({r['url']}) | {channel} | {r['language']} | {r['seconds']} "
                f"| {r['views']:,} | {r['views_per_day']:,} | {r['moved_pct']} | {r['fake_pct']} |\n"
            )
    return md_path, csv_path


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--days", type=int, default=30, help="only videos published in the last N days")
    p.add_argument("--min-seconds", type=int, default=15)
    p.add_argument("--max-seconds", type=int, default=90)
    p.add_argument("--max-fake", type=float, default=0.04, help="drop when this share of comments says AI/fake")
    p.add_argument("--min-comments", type=int, default=20, help="drop when there are too few comments to judge")
    p.add_argument("--min-views", type=int, default=50000)
    p.add_argument("--top", type=int, default=30)
    p.add_argument("--out", default="resultados")
    a = p.parse_args()
    now = dt.datetime.now(dt.timezone.utc)
    rows = collect(a.days, a.min_seconds, a.max_seconds, a.min_views, now)
    rows = judge(rows, a.top, a.max_fake, a.min_comments)
    if not rows:
        sys.exit("No video passed the filters.")
    print(*write(rows, a.out, a.top, now), sep="\n")


if __name__ == "__main__":
    main()
