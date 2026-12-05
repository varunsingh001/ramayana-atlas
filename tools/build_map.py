# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""Bake real geography into public/data/map.json.

Inputs (run tools/fetch_data.sh first): tools/raw/{land,minor_islands,rivers}.geojson, etopo.csv
Run:   uv run tools/build_map.py      (or: python3 tools/build_map.py with numpy + pillow installed)

Per hex we compute land fraction (Natural Earth 10m), mean/std elevation (ETOPO1), river presence,
then classify into terrain ids matching src/map/terrain.ts. Biome regions (forest/desert/grassland)
are coarse hand-drawn polygons — there is no light-weight public land-cover source, and the story
needs named forests (Dandakaranya) anyway.
"""
from __future__ import annotations

import base64
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "tools" / "raw"
OUT = ROOT / "public" / "data" / "map.json"

# ---- must match src/hex.ts MAP ----
LON0, LON1, LAT0, LAT1 = 66.0, 98.0, 5.0, 38.0
PX_PER_DEG, HEX_SIZE = 100.0, 18.0
SQRT3 = math.sqrt(3)
LON_SCALE = PX_PER_DEG * math.cos(math.radians((LAT0 + LAT1) / 2))
WORLD_W, WORLD_H = (LON1 - LON0) * LON_SCALE, (LAT1 - LAT0) * PX_PER_DEG
COLS = math.ceil(WORLD_W / (SQRT3 * HEX_SIZE)) + 1
ROWS = math.ceil(WORLD_H / (1.5 * HEX_SIZE)) + 1

# ---- must match src/map/terrain.ts ----
OCEAN, COAST, PLAINS, GRASSLAND, FOREST, HILLS, MOUNTAINS, SNOW, DESERT = range(9)

# Natural Earth name -> display name (epic name first where the Ramayana uses one).
RIVERS = {
    "Ganges": "Ganga", "Yamuna": "Yamuna", "Ghäghara": "Sarayu (Ghaghara)", "Son": "Son",
    "Gandak": "Gandaki", "Sapt": "Kosi", "Godävari": "Godavari", "Krishna": "Krishna",
    "Tungabhadra": "Tungabhadra (Pampa)", "Cauvery": "Kaveri", "Kolidam": "Kollidam",
    "Narmada": "Narmada", "Tapi": "Tapti", "Mahäna Nadï": "Mahanadi", "Brahmani": "Brahmani",
    "Wainganga": "Wainganga", "Indravati": "Indravati", "Penner": "Penner", "Palar": "Palar",
    "Bhima": "Bhima", "Chambal": "Chambal", "Betwa": "Betwa", "Banas": "Banas", "Mahi": "Mahi",
    "Indus": "Sindhu (Indus)", "Sutlej": "Sutlej", "Beas": "Beas", "Ravi": "Ravi",
    "Chenab": "Chenab", "Jhelum": "Jhelum", "Brahmaputra": "Brahmaputra", "Dihang": "Brahmaputra",
    "Tista": "Teesta", "Mahaweli": "Mahaweli", "Irrawaddy": "Irrawaddy",
    "Irrawaddy Delta": "Irrawaddy", "Chindwin": "Chindwin",
}

# Coarse biome polygons, [lon, lat] rings. Applied only to low/mid land (elevation rules win).
BIOMES: list[tuple[int, str, list[tuple[float, float]]]] = [
    (DESERT, "Thar", [(69.5, 24.3), (72.0, 24.0), (74.5, 25.5), (75.3, 28.0), (74.5, 30.3), (72.5, 30.2), (70.5, 28.5), (69.3, 26.5)]),
    (DESERT, "Rann of Kutch", [(68.6, 23.4), (71.4, 23.3), (71.4, 24.3), (68.6, 24.4)]),
    (DESERT, "Balochistan", [(66.0, 25.2), (68.8, 25.2), (69.6, 28.0), (70.0, 31.5), (66.0, 31.5)]),
    (FOREST, "Dandakaranya", [(79.5, 17.3), (82.0, 17.0), (84.5, 19.0), (84.8, 22.5), (82.5, 23.0), (80.0, 21.8), (79.2, 19.5)]),
    (FOREST, "Central India (Satpura–Maikal)", [(76.0, 21.2), (79.2, 21.0), (81.8, 22.5), (81.5, 23.6), (78.0, 23.0), (76.0, 22.3)]),
    (FOREST, "Vindhya–Bundelkhand", [(78.5, 23.8), (81.8, 24.0), (82.0, 25.0), (80.8, 25.4), (79.0, 25.0)]),
    (FOREST, "Western Ghats", [(73.3, 21.0), (74.2, 21.0), (74.6, 15.5), (76.0, 12.0), (77.4, 9.5), (77.4, 8.2), (76.9, 8.3), (75.0, 12.0), (73.9, 15.5)]),
    (FOREST, "Terai", [(79.5, 28.5), (84.0, 27.3), (88.2, 26.5), (88.2, 27.0), (84.0, 27.8), (79.5, 29.3)]),
    (FOREST, "Northeast", [(89.8, 26.0), (92.5, 23.0), (94.0, 22.0), (97.5, 24.0), (97.5, 28.5), (89.8, 27.2)]),
    (FOREST, "Sundarbans", [(88.0, 21.5), (89.9, 21.6), (89.9, 22.4), (88.0, 22.4)]),
    (FOREST, "Lanka wet zone", [(79.9, 6.0), (80.8, 5.9), (81.2, 7.6), (80.6, 7.7), (79.9, 7.3)]),
    (GRASSLAND, "Indo-Gangetic plain", [(73.5, 30.8), (77.5, 30.5), (80.0, 28.8), (84.0, 27.4), (88.5, 26.3), (88.5, 24.5), (84.0, 24.5), (80.0, 25.0), (77.0, 26.5), (74.8, 28.8)]),
    (GRASSLAND, "Bengal", [(86.5, 21.5), (92.0, 21.5), (92.0, 26.0), (88.5, 26.3), (86.5, 24.0)]),
    (GRASSLAND, "Kerala–Konkan coast", [(72.6, 21.0), (73.5, 21.0), (74.0, 15.5), (75.6, 11.5), (77.0, 8.0), (76.2, 8.4), (74.5, 12.0), (73.0, 16.0)]),
    (GRASSLAND, "Kaveri delta", [(78.6, 10.3), (79.9, 10.3), (79.9, 11.6), (78.6, 11.4)]),
    (GRASSLAND, "Godavari–Krishna delta", [(80.4, 15.5), (82.6, 16.5), (82.4, 17.3), (80.6, 16.6)]),
]

# Story-critical islands too thin to survive hex sampling: (lon, lat, note). Forced to land.
FORCE_LAND = [
    (79.31, 9.29, "Rameswaram — Pamban island, start of Ram Setu"),
    (79.42, 9.20, "Dhanushkodi — tip of Pamban island"),
]

RES = 0.01  # raster resolution (degrees) for land / river / biome masks


# ---------- hex geometry (mirror of src/hex.ts) ----------
def hex_centers() -> tuple[np.ndarray, np.ndarray]:
    rows, cols = np.mgrid[0:ROWS, 0:COLS]
    x = HEX_SIZE * SQRT3 * (cols + 0.5 * (rows & 1))
    y = HEX_SIZE * 1.5 * rows
    return x.ravel(), y.ravel()


def px_to_lonlat(x: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    return LON0 + x / LON_SCALE, LAT1 - y / PX_PER_DEG


def sample_offsets(n_ring: int) -> np.ndarray:
    """Points inside a hex (pixel offsets): centre + rings out to ~0.85 * size."""
    pts = [(0.0, 0.0)]
    for k in range(1, n_ring + 1):
        r = 0.85 * HEX_SIZE * k / n_ring
        n = 6 * k
        for i in range(n):
            a = 2 * math.pi * i / n
            pts.append((r * math.cos(a), r * math.sin(a)))
    return np.array(pts)


def neighbors(col: int, row: int) -> list[tuple[int, int]]:
    if row & 1:
        d = [(1, 0), (-1, 0), (0, -1), (1, -1), (0, 1), (1, 1)]
    else:
        d = [(1, 0), (-1, 0), (-1, -1), (0, -1), (-1, 1), (0, 1)]
    return [(col + dc, row + dr) for dc, dr in d if 0 <= col + dc < COLS and 0 <= row + dr < ROWS]


# ---------- rasters ----------
W, H = round((LON1 - LON0) / RES), round((LAT1 - LAT0) / RES)


def to_raster(lon, lat):
    return (lon - LON0) / RES, (LAT1 - lat) / RES


def raster_lookup(img: np.ndarray, lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
    px, py = to_raster(lon, lat)
    px = np.clip(px.astype(int), 0, W - 1)
    py = np.clip(py.astype(int), 0, H - 1)
    return img[py, px]


def polygons(geojson_path: Path):
    for ft in json.loads(geojson_path.read_text())["features"]:
        g = ft["geometry"]
        if not g:
            continue
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            yield poly  # [exterior, *holes]


def land_mask() -> np.ndarray:
    img = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(img)
    for path in (RAW / "land.geojson", RAW / "minor_islands.geojson"):
        for poly in polygons(path):
            ext = poly[0]
            xs = [p[0] for p in ext]
            ys = [p[1] for p in ext]
            if max(xs) < LON0 - 1 or min(xs) > LON1 + 1 or max(ys) < LAT0 - 1 or min(ys) > LAT1 + 1:
                continue
            d.polygon([to_raster(x, y) for x, y in ext], fill=1)
            for hole in poly[1:]:
                d.polygon([to_raster(x, y) for x, y in hole], fill=0)
    return np.asarray(img)


def biome_mask() -> np.ndarray:
    img = Image.new("L", (W, H), 255)
    d = ImageDraw.Draw(img)
    for terrain, _name, ring in BIOMES:
        d.polygon([to_raster(x, y) for x, y in ring], fill=terrain)
    return np.asarray(img)


# ---------- rivers ----------
def douglas_peucker(pts: np.ndarray, tol: float) -> np.ndarray:
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    ab = b - a
    n = np.hypot(*ab)
    rel = pts - a
    d = np.abs(ab[0] * rel[:, 1] - ab[1] * rel[:, 0]) / n if n > 0 else np.hypot(rel[:, 0], rel[:, 1])
    i = int(np.argmax(d))
    if d[i] <= tol:
        return np.array([a, b])
    left = douglas_peucker(pts[: i + 1], tol)
    return np.vstack([left[:-1], douglas_peucker(pts[i:], tol)])


def load_rivers() -> list[dict]:
    pad = 0.5
    by_name: dict[str, dict] = {}
    for ft in json.loads((RAW / "rivers.geojson").read_text())["features"]:
        g, p = ft["geometry"], ft["properties"]
        name = RIVERS.get(p.get("name_en") or p.get("name") or "")
        if not g or not name:
            continue
        lines = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
        entry = by_name.setdefault(name, {"name": name, "rank": int(p["scalerank"]), "lines": []})
        entry["rank"] = min(entry["rank"], int(p["scalerank"]))
        for line in lines:
            run: list = []
            for x, y in line:  # split into runs inside the (padded) map box
                if LON0 - pad <= x <= LON1 + pad and LAT0 - pad <= y <= LAT1 + pad:
                    run.append((x, y))
                elif run:
                    entry["lines"].append(run); run = []
            if run:
                entry["lines"].append(run)
    out = []
    for r in by_name.values():
        lines = []
        for line in r["lines"]:
            if len(line) < 2:
                continue
            s = douglas_peucker(np.array(line), 0.015)
            lines.append([round(float(v), 3) for v in s.ravel()])
        if lines:
            out.append({"name": r["name"], "rank": r["rank"], "lines": lines})
    return sorted(out, key=lambda r: r["rank"])


# ---------- India boundary (Government of India point of view) ----------
# Points that must fall inside the official boundary — guards against using the wrong dataset.
INDIA_MUST_CONTAIN = [
    (79.5, 35.0, "Aksai Chin"),
    (74.5, 35.9, "Gilgit-Baltistan"),
    (73.9, 34.0, "Muzaffarabad"),
    (77.0, 35.4, "Siachen"),
    (93.5, 28.0, "Arunachal Pradesh"),
]


# Countries north of India, shown greyed out (Nepal/Bhutan stay in colour: Mithila is in Nepal).
MUTED_COUNTRIES = {"China", "Afghanistan", "Tajikistan", "Kyrgyzstan", "Uzbekistan", "Turkmenistan"}


def muted_mask(clon: np.ndarray, clat: np.ndarray) -> np.ndarray:
    """1 for tiles whose centre lies in a MUTED_COUNTRIES polygon (India POV, so never India's own land)."""
    feats = json.loads((RAW / "india_pov.geojson").read_text())["features"]
    found = {f["properties"].get("ADMIN") for f in feats} & MUTED_COUNTRIES
    if found != MUTED_COUNTRIES:
        raise SystemExit(f"india_pov.geojson missing countries: {MUTED_COUNTRIES - found}")
    img = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(img)
    for f in feats:
        if f["properties"].get("ADMIN") not in MUTED_COUNTRIES:
            continue
        g = f["geometry"]
        for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
            d.polygon([to_raster(x, y) for x, y in poly[0]], fill=1)
            for hole in poly[1:]:
                d.polygon([to_raster(x, y) for x, y in hole], fill=0)
    return raster_lookup(np.asarray(img), clon, clat).astype(np.uint8)


def country_borders(land_img: np.ndarray) -> list[list[float]]:
    """Land borders of every non-India country (India POV), as flat [lon, lat, ...] polylines.
    Coastline segments are dropped: a segment is kept only if there is land on both sides of it."""
    off = 0.04  # degrees to each side when testing for land
    lines: list[list[float]] = []
    for f in json.loads((RAW / "india_pov.geojson").read_text())["features"]:
        if f["properties"].get("ADMIN") == "India":
            continue  # drawn separately, in saffron
        g = f["geometry"]
        for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
            ring = np.array(poly[0])
            if ring[:, 0].max() < LON0 or ring[:, 0].min() > LON1 or ring[:, 1].max() < LAT0 or ring[:, 1].min() > LAT1:
                continue
            a, b = ring[:-1], ring[1:]
            mid = (a + b) / 2
            d = b - a
            n = np.hypot(d[:, 0], d[:, 1])
            n[n == 0] = 1
            nx, ny = -d[:, 1] / n * off, d[:, 0] / n * off  # unit normal * off
            left = raster_lookup(land_img, mid[:, 0] + nx, mid[:, 1] + ny)
            right = raster_lookup(land_img, mid[:, 0] - nx, mid[:, 1] - ny)
            inside = (mid[:, 0] >= LON0) & (mid[:, 0] <= LON1) & (mid[:, 1] >= LAT0) & (mid[:, 1] <= LAT1)
            keep = (left > 0) & (right > 0) & inside
            run: list = []
            for i, k in enumerate(keep):  # stitch consecutive kept segments into polylines
                if k:
                    if not run:
                        run.append(a[i])
                    run.append(b[i])
                elif run:
                    lines.append(run); run = []
            if run:
                lines.append(run)
    out = []
    for line in lines:
        s = douglas_peucker(np.array(line), 0.01)
        length = float(np.hypot(*np.diff(s, axis=0).T).sum()) if len(s) >= 2 else 0.0
        if length >= 0.25:  # drop delta/island slivers that pass the land-on-both-sides test

            out.append([round(float(v), 3) for v in s.ravel()])
    return out


def india_boundary() -> list[list[float]]:
    feats = [f for f in json.loads((RAW / "india_pov.geojson").read_text())["features"]
             if f["properties"].get("ADMIN") == "India"]
    if len(feats) != 1:
        raise SystemExit(f"expected one India feature in india_pov.geojson, got {len(feats)}")
    g = feats[0]["geometry"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]

    img = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(img)
    rings = []
    for poly in polys:
        ext = poly[0]
        d.polygon([to_raster(x, y) for x, y in ext], fill=1)
        s = douglas_peucker(np.array(ext), 0.01)
        if len(s) >= 4:  # drop specks that simplify away
            rings.append([round(float(v), 3) for v in s.ravel()])
    mask = np.asarray(img)
    for lon, lat, name in INDIA_MUST_CONTAIN:
        if not raster_lookup(mask, np.array([lon]), np.array([lat]))[0]:
            raise SystemExit(f"India boundary does not contain {name} — wrong dataset?")
    return rings


def state_borders() -> list[list[float]]:
    """Internal Indian state/UT boundaries (post-2019), as flat [lon, lat, ...] polylines.
    Draws only segments shared between two different Indian states/UTs (never outer borders or coastlines)."""
    path = RAW / "india_states.geojson"
    if not path.exists():
        return []
    feats = json.loads(path.read_text())["features"]
    img = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(img)
    for k, f in enumerate(feats, start=1):
        g = f["geometry"]
        for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
            d.polygon([to_raster(x, y) for x, y in poly[0]], fill=k)
            for hole in poly[1:]:
                d.polygon([to_raster(x, y) for x, y in hole], fill=0)
    state_img = np.asarray(img)

    off = 0.035  # degrees to each side of segment midpoint
    lines: list[list[float]] = []
    for k, f in enumerate(feats, start=1):
        g = f["geometry"]
        for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
            ring = np.array(poly[0])
            if len(ring) < 2:
                continue
            a, b = ring[:-1], ring[1:]
            mid = (a + b) / 2
            dv = b - a
            n = np.hypot(dv[:, 0], dv[:, 1])
            n[n == 0] = 1
            nx, ny = -dv[:, 1] / n * off, dv[:, 0] / n * off
            left = raster_lookup(state_img, mid[:, 0] + nx, mid[:, 1] + ny)
            right = raster_lookup(state_img, mid[:, 0] - nx, mid[:, 1] - ny)
            # Keep only shared internal borders between state k and a higher-ID state (deduplicated).
            keep = ((left == k) & (right > k)) | ((right == k) & (left > k))
            run: list = []
            for i, flag in enumerate(keep):
                if flag:
                    if not run:
                        run.append(a[i])
                    run.append(b[i])
                elif run:
                    lines.append(run); run = []
            if run:
                lines.append(run)
    out = []
    for line in lines:
        s = douglas_peucker(np.array(line), 0.02)
        length = float(np.hypot(*np.diff(s, axis=0).T).sum()) if len(s) >= 2 else 0.0
        if length >= 0.12:
            out.append([round(float(v), 3) for v in s.ravel()])
    return out


# ---------- elevation ----------
def load_elevation():
    data = np.loadtxt(RAW / "etopo.csv", delimiter=",", dtype=np.float32)
    lats, lons = np.unique(data[:, 0]), np.unique(data[:, 1])
    grid = data[:, 2].reshape(len(lats), len(lons))  # lat ascending, lon fastest
    step = float(lats[1] - lats[0])

    def lookup(lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
        i = np.clip(np.rint((lat - lats[0]) / step).astype(int), 0, len(lats) - 1)
        j = np.clip(np.rint((lon - lons[0]) / step).astype(int), 0, len(lons) - 1)
        return grid[i, j]

    return lookup


def box_mean(v: np.ndarray, r: int) -> np.ndarray:
    """Mean over a (2r+1)^2 window on the offset grid (close enough to a hex disc for a baseline)."""
    g = np.pad(v.reshape(ROWS, COLS), r, mode="edge")
    acc = np.zeros((ROWS, COLS))
    for dy in range(2 * r + 1):
        for dx in range(2 * r + 1):
            acc += g[dy:dy + ROWS, dx:dx + COLS]
    return (acc / (2 * r + 1) ** 2).ravel()


def despeckle(t: np.ndarray, is_land: np.ndarray) -> np.ndarray:
    """Replace land hexes that share their type with no neighbour by the dominant neighbour type."""
    out = t.copy()
    for idx in np.flatnonzero(is_land):
        col, row = idx % COLS, idx // COLS
        nb = [t[r * COLS + c] for c, r in neighbors(col, row) if is_land[r * COLS + c]]
        if not nb or t[idx] in nb:
            continue
        vals, counts = np.unique(nb, return_counts=True)
        if counts.max() >= 4:
            out[idx] = vals[counts.argmax()]
    return out


# ---------- classify ----------
def main() -> None:
    print(f"grid {COLS}x{ROWS}")
    cx, cy = hex_centers()
    offs = sample_offsets(3)  # 37 points per hex
    sx = (cx[:, None] + offs[None, :, 0])
    sy = (cy[:, None] + offs[None, :, 1])
    slon, slat = px_to_lonlat(sx, sy)
    clon, clat = px_to_lonlat(cx, cy)

    print("land mask…")
    land_img = land_mask()
    land = raster_lookup(land_img, slon, slat).mean(axis=1)
    print("elevation…")
    elev_at = load_elevation()
    e = elev_at(slon, slat)
    emean, estd, emax = e.mean(axis=1), e.std(axis=1), e.max(axis=1)
    print("rivers…")
    rivers = load_rivers()
    # Warp the lookup with smooth noise (±~0.4°) so hand-drawn biome edges look organic, not boxy.
    wx = 0.25 * np.sin(clat * 2.9 + clon * 1.3) + 0.15 * np.sin(clon * 5.1 - clat * 3.7)
    wy = 0.25 * np.sin(clon * 2.3 - clat * 1.1) + 0.15 * np.sin(clat * 4.7 + clon * 3.3)
    biome = raster_lookup(biome_mask(), clon + wx, clat + wy)

    is_land = land >= 0.4
    for lon, lat, _note in FORCE_LAND:
        is_land[int(np.argmin((clon - lon) ** 2 + (clat - lat) ** 2))] = True
    t = np.full(COLS * ROWS, OCEAN, dtype=np.uint8)
    lm = is_land
    t[lm] = PLAINS
    b = (biome != 255) & lm
    t[b] = biome[b]
    # Hills by local prominence, so old low ranges (Aravalli, Vindhya, Satpura, Eastern Ghats) show up,
    # not just high ground. prominence = hex mean elevation minus the mean of its ~3-hex neighbourhood.
    prom = emean - box_mean(np.maximum(emean, 0), 3)
    t[lm & (((prom > 80) & (emean > 200)) | ((estd > 90) & (emean > 300)) | (emean > 900))] = HILLS
    t[lm & ((emean > 2200) | ((emean > 1300) & (estd > 450)))] = MOUNTAINS
    t[lm & ((emean > 5300) | (emax > 6800))] = SNOW
    t = despeckle(t, is_land)

    # Shallow water / water touching land becomes coast.
    t2 = t.copy()
    for idx in np.flatnonzero(~is_land):
        col, row = idx % COLS, idx // COLS
        shallow = emean[idx] > -60
        near_land = any(is_land[r * COLS + c] for c, r in neighbors(col, row))
        if shallow or near_land:
            t2[idx] = COAST
    t = t2

    elev_q = np.clip(np.where(is_land, emean, 0) / 25, 0, 255).astype(np.uint8)  # 25 m steps
    depth_q = np.clip(np.where(is_land, 0, -emean) / 25, 0, 255).astype(np.uint8)  # 25 m steps, caps at ~6 km

    doc = {
        "version": 5,
        "cols": COLS, "rows": ROWS, "hexSize": HEX_SIZE,
        "bbox": [LON0, LAT0, LON1, LAT1],
        "terrain": base64.b64encode(t.tobytes()).decode(),
        "elev25m": base64.b64encode(elev_q.tobytes()).decode(),
        "depth25m": base64.b64encode(depth_q.tobytes()).decode(),
        "muted": base64.b64encode(muted_mask(clon, clat).tobytes()).decode(),  # 1 = greyed-out region
        "rivers": rivers,
        "india": india_boundary(),  # outer rings, flat [lon, lat, ...]
        "borders": country_borders(land_img),  # other countries' land borders, flat polylines
        "states": state_borders(),  # internal Indian state/UT boundaries, flat polylines
        "sources": ["Natural Earth 10m (public domain)", "Natural Earth 10m admin-0, India point of view",
                    "India state boundaries (DataMeet / Census 2011 lineage)", "NOAA ETOPO1 (public domain)"],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(doc, separators=(",", ":")))
    counts = {n: int((t == i).sum()) for i, n in enumerate(
        ["ocean", "coast", "plains", "grassland", "forest", "hills", "mountains", "snow", "desert"])}
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1024:.0f} KB), {len(rivers)} rivers")
    print(counts)


if __name__ == "__main__":
    main()
