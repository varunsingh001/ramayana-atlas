// Coarse hand-drawn land mask so Session 1 has something to render.
// lean-ctx: placeholder geography, replaced by tools/build_map.py output (map.json) in Session 2.

import { COLS, ROWS, axialToPixel, offsetToAxial, pixelToLonLat, neighbors, axialToOffset, inBounds, tileIndex } from '../hex.ts';
import { Terrain } from './terrain.ts';

type Ring = [number, number][]; // [lon, lat]

// Subcontinent mainland (incl. Pakistan, Bangladesh, Myanmar coast); box edges close it to the north/east/west.
const MAINLAND: Ring = [
  [66, 25.4], [67.0, 24.8], [68.2, 23.7], [69.0, 22.4], [70.5, 20.8], [72.6, 21.2],
  [72.8, 19.0], [73.3, 16.9], [74.0, 15.4], [74.8, 12.9], [75.8, 11.2], [76.3, 9.5],
  [77.5, 8.1], [78.2, 8.9], [79.3, 10.3], [79.85, 10.3], [79.8, 11.9], [80.3, 13.1],
  [80.2, 15.5], [81.3, 16.3], [82.3, 16.6], [83.3, 17.7], [85.1, 19.5], [86.8, 20.5],
  [87.5, 21.6], [88.6, 21.6], [89.8, 22.0], [91.5, 22.5], [92.3, 20.8], [94.3, 18.5],
  [94.5, 16.0], [95.5, 15.8], [97.6, 16.5], [98, 16], [98, 37], [66, 37],
];

const SRI_LANKA: Ring = [
  [79.9, 9.8], [80.3, 9.8], [81.0, 8.5], [81.9, 7.3], [81.8, 6.5],
  [80.6, 5.95], [80.0, 6.4], [79.85, 7.5], [79.8, 8.5],
];

function inRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function landTerrain(lon: number, lat: number): Terrain {
  if (lat > 31 || (lat > 28.5 && lon > 76)) return lat > 32 ? Terrain.Snow : Terrain.Mountains; // Himalaya band
  if (lat > 24 && lat < 29 && lon > 69 && lon < 73.5) return Terrain.Desert;                      // Thar
  if (lat > 21.5 && lat < 24 && lon > 74 && lon < 82) return Terrain.Hills;                       // Vindhya–Satpura
  if (lat > 17 && lat < 22 && lon > 79 && lon < 84) return Terrain.Forest;                        // Dandakaranya
  if (lat > 24 && lon > 77 && lon < 88) return Terrain.Grassland;                                 // Gangetic plain
  return Terrain.Plains;
}

export function buildPlaceholderTerrain(): Uint8Array {
  const tiles = new Uint8Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const p = axialToPixel(offsetToAxial({ col, row }));
      const ll = pixelToLonLat(p.x, p.y);
      // clamp just inside the box so edge hexes don't read as ocean
      const lon = Math.min(Math.max(ll.lon, 66.01), 97.99), lat = Math.min(ll.lat, 36.99);
      const land = inRing(lon, lat, MAINLAND) || inRing(lon, lat, SRI_LANKA);
      tiles[row * COLS + col] = land ? landTerrain(lon, lat) : Terrain.Ocean;
    }
  }
  // Ocean hexes touching land become shallow coast.
  const out = tiles.slice();
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (tiles[row * COLS + col] !== Terrain.Ocean) continue;
      const touchesLand = neighbors(offsetToAxial({ col, row })).some(n => {
        const o = axialToOffset(n);
        const t = inBounds(o) ? tiles[tileIndex(o)] : Terrain.Ocean;
        return t !== Terrain.Ocean && t !== Terrain.Coast;
      });
      if (touchesLand) out[row * COLS + col] = Terrain.Coast;
    }
  }
  return out;
}
