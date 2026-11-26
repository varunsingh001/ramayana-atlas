import { COLS, ROWS } from '../hex.ts';

export interface RiverData {
  name: string;
  rank: number;       // Natural Earth scalerank: lower = bigger river
  lines: number[][];  // each line is flat [lon, lat, lon, lat, ...]
}

export interface MapData {
  terrain: Uint8Array; // Terrain id per tile, row-major offset coords
  elev: Uint8Array;    // mean land elevation per tile, 25 m steps (0 for water)
  rivers: RiverData[];
}

/** Loads the map baked by tools/build_map.py. */
export async function loadMap(): Promise<MapData> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/map.json`);
  if (!res.ok) throw new Error(`map.json: HTTP ${res.status}`);
  const raw = await res.json();
  if (raw.version !== 1 || raw.cols !== COLS || raw.rows !== ROWS) {
    throw new Error('map.json does not match the hex grid in src/hex.ts — rerun tools/build_map.py');
  }
  return { terrain: decode(raw.terrain), elev: decode(raw.elev25m), rivers: raw.rivers };
}

function decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  if (out.length !== COLS * ROWS) throw new Error('map.json tile array has wrong length');
  return out;
}
