// Validates public/data/{locations,characters,events}.json. Run: npm run check:content
// Exits non-zero on any error. Replays token ops (place → moves → exit) to check every move starts
// where the character actually is.
import { existsSync, readFileSync } from 'node:fs';
import { COLS, MAP, ROWS, lonLatToOffset, inBounds, tileIndex } from '../src/hex.ts';
import { Terrain } from '../src/map/terrain.ts';

const DATA = new URL('../public/data/', import.meta.url);
const load = (f: string) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8'));

const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);

const { locations } = load('locations.json');
const { characters } = load('characters.json');
const { kandas, events } = load('events.json');
const map = load('map.json');
const terrain = Buffer.from(map.terrain, 'base64');
if (terrain.length !== COLS * ROWS) err('map.json does not match the hex grid');

/** Photos must be openly licensed and fully attributed, and the file must exist. */
function checkImage(where: string, im: any): void {
  for (const f of ['src', 'alt', 'caption', 'credit', 'license', 'licenseUrl', 'sourceUrl']) if (!im[f]) err(`${where}: image.${f} is required (attribution)`);
  for (const f of ['licenseUrl', 'sourceUrl']) if (im[f] && !/^https:\/\//.test(im[f])) err(`${where}: image.${f} must be https`);
  if (!(im.width > 0 && im.height > 0)) err(`${where}: image width/height required (prevents layout shift)`);
  if (im.src && !existsSync(new URL(`../public/${im.src}`, import.meta.url))) err(`${where}: image file public/${im.src} not found`);
}

function uniqueIds(kind: string, items: { id: string }[]): Map<string, any> {
  const m = new Map<string, any>();
  for (const it of items) {
    if (!/^[a-z0-9_-]+$/.test(it.id ?? '')) err(`${kind}: bad id ${JSON.stringify(it.id)}`);
    if (m.has(it.id)) err(`${kind}: duplicate id ${it.id}`);
    m.set(it.id, it);
  }
  return m;
}

// ---- locations ----
const locs = uniqueIds('location', locations);
for (const l of locations) {
  const where = `location ${l.id}`;
  if (!l.name || !l.modern || !l.note) err(`${where}: name, modern and note are required`);
  if (!['widely-accepted', 'traditional', 'speculative'].includes(l.confidence)) err(`${where}: bad confidence ${l.confidence}`);
  if (![1, 2, 3].includes(l.tier)) err(`${where}: tier must be 1, 2 or 3`);
  if (l.labelSide !== undefined && !['right', 'left', 'below'].includes(l.labelSide)) err(`${where}: bad labelSide ${l.labelSide}`);
  if (l.image) checkImage(where, l.image);
  if (!(l.lon >= MAP.lon0 && l.lon <= MAP.lon1 && l.lat >= MAP.lat0 && l.lat <= MAP.lat1)) {
    err(`${where}: ${l.lat},${l.lon} is outside the map`);
    continue;
  }
  const o = lonLatToOffset(l.lon, l.lat);
  const t = inBounds(o) ? terrain[tileIndex(o)] : Terrain.Ocean;
  const water = t === Terrain.Ocean || t === Terrain.Coast;
  if (water && !l.onWater) err(`${where}: falls on a water hex (set onWater: true if intended)`);
}

// ---- characters ----
const chars = uniqueIds('character', characters);
for (const c of characters) {
  if (!c.name || !c.role) err(`character ${c.id}: name and role are required`);
  if (c.token && (!/^#[0-9a-f]{6}$/i.test(c.color ?? '') || !c.initial)) err(`character ${c.id}: tokens need color (#rrggbb) and initial`);
}

// ---- events ----
const kandaOrder = new Map<string, number>(kandas.map((k: { id: string }, i: number) => [k.id, i]));
uniqueIds('event', events);
const pos = new Map<string, string>(); // token id -> location id
const usedLocs = new Set<string>();
let lastKanda = -1;
const MODES = ['walk', 'chariot', 'boat', 'flight', 'leap', 'bridge'];

events.forEach((e: any, i: number) => {
  const where = `event ${e.id}`;
  if (e.order !== i + 1) err(`${where}: order is ${e.order}, expected ${i + 1} (events must be listed in order, no gaps)`);
  const k = kandaOrder.get(e.kanda);
  if (k === undefined) err(`${where}: unknown kanda ${e.kanda}`);
  else if (k < lastKanda) err(`${where}: kanda ${e.kanda} goes backwards`);
  else lastKanda = k;
  if (!locs.has(e.location)) err(`${where}: unknown location ${e.location}`);
  usedLocs.add(e.location);
  for (const f of ['title', 'text', 'significance', 'source']) if (!e[f]) err(`${where}: ${f} is required`);
  for (const c of e.present ?? []) if (!chars.has(c)) err(`${where}: unknown character in present: ${c}`);

  const isToken = (c: string, op: string) => {
    if (!chars.has(c)) { err(`${where}: ${op} unknown character ${c}`); return false; }
    if (!chars.get(c).token) { err(`${where}: ${op} ${c} is not a token`); return false; }
    return true;
  };
  for (const p of e.place ?? []) {
    if (!isToken(p.char, 'place')) continue;
    if (!locs.has(p.at)) err(`${where}: place at unknown location ${p.at}`);
    if (pos.has(p.char)) err(`${where}: ${p.char} placed but already on the map at ${pos.get(p.char)}`);
    pos.set(p.char, p.at);
    usedLocs.add(p.at);
  }
  for (const m of e.moves ?? []) {
    if (!isToken(m.char, 'move')) continue;
    if (!locs.has(m.from) || !locs.has(m.to)) err(`${where}: move ${m.char} has unknown location ${m.from} → ${m.to}`);
    if (!MODES.includes(m.mode)) err(`${where}: move ${m.char} has bad mode ${m.mode}`);
    if (pos.get(m.char) !== m.from) err(`${where}: ${m.char} moves from ${m.from} but is at ${pos.get(m.char) ?? '(not on map)'}`);
    if (m.from === m.to) err(`${where}: ${m.char} moves to where it already is`);
    pos.set(m.char, m.to);
    usedLocs.add(m.to);
  }
  for (const c of e.exit ?? []) {
    if (!isToken(c, 'exit')) continue;
    if (!pos.has(c)) err(`${where}: ${c} exits but is not on the map`);
    pos.delete(c);
  }
  if (e.build) {
    if (!locs.has(e.build.from) || !locs.has(e.build.to)) err(`${where}: build has unknown location ${e.build.from} → ${e.build.to}`);
    usedLocs.add(e.build.from); usedLocs.add(e.build.to);
  }
  if (e.magic !== undefined && typeof e.magic !== 'boolean') err(`${where}: magic must be true/false`);
  if (e.celebrate !== undefined && typeof e.celebrate !== 'boolean') err(`${where}: celebrate must be true/false`);
  if (e.image) checkImage(where, e.image);
  if (e.carry) {
    if (!isToken(e.carry.char, 'carry')) { /* reported */ }
    else if (!pos.has(e.carry.char)) err(`${where}: ${e.carry.char} carries an item but is not on the map`);
    if (e.carry.item !== 'mountain') err(`${where}: unknown carry item ${e.carry.item}`);
  }
});

const unused = locations.filter((l: any) => !usedLocs.has(l.id)).map((l: any) => l.id);
if (unused.length) warnings.push(`${unused.length} locations not yet used by any event: ${unused.join(', ')}`);

for (const w of warnings) console.warn('warn:', w);
if (errors.length) {
  for (const e of errors) console.error('error:', e);
  console.error(`\n${errors.length} error(s)`);
  process.exit(1);
}
console.log(`content OK — ${locations.length} locations, ${characters.length} characters, ${events.length} events`);
console.log('final token positions:', Object.fromEntries(pos));
