#!/usr/bin/env bash
# Downloads public-domain geodata into tools/raw/ (gitignored). Safe to re-run; skips existing files.
#   Natural Earth 10m (land, rivers)  — https://www.naturalearthdata.com  (public domain)
#   ETOPO1 elevation, 1 arc-min, subset via NOAA ERDDAP                — (public domain)
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p raw
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson

fetch() { # url dest
  if [[ -s "raw/$2" ]]; then echo "have raw/$2"; return; fi
  echo "fetching $2"
  curl -fsSL --retry 3 -o "raw/$2.part" "$1" && mv "raw/$2.part" "raw/$2"
}

fetch "$NE/ne_10m_land.geojson" land.geojson
fetch "$NE/ne_10m_minor_islands.geojson" minor_islands.geojson
fetch "$NE/ne_10m_rivers_lake_centerlines.geojson" rivers.geojson
# Country borders as depicted by the Government of India (Natural Earth "point of view" edition).
fetch "$NE/ne_10m_admin_0_countries_ind.geojson" india_pov.geojson
# India state and UT boundaries (post-2019 Ladakh/J&K, Telangana, Dadra & Daman merger).
if [[ ! -s "raw/india_states.geojson" ]]; then
  echo "fetching india_states.geojson"
  curl -fsSL --retry 3 "https://cdn.jsdelivr.net/gh/udit-001/india-maps-data@main/geojson/india.geojson" -o raw/india_full.geojson.part
  python3 -c 'import json; d=json.load(open("raw/india_full.geojson.part")); b={}; [b.setdefault(f["properties"]["st_nm"],{"type":"Feature","properties":{"st_nm":f["properties"]["st_nm"]},"geometry":f["geometry"]}) for f in d["features"] if not f["properties"].get("district")]; [b.setdefault(f["properties"]["st_nm"],{"type":"Feature","properties":{"st_nm":f["properties"]["st_nm"]},"geometry":f["geometry"]}) for f in d["features"] if f["properties"].get("district")==f["properties"].get("st_nm")]; open("raw/india_states.geojson","w").write(json.dumps({"type":"FeatureCollection","features":[b[k] for k in sorted(b)]}))'
  rm -f raw/india_full.geojson.part
fi
# lat 4..38, lon 65..99, every 2nd sample (~2 arc-min). CSV: lat,lon,altitude
fetch "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.csv0?altitude%5B(4):2:(38)%5D%5B(65):2:(99)%5D" etopo.csv

ls -la raw
