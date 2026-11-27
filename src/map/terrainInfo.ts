// Human-readable description of any map tile, for the click-anywhere terrain popup.

import { COLS, axialToPixel, offsetToAxial, pixelToLonLat, type Offset } from '../hex.ts';
import { haversineKm, formatKm } from '../geo.ts';
import { Terrain } from './terrain.ts';
import type { GeoLabel, MapData } from './mapData.ts';
import type { Location } from '../story/content.ts';
import { fmt, txGeoLabel, txLoc, txRiver, txTerrain, ui } from '../i18n/i18n.ts';

export interface TerrainInfo {
  title: string;
  about: string;
  facts: string[];
}

export function describeTile(o: Offset, map: MapData, labels: GeoLabel[], locations: Iterable<Location>): TerrainInfo {
  const u = ui();
  const i = o.row * COLS + o.col;
  const t = map.terrain[i] as Terrain;
  const c = axialToPixel(offsetToAxial(o));
  const { lon, lat } = pixelToLonLat(c.x, c.y);
  const facts: string[] = [];

  if (t === Terrain.Ocean || t === Terrain.Coast) {
    if (map.depth[i]) facts.push(fmt(u.depth, { m: (map.depth[i] * 25).toLocaleString('en-IN') }));
  } else {
    facts.push(fmt(u.elevation, { m: (map.elev[i] * 25).toLocaleString('en-IN') }));
  }

  // named region / range nearby
  const cos = Math.cos((lat * Math.PI) / 180);
  let best: GeoLabel | null = null, bestD = Infinity;
  for (const l of labels) {
    if (l.kind !== 'range' && l.kind !== 'region') continue;
    const d = Math.hypot((l.lon - lon) * cos, l.lat - lat);
    if (d < bestD) { bestD = d; best = l; }
  }
  if (best && bestD < 2.2) {
    const tr = txGeoLabel(best);
    const name = tr.epic && tr.epic !== tr.text ? `${tr.text} (${tr.epic})` : tr.text;
    facts.push(fmt(best.kind === 'range' ? u.nearRange : u.nearRegion, { name }));
  }

  // nearest river
  let river = '', riverD = Infinity;
  for (const r of map.rivers) {
    for (const line of r.lines) {
      for (let k = 0; k < line.length; k += 2) {
        const d = Math.hypot((line[k] - lon) * cos, line[k + 1] - lat);
        if (d < riverD) { riverD = d; river = r.name; }
      }
    }
  }
  if (riverD < 0.15) facts.push(fmt(u.onRiver, { name: txRiver(river) }));
  else if (riverD < 0.4) facts.push(fmt(u.nearRiver, { name: txRiver(river) }));

  // nearest story place
  let place: Location | null = null, placeKm = Infinity;
  for (const l of locations) {
    const km = haversineKm(lon, lat, l.lon, l.lat);
    if (km < placeKm) { placeKm = km; place = l; }
  }
  if (place && placeKm < 200) facts.push(fmt(u.nearestPlace, { name: txLoc(place).name, km: formatKm(placeKm) }));

  if (map.muted[i]) facts.push(u.outsideStoryLands);
  facts.push(`${lat.toFixed(2)}° N, ${lon.toFixed(2)}° E`);

  const tr = txTerrain(t);
  return { title: tr.name, about: tr.about, facts };
}
