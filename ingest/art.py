"""Download flags, emblems and project photos from Wikimedia Commons, with credits.

    python3 ingest/art.py            # fetch what's missing
    python3 ingest/art.py --all      # fetch everything again

Only free licenses are accepted. Photos are matched to projects by hand, never by search.
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT, CREDITS = ROOT / "public" / "art", ROOT / "data" / "art.json"
UA = {"User-Agent": "wheres-my-bridge/1.0 (open source public projects tracker)"}
FREE = re.compile(r"^(public domain|pd|cc0|cc by(-sa)? \d|no restrictions|attribution|copyrighted free use)", re.I)

STATE_NAMES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware",
    "DC": "the District of Columbia", "FL": "Florida", "GA": "Georgia (U.S. state)", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana",
    "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan",
    "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire",
    "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma",
    "OR": "Oregon", "PA": "Pennsylvania", "PR": "Puerto Rico", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee",
    "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}
MANIFEST = json.loads((ROOT / "ingest" / "art.manifest.json").read_text())
WIDTH = {"flags": 330, "teams": 330, "photos": 960}


def fetch(url):
    for wait in (3, 10, 30, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if wait is None or e.code not in (429, 500, 503):
                raise
            time.sleep(wait)


def info(titles, width):
    out = {}
    for i in range(0, len(titles), 40):
        q = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "imageinfo", "iiprop": "url|extmetadata", "redirects": 1,
                                    "iiurlwidth": width, "titles": "|".join("File:" + t for t in titles[i:i + 40])})
        res = json.loads(fetch("https://commons.wikimedia.org/w/api.php?" + q))["query"]
        renamed = {r["from"]: r["to"] for r in res.get("normalized", []) + res.get("redirects", [])}
        pages = {p["title"]: p["imageinfo"][0] for p in res["pages"].values() if p.get("imageinfo")}
        for t in titles[i:i + 40]:
            key = "File:" + t
            for _ in range(2):
                key = renamed.get(key, key)
            if key in pages:
                out[t] = pages[key]
    return out


def color(path):
    """The flag or emblem's strongest color, dark enough to read on white and light enough on black."""
    try:
        from PIL import Image  # only needed when adding art
    except ImportError:
        return None
    import colorsys
    tally = {}
    for r, g, b, a in Image.open(path).convert("RGBA").resize((60, 60)).getdata():
        h, s_, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if a > 200 and s_ > 0.35 and v > 0.25:
            slot = tally.setdefault(round(h * 12) % 12, [0, 0.0, 0.0, 0.0])
            for i, x in enumerate((1, r, g, b)):
                slot[i] += x
    if not tally:
        return "#5f6b68"
    n, r, g, b = max(tally.values())
    h, l, s_ = colorsys.rgb_to_hls(r / n / 255, g / n / 255, b / n / 255)
    return "#%02x%02x%02x" % tuple(round(x * 255) for x in colorsys.hls_to_rgb(h, min(0.6, max(0.42, l)), max(0.45, min(s_, 0.8))))


def text(meta, key):
    s = html.unescape(re.sub(r"<[^>]+>", " ", meta.get(key, {}).get("value", "")))
    return re.sub(r"\s+", " ", s).strip()


def main():
    again = "--all" in sys.argv
    wanted = {"flags": {k.lower(): f"Flag of {v}.svg" for k, v in STATE_NAMES.items()} | MANIFEST["flags"], "teams": MANIFEST["teams"], "photos": MANIFEST["photos"]}
    old = json.loads(CREDITS.read_text()) if CREDITS.exists() else {}
    credits, problems = {}, []
    for kind, items in wanted.items():
        folder = OUT / kind
        folder.mkdir(parents=True, exist_ok=True)
        credits[kind] = {}
        found = info(sorted(set(items.values())), WIDTH[kind])
        for key, title in items.items():
            i = found.get(title)
            meta = i["extmetadata"] if i else {}
            license_ = text(meta, "LicenseShortName")
            if not i or not FREE.match(license_):
                problems.append(f"{kind}/{key}: {title}: {'missing' if not i else 'license ' + license_}")
                continue
            url = i.get("thumburl") or i["url"]
            name = key if kind != "photos" else re.sub(r"[^a-z0-9]+", "-", title.rsplit(".", 1)[0].lower()).strip("-")[:60]
            path = folder / (name + ("." + url.split("?")[0].rsplit(".", 1)[-1].lower().replace("jpeg", "jpg")))
            if again or not path.exists() or old.get(kind, {}).get(key, {}).get("title") != title:
                path.write_bytes(fetch(url))
                time.sleep(0.4)
            author = text(meta, "Artist")
            credits[kind][key] = {"file": f"/art/{kind}/{path.name}", "title": title, "author": author[:120] or None, "license": license_,
                                  "licenseUrl": text(meta, "LicenseUrl") or None, "page": i["descriptionurl"]}
            if kind != "photos":
                credits[kind][key]["color"] = color(path) or old.get(kind, {}).get(key, {}).get("color")
    CREDITS.write_text(json.dumps(credits, indent=1, ensure_ascii=False) + "\n")
    print({k: len(v) for k, v in credits.items()})
    print("\n".join(problems))
    sys.exit(bool(problems))


if __name__ == "__main__":
    main()
