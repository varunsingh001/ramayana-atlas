// Human-readable description of any map tile, for the click-anywhere terrain popup.

import { COLS, axialToPixel, offsetToAxial, pixelToLonLat, type Offset } from '../hex.ts';
import { haversineKm, formatKm } from '../geo.ts';
import { Terrain, TERRAIN_NAME } from './terrain.ts';
import type { GeoLabel, MapData } from './mapData.ts';
import type { Location } from '../story/content.ts';

const ABOUT: Record<Terrain, string> = {
  [Terrain.Ocean]: 'Open ocean — the Sagara of the epic, which Hanuman leapt and the Setu crossed.',
  [Terrain.Coast]: 'Shallow coastal waters and shoals.',
  [Terrain.Plains]: 'Open plains and plateau land, dry for much of the year.',
  [Terrain.Grassland]: 'Fertile river plains, the heartland of ancient kingdoms such as Kosala and Videha.',
  [Terrain.Forest]: 'Dense forest. Sages built their hermitages in forests like these, and the exile was spent in them.',
  [Terrain.Hills]: 'Hill country: old, worn ranges such as the Aravalli, Vindhya, Satpura and the Ghats.',
  [Terrain.Mountains]: 'High mountains. The Himalaya (Himavat) is the abode of sages and gods in the epic.',
  [Terrain.Snow]: 'Snow-capped peaks of the high Himalaya.',
  [Terrain.Desert]: 'Arid desert: the Thar, called Maru in Sanskrit.',
};

export interface TerrainInfo {
  title: string;
  about: string;
  facts: string[];
}

export function describeTile(o: Offset, map: MapData, labels: GeoLabel[], locations: Iterable<Location>): TerrainInfo {
  const i = o.row * COLS + o.col;
  const t = map.terrain[i] as Terrain;
  const c = axialToPixel(offsetToAxial(o));
  const { lon, lat } = pixelToLonLat(c.x, c.y);
  const facts: string[] = [];

  if (t === Terrain.Ocean || t === Terrain.Coast) {
    if (map.depth[i]) facts.push(`Depth ≈ ${(map.depth[i] * 25).toLocaleString('en-IN')} m`);
  } else {
    facts.push(`Elevation ≈ ${(map.elev[i] * 25).toLocaleString('en-IN')} m above sea level`);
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
    const name = best.epic && best.epic !== best.text ? `${best.text} (${best.epic})` : best.text;
    facts.push(best.kind === 'range' ? `Near the ${name} range` : `In or near ${name}`);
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
  if (riverD < 0.15) facts.push(`On the ${river}`);
  else if (riverD < 0.4) facts.push(`Near the ${river}`);

  // nearest story place
  let place: Location | null = null, placeKm = Infinity;
  for (const l of locations) {
    const km = haversineKm(lon, lat, l.lon, l.lat);
    if (km < placeKm) { placeKm = km; place = l; }
  }
  if (place && placeKm < 200) facts.push(`Nearest story place: ${place.name} (${formatKm(placeKm)})`);

  if (map.muted[i]) facts.push('Beyond the lands of the story (shown greyed out)');
  facts.push(`${lat.toFixed(2)}° N, ${lon.toFixed(2)}° E`);

  return { title: TERRAIN_NAME[t], about: ABOUT[t], facts };
}
