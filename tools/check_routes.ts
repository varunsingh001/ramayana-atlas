// Computes every journey in events.json and flags unreachable routes or big detours. Run: npm run check:routes
import { readFileSync } from 'node:fs';
import { lonLatToPixel } from '../src/hex.ts';
import { PathFinder } from '../src/path.ts';

const DATA = new URL('../public/data/', import.meta.url);
const load = (f: string) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8'));
const map = load('map.json');
const { locations } = load('locations.json');
const { events } = load('events.json');
const loc = new Map(locations.map((l: any) => [l.id, lonLatToPixel(l.lon, l.lat)]));
const paths = new PathFinder(new Uint8Array(Buffer.from(map.terrain, 'base64')));

let problems = 0;
for (const e of events) {
  if (e.build) {
    const a = loc.get(e.build.from) as any, b = loc.get(e.build.to) as any;
    const r = paths.route(`${e.build.from}>${e.build.to}:bridge`, a, b, 'bridge');
    const flag = r.fallback ? 'UNREACHABLE (straight line)' : '';
    if (flag) problems++;
    console.log(`${String(e.order).padStart(2)} BUILD       ${e.build.from} → ${e.build.to}: ${Math.round(r.length)}px, ${r.pts.length} pts ${flag}`);
  }
  for (const m of e.moves ?? []) {
    const a = loc.get(m.from) as any, b = loc.get(m.to) as any;
    const r = paths.route(`${m.from}>${m.to}:${m.mode}`, a, b, m.mode);
    const straight = Math.hypot(b.x - a.x, b.y - a.y);
    const ratio = straight > 0 ? r.length / straight : 1;
    const flag = r.fallback ? 'UNREACHABLE (straight line)' : ratio > 1.8 ? `detour x${ratio.toFixed(1)}` : '';
    if (flag) problems++;
    if (m.char === 'rama' || m.char === 'bharata' || m.char === 'hanuman' || m.char === 'ravana' || flag) {
      console.log(`${String(e.order).padStart(2)} ${m.char.padEnd(11)} ${m.from} → ${m.to} (${m.mode}): ${Math.round(r.length)}px, ${r.pts.length} pts ${flag}`);
    }
  }
}
console.log(problems ? `${problems} route problem(s)` : 'routes OK');
process.exit(problems ? 1 : 0);
