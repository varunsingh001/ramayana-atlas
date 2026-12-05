import { COLS, ROWS } from '../hex.ts';

export interface RiverData {
  name: string;
  rank: number;       // Natural Earth scalerank: lower = bigger river
  lines: number[][];  // each line is flat [lon, lat, lon, lat, ...]
}

export interface MapData {
  terrain: Uint8Array; // Terrain id per tile, row-major offset coords
  elev: Uint8Array;    // mean land elevation per tile, 25 m steps (0 for water)
  depth: Uint8Array;   // mean water depth per tile, 25 m steps (0 for land)
  muted: Uint8Array;   // 1 = greyed-out region (countries north of India)
  rivers: RiverData[];
  india: number[][];   // official boundary (GoI point of view), outer rings as flat [lon, lat, ...]
  borders: number[][]; // other countries' land borders (same point of view), flat polylines
  states: number[][];  // internal Indian state/UT boundaries, flat polylines
}

export interface GeoLabel {
  text: string;
  epic?: string;
  kind: 'range' | 'region' | 'sea' | 'strait' | 'state';
  lon: number;
  lat: number;
  angle: number;           // degrees, screen space, clockwise
  zoom: [number, number];  // visible between these camera zooms
}

const base = import.meta.env.BASE_URL;
const DATA_VER = 5;

async function getJson(path: string, reload = false): Promise<any> {
  const res = await fetch(`${base}data/${path}?v=${DATA_VER}`, reload ? { cache: 'reload' } : undefined);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

/** Loads the map baked by tools/build_map.py. */
export async function loadMap(): Promise<MapData> {
  let raw = await getJson('map.json');
  if (raw.version !== DATA_VER) raw = await getJson('map.json', true);
  if ((raw.version !== 4 && raw.version !== DATA_VER) || raw.cols !== COLS || raw.rows !== ROWS) {
    throw new Error('map.json does not match the hex grid in src/hex.ts — rerun tools/build_map.py');
  }
  return { terrain: decode(raw.terrain), elev: decode(raw.elev25m), depth: decode(raw.depth25m), muted: decode(raw.muted), rivers: raw.rivers, india: raw.india, borders: raw.borders, states: raw.states ?? [] };
}

export async function loadGeoLabels(): Promise<GeoLabel[]> {
  return (await getJson('labels.json')).labels;
}

function decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  if (out.length !== COLS * ROWS) throw new Error('map.json tile array has wrong length');
  return out;
}
