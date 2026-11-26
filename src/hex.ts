// Hex grid math: pointy-top axial coordinates, odd-r offset storage.
// Reference: https://www.redblobgames.com/grids/hexagons/

export const SQRT3 = Math.sqrt(3);

export interface Axial { q: number; r: number }
export interface Offset { col: number; row: number }
export interface Point { x: number; y: number }

/** Geographic window and scale of the world map. */
export const MAP = {
  lon0: 66, lon1: 98, // west → east
  lat0: 5, lat1: 38,  // south → north (38 leaves margin above India's northern tip, ~37.1°N)
  pxPerDeg: 100,      // world pixels per degree of latitude
  hexSize: 18,        // hex corner radius in world pixels (~0.33° ≈ 35 km wide)
} as const;

// Equirectangular projection, longitude squashed by cos(mid-latitude) so shapes look right.
const LON_SCALE = MAP.pxPerDeg * Math.cos(((MAP.lat0 + MAP.lat1) / 2) * Math.PI / 180);

export const WORLD_W = (MAP.lon1 - MAP.lon0) * LON_SCALE;
export const WORLD_H = (MAP.lat1 - MAP.lat0) * MAP.pxPerDeg;

export const HEX_W = SQRT3 * MAP.hexSize;   // horizontal spacing
export const HEX_ROW_H = 1.5 * MAP.hexSize; // vertical spacing

export const COLS = Math.ceil(WORLD_W / HEX_W) + 1;
export const ROWS = Math.ceil(WORLD_H / HEX_ROW_H) + 1;

export function lonLatToPixel(lon: number, lat: number): Point {
  return { x: (lon - MAP.lon0) * LON_SCALE, y: (MAP.lat1 - lat) * MAP.pxPerDeg };
}

export function pixelToLonLat(x: number, y: number): { lon: number; lat: number } {
  return { lon: MAP.lon0 + x / LON_SCALE, lat: MAP.lat1 - y / MAP.pxPerDeg };
}

export function axialToPixel({ q, r }: Axial): Point {
  const s = MAP.hexSize;
  return { x: s * SQRT3 * (q + r / 2), y: s * 1.5 * r };
}

export function axialRound(fq: number, fr: number): Axial {
  const fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q || 0, r: r || 0 }; // normalise -0 from Math.round

}

export function pixelToAxial(x: number, y: number): Axial {
  const s = MAP.hexSize;
  return axialRound((SQRT3 / 3 * x - y / 3) / s, (2 / 3 * y) / s);
}

export function offsetToAxial({ col, row }: Offset): Axial {
  return { q: col - (row - (row & 1)) / 2, r: row };
}

export function axialToOffset({ q, r }: Axial): Offset {
  return { col: q + (r - (r & 1)) / 2, row: r };
}

export function inBounds({ col, row }: Offset): boolean {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

/** Flat index into per-tile arrays (row-major over offset coords). */
export function tileIndex({ col, row }: Offset): number {
  return row * COLS + col;
}

export function lonLatToOffset(lon: number, lat: number): Offset {
  const p = lonLatToPixel(lon, lat);
  return axialToOffset(pixelToAxial(p.x, p.y));
}

// Neighbor order matches edge order of hexCorners(): edge i joins corner i and i+1.
// Directions: E, SE, SW, W, NW, NE (y grows downward).
export const AXIAL_DIRS: readonly Axial[] = [
  { q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 },
  { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 },
];

export function neighbors(a: Axial): Axial[] {
  return AXIAL_DIRS.map(d => ({ q: a.q + d.q, r: a.r + d.r }));
}

export function hexDistance(a: Axial, b: Axial): number {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Flat [x0,y0,x1,y1,...] corners of a pointy-top hex centred at (x,y). */
export function hexCorners(x: number, y: number, size: number = MAP.hexSize): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push(x + size * Math.cos(a), y + size * Math.sin(a));
  }
  return pts;
}
