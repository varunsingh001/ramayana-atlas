// Routes between world points: A* over hex tiles for ground/boat travel, arcs for flight/leaps.

import { AXIAL_DIRS, COLS, ROWS, axialToOffset, axialToPixel, hexDistance, inBounds, offsetToAxial, pixelToAxial, tileIndex, type Point } from './hex.ts';
import { Terrain } from './map/terrain.ts';
import type { MoveMode } from './story/content.ts';

const LAND_COST: Record<number, number> = {
  [Terrain.Plains]: 1, [Terrain.Grassland]: 1, [Terrain.Desert]: 1.6, [Terrain.Forest]: 1.8,
  [Terrain.Hills]: 2.4, [Terrain.Mountains]: 6, [Terrain.Snow]: 14,
};
const BOAT_WATER_COST: Record<number, number> = { [Terrain.Coast]: 0.8, [Terrain.Ocean]: 1.5 };

function isWaterTile(t: number): boolean {
  return t === Terrain.Ocean || t === Terrain.Coast;
}

/** A polyline with cumulative lengths, for sampling by fraction of distance. */
export class Route {
  readonly cum: number[];
  readonly length: number;
  readonly pts: Point[];
  /** True when no ground route existed and a straight line was used instead. */
  readonly fallback: boolean;

  constructor(pts: Point[], fallback = false) {
    this.pts = pts;
    this.fallback = fallback;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    this.length = this.cum[this.cum.length - 1];
  }

  /** Point at fraction t (0..1) of the length. */
  at(t: number): Point {
    if (this.pts.length === 1 || this.length === 0) return this.pts[0];
    const d = Math.max(0, Math.min(1, t)) * this.length;
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < d) i++;
    const seg = this.cum[i] - this.cum[i - 1];
    const u = seg > 0 ? (d - this.cum[i - 1]) / seg : 0;
    const a = this.pts[i - 1], b = this.pts[i];
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }

  /** The polyline from the start up to fraction t. */
  upTo(t: number): Point[] {
    if (t >= 1) return this.pts;
    const d = Math.max(0, t) * this.length;
    const out: Point[] = [this.pts[0]];
    for (let i = 1; i < this.pts.length && this.cum[i] < d; i++) out.push(this.pts[i]);
    out.push(this.at(t));
    return out;
  }
}

export class PathFinder {
  private cache = new Map<string, Route>();
  private terrain: Uint8Array;

  constructor(terrain: Uint8Array) {
    this.terrain = terrain;
  }

  route(key: string, a: Point, b: Point, mode: MoveMode): Route {
    const hit = this.cache.get(key);
    if (hit) return hit;
    let pts: Point[];
    let fallback = false;
    if (mode === 'flight' || mode === 'leap') {
      pts = arc(a, b, mode === 'leap' ? 0.32 : 0.2);
    } else {
      const hexes = this.astar(a, b, mode);
      fallback = hexes === null;
      // replace first/last hex centres with the exact endpoints, then smooth the zig-zag
      pts = hexes && hexes.length > 2 ? chaikin([a, ...hexes.slice(1, -1), b], 2) : [a, b];
    }
    const r = new Route(pts, fallback);
    this.cache.set(key, r);
    return r;
  }

  private cost(t: number, mode: MoveMode): number {
    if (isWaterTile(t)) {
      if (mode === 'boat') return BOAT_WATER_COST[t];
      if (mode === 'bridge') return t === Terrain.Coast ? 1 : Infinity; // a causeway can only be built over shallows
      return Infinity;
    }
    return LAND_COST[t] ?? 1;
  }

  /** Hex-centre path from a to b, or null if unreachable. Endpoints are always passable. */
  private astar(a: Point, b: Point, mode: MoveMode): Point[] | null {
    const sAx = pixelToAxial(a.x, a.y), gAx = pixelToAxial(b.x, b.y);
    const sOff = axialToOffset(sAx), gOff = axialToOffset(gAx);
    if (!inBounds(sOff) || !inBounds(gOff)) return null;
    const start = tileIndex(sOff), goal = tileIndex(gOff);
    if (start === goal) return [axialToPixel(sAx)];

    // Shallow tiles touching the start or goal can be waded, so island landings (Rameswaram) stay reachable
    // without letting ground routes cut across bays elsewhere.
    const wadeable = new Set<number>();
    for (const c of [sAx, gAx]) {
      for (const d of AXIAL_DIRS) {
        const o = axialToOffset({ q: c.q + d.q, r: c.r + d.r });
        if (inBounds(o) && this.terrain[tileIndex(o)] === Terrain.Coast) wadeable.add(tileIndex(o));
      }
    }

    const N = COLS * ROWS;
    const g = new Float64Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = new MinHeap();
    g[start] = 0;
    heap.push(start, hexDistance(sAx, gAx));

    while (heap.size) {
      const cur = heap.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const ax = offsetToAxial({ col: cur % COLS, row: Math.floor(cur / COLS) });
      for (const d of AXIAL_DIRS) {
        const nAx = { q: ax.q + d.q, r: ax.r + d.r };
        const o = axialToOffset(nAx);
        if (!inBounds(o)) continue;
        const n = tileIndex(o);
        if (closed[n]) continue;
        const step = n === goal ? 1 : wadeable.has(n) ? Math.min(3, this.cost(this.terrain[n], mode)) : this.cost(this.terrain[n], mode);
        if (step === Infinity) continue;
        const ng = g[cur] + step;
        if (ng < g[n]) {
          g[n] = ng;
          came[n] = cur;
          heap.push(n, ng + hexDistance(nAx, gAx));
        }
      }
    }
    if (came[goal] === -1) return null;
    const path: Point[] = [];
    for (let c = goal; c !== -1; c = came[c]) {
      path.push(axialToPixel(offsetToAxial({ col: c % COLS, row: Math.floor(c / COLS) })));
    }
    return path.reverse();
  }
}

/**
 * Curved arc from a to b as a dense polyline. It bows to the left of the direction of travel, so an
 * eastward leap arcs upward and a round trip (there and back) draws a visible loop instead of overlapping.
 */
function arc(a: Point, b: Point, height: number): Point[] {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const px = dy / len, py = -dx / len; // left-hand normal in screen space (y down)
  const c = { x: mx + px * len * height, y: my + py * len * height };
  const pts: Point[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48, u = 1 - t;
    pts.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y });
  }
  return pts;
}

function chaikin(pts: Point[], iterations: number): Point[] {
  for (let k = 0; k < iterations; k++) {
    const out: Point[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      out.push({ x: p.x * 0.75 + q.x * 0.25, y: p.y * 0.75 + q.y * 0.25 });
      out.push({ x: p.x * 0.25 + q.x * 0.75, y: p.y * 0.25 + q.y * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number { return this.ids.length; }

  push(id: number, key: number): void {
    const ids = this.ids, keys = this.keys;
    let i = ids.length;
    ids.push(id); keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      ids[i] = ids[p]; keys[i] = keys[p];
      i = p;
    }
    ids[i] = id; keys[i] = key;
  }

  pop(): number {
    const ids = this.ids, keys = this.keys;
    const top = ids[0];
    const lastId = ids.pop()!, lastKey = keys.pop()!;
    if (ids.length) {
      let i = 0;
      const n = ids.length;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, mk = lastKey;
        if (l < n && keys[l] < mk) { m = l; mk = keys[l]; }
        if (r < n && keys[r] < mk) { m = r; }
        if (m === i) break;
        ids[i] = ids[m]; keys[i] = keys[m];
        i = m;
      }
      ids[i] = lastId; keys[i] = lastKey;
    }
    return top;
  }
}
