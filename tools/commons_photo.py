# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow"]
# ///
"""Find and fetch openly licensed photos from Wikimedia Commons, with attribution.

  uv run tools/commons_photo.py search "Ramanathaswamy temple corridor" [n]
  uv run tools/commons_photo.py preview out.jpg "File:A.jpg" "File:B.jpg" ...   # labelled contact sheet
  uv run tools/commons_photo.py get "File:Some photo.jpg" public/images/name.jpg

`get` resizes to 720 px wide and prints a JSON `image` object for locations.json/events.json.
Only public-domain, CC0, CC BY and CC BY-SA files are accepted (no NC/ND, no fair use).
"""
from __future__ import annotations

import html
import io
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from PIL import Image, ImageDraw

API = "https://commons.wikimedia.org/w/api.php"
UA = "RamayanaYatra/0.1 (educational map project; Wikimedia Commons attribution tool)"
OK_LICENSE = re.compile(r"^(public domain|pd\b|pd-|cc0|cc by(-sa)? \d|godl-india)", re.I)


def _get(url: str, timeout: int) -> bytes:
    """GET with polite pacing and backoff on 429/503 (honours Retry-After)."""
    for attempt in range(6):
        time.sleep(1.0)  # be gentle with Wikimedia
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == 5:
                raise
            wait = int(e.headers.get("Retry-After") or 0) or 5 * 2 ** attempt
            print(f"# rate limited, waiting {wait}s", file=sys.stderr)
            time.sleep(min(wait, 120))
    raise RuntimeError("unreachable")


def api(**params) -> dict:
    params |= {"format": "json"}
    return json.loads(_get(f"{API}?{urllib.parse.urlencode(params)}", 60))


def fetch(url: str) -> bytes:
    return _get(url, 120)


def strip(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s or ""))).strip()


def info(pages: dict) -> list[dict]:
    out = []
    for p in pages.values():
        if "imageinfo" not in p:
            continue
        ii = p["imageinfo"][0]
        m = ii.get("extmetadata", {})
        g = lambda k: strip(m.get(k, {}).get("value", ""))
        lic = g("LicenseShortName")
        out.append({
            "title": p["title"], "w": ii.get("width"), "h": ii.get("height"),
            "license": lic, "licenseUrl": g("LicenseUrl"), "artist": g("Artist") or g("Credit"),
            "desc": g("ImageDescription")[:160], "page": ii.get("descriptionurl"), "thumb": ii.get("thumburl"),
            "ok": bool(OK_LICENSE.search(lic)) and ii.get("mime", "image/jpeg") in ("image/jpeg", "image/png"),
        })
    return out


def search(q: str, n: int = 8) -> list[dict]:
    d = api(action="query", generator="search", gsrsearch=q, gsrnamespace=6, gsrlimit=n,
            prop="imageinfo", iiprop="url|size|mime|extmetadata", iiurlwidth=960)
    return info(d.get("query", {}).get("pages", {}))


def lookup(title: str) -> dict:
    d = api(action="query", titles=title, prop="imageinfo", iiprop="url|size|mime|extmetadata", iiurlwidth=960)
    r = info(d["query"]["pages"])
    if not r:
        raise SystemExit(f"not found: {title}")
    return r[0]


def main() -> None:
    cmd, *args = sys.argv[1:]
    if cmd == "search":
        for r in search(args[0], int(args[1]) if len(args) > 1 else 8):
            flag = "OK " if r["ok"] else "NO "
            print(f"{flag}{r['title'][:70]:70s} {r['w']}x{r['h']} | {r['license']} | {r['artist'][:30]}")
    elif cmd == "preview":
        out, titles = args[0], args[1:]
        tiles = []
        for i, t in enumerate(titles):
            r = lookup(t)
            im = Image.open(io.BytesIO(fetch(r["thumb"]))).convert("RGB")
            im = im.resize((480, round(im.height * 480 / im.width)))
            d = ImageDraw.Draw(im)
            d.rectangle((0, 0, 480, 22), fill=(0, 0, 0))
            d.text((6, 5), f"{i + 1}. {t[5:60]} [{r['license']}]", fill=(255, 255, 255))
            tiles.append(im)
        cols = 2
        rows = (len(tiles) + cols - 1) // cols
        rh = [max(t.height for t in tiles[k * cols:(k + 1) * cols]) for k in range(rows)]
        sheet = Image.new("RGB", (480 * cols + 10, sum(rh) + 10 * rows), (40, 40, 40))
        y = 0
        for k in range(rows):
            for j, t in enumerate(tiles[k * cols:(k + 1) * cols]):
                sheet.paste(t, (j * 490, y))
            y += rh[k] + 10
        sheet.save(out, quality=80)
        print(out)
    elif cmd == "get":
        title, dest, *rest = args
        max_ratio = float(rest[0]) if rest else 0.0  # e.g. 0.75: crop tall images to at most 4:3 (h/w), centred
        r = lookup(title)
        if not r["ok"]:
            raise SystemExit(f"licence not allowed: {r['license']}")
        im = Image.open(io.BytesIO(fetch(r["thumb"]))).convert("RGB")
        if max_ratio and im.height / im.width > max_ratio:
            h = round(im.width * max_ratio)
            top = (im.height - h) // 2
            im = im.crop((0, top, im.width, top + h))
        w = min(720, im.width)
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        im.save(dest, "JPEG", quality=80, optimize=True, progressive=True)
        lic_url = r["licenseUrl"] or "https://creativecommons.org/publicdomain/mark/1.0/"
        print(json.dumps({
            "src": dest.split("public/", 1)[-1], "width": im.width, "height": im.height,
            "alt": "", "caption": "", "credit": f"Photo: {r['artist'] or 'unknown'}",
            "license": r["license"], "licenseUrl": lic_url.replace("http://", "https://"),
            "sourceUrl": r["page"], "changes": "cropped and resized" if max_ratio and r["h"] / r["w"] > max_ratio else "resized",
        }, ensure_ascii=False))
        print(f"# desc: {r['desc']}", file=sys.stderr)
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
