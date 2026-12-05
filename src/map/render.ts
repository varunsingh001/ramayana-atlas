import { Container, Graphics } from 'pixi.js';
import { AXIAL_DIRS, COLS, ROWS, MAP, axialToOffset, axialToPixel, hexCorners, inBounds, lonLatToPixel, offsetToAxial, tileIndex, type Axial } from '../hex.ts';
import { TERRAIN_COLOR, Terrain, isWater } from './terrain.ts';
import type { MapData, RiverData } from './mapData.ts';

const DIR_SE = 1, DIR_NW = 4; // indices into AXIAL_DIRS

type Ink = (c: number) => number;

/** Static terrain layer: shaded hex fills, tile bevels, coastline, faint grid, and terrain glyphs. */
export function renderTerrain(map: MapData): Container {
  const { terrain, elev, depth, muted } = map;
  const layer = new Container();
  const fills = new Graphics();
  const glyphs = new Graphics();
  const grid = new Graphics();
  const coast = new Graphics();
  const bevelLight = new Graphics();
  const bevelDark = new Graphics();
  const s = MAP.hexSize;
  const hx = Array.from({ length: 6 }, (_, i) => s * Math.cos((Math.PI / 180) * (60 * i - 30)));
  const hy = Array.from({ length: 6 }, (_, i) => s * Math.sin((Math.PI / 180) * (60 * i - 30)));

  const at = (a: Axial, dir: number): number => {
    const o = axialToOffset({ q: a.q + AXIAL_DIRS[dir].q, r: a.r + AXIAL_DIRS[dir].r });
    return inBounds(o) ? tileIndex(o) : -1;
  };

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const i = row * COLS + col;
      const t = terrain[i] as Terrain;
      const ax = offsetToAxial({ col, row });
      const { x, y } = axialToPixel(ax);
      const corners = [
        x + hx[0], y + hy[0], x + hx[1], y + hy[1], x + hx[2], y + hy[2],
        x + hx[3], y + hy[3], x + hx[4], y + hy[4], x + hx[5], y + hy[5],
      ];
      const rnd = hash(col, row);
      const jitter = (rnd - 0.5) * 0.08;
      const ink: Ink = muted[i] ? grey : (c: number) => c;

      let color: number;
      if (t === Terrain.Ocean) {
        // deeper → darker, 0..~4 km
        color = mix(0x2b6a9e, 0x123456, Math.min(depth[i] / 160, 1));
      } else if (t === Terrain.Coast) {
        color = shade(TERRAIN_COLOR[t], jitter * 0.5);
      } else {
        // hillshade, light from the north-west
        const se = at(ax, DIR_SE), nw = at(ax, DIR_NW);
        const slope = se >= 0 && nw >= 0 ? elev[se] - elev[nw] : 0;
        color = shade(TERRAIN_COLOR[t], clamp(slope * 0.006, -0.22, 0.22) + jitter);
      }
      fills.poly(corners).fill(ink(color));
      // Trace 3 edges per hex (E, SE, SW) so every interior grid line is drawn once instead of twice.
      grid.moveTo(corners[0], corners[1]).lineTo(corners[2], corners[3]).lineTo(corners[4], corners[5]).lineTo(corners[6], corners[7]);

      if (isWater(t)) continue;

      // Coastline: stroke each edge that borders water. Edge d joins corners d and d+1.
      for (let d = 0; d < 6; d++) {
        const n = at(ax, d);
        if (n >= 0 && isWater(terrain[n] as Terrain)) {
          const a = d * 2, b = ((d + 1) % 6) * 2;
          coast.moveTo(corners[a], corners[a + 1]).lineTo(corners[b], corners[b + 1]);
        }
      }

      // Tile bevel: light on the upper-left edges (3,4,5), shade on the lower-right (0,1,2), slightly inset.
      bevelDark
        .moveTo(x + hx[0] * 0.9, y + hy[0] * 0.9).lineTo(x + hx[1] * 0.9, y + hy[1] * 0.9)
        .lineTo(x + hx[2] * 0.9, y + hy[2] * 0.9).lineTo(x + hx[3] * 0.9, y + hy[3] * 0.9);
      bevelLight
        .moveTo(x + hx[3] * 0.9, y + hy[3] * 0.9).lineTo(x + hx[4] * 0.9, y + hy[4] * 0.9)
        .lineTo(x + hx[5] * 0.9, y + hy[5] * 0.9).lineTo(x + hx[0] * 0.9, y + hy[0] * 0.9);

      const r2 = hash(row + 7, col * 3 + 1);
      switch (t) {
        case Terrain.Mountains: case Terrain.Snow: drawMountains(glyphs, x, y, s, t === Terrain.Snow, rnd, ink); break;
        case Terrain.Hills: drawHills(glyphs, x, y, s, rnd, ink); break;
        case Terrain.Forest: drawForest(glyphs, x, y, s, rnd, r2, ink); break;
        case Terrain.Grassland: drawTufts(glyphs, x, y, s, rnd, r2, ink); break;
        case Terrain.Desert: drawDunes(glyphs, x, y, s, rnd, ink); break;
        case Terrain.Plains: drawSpecks(glyphs, x, y, s, rnd, r2, ink); break;
      }
    }
  }
  grid.stroke({ width: 0.7, color: 0x000000, alpha: 0.16 });
  bevelLight.stroke({ width: 1.6, color: 0xffffff, alpha: 0.13, join: 'round', cap: 'round' });
  bevelDark.stroke({ width: 1.6, color: 0x000000, alpha: 0.13, join: 'round', cap: 'round' });
  coast.stroke({ width: 2.6, color: 0xf2e6bf, alpha: 0.95, cap: 'round' });

  layer.addChild(fills, bevelLight, bevelDark, grid, coast, glyphs);
  // Bake the static 12k-hex terrain into a GPU texture (< 4096px) so pan/zoom doesn't re-draw 100k+ triangles.
  layer.cacheAsTexture({ resolution: 1.2, antialias: true });
  return layer;
}

// ---------- terrain glyphs (all sizes relative to hex size s; rnd/r2 are per-tile 0..1 noise) ----------

function peak(g: Graphics, cx: number, by: number, w: number, h: number, body: number, cap: number, ink: Ink): void {
  g.poly([cx - w, by, cx, by - h, cx + w, by]).fill(ink(body));
  g.poly([cx, by - h, cx + w, by, cx + w * 0.15, by]).fill({ color: 0x000000, alpha: 0.22 }); // shadowed east face
  g.poly([cx - w * 0.34, by - h * 0.66, cx, by - h, cx + w * 0.34, by - h * 0.66, cx + w * 0.1, by - h * 0.58, cx - w * 0.08, by - h * 0.7]).fill(ink(cap));
}

function drawMountains(g: Graphics, x: number, y: number, s: number, snow: boolean, rnd: number, ink: Ink): void {
  const body = snow ? 0xaeb8c2 : 0x5e564c, cap = 0xf4f7f9;
  const flip = rnd > 0.5 ? 1 : -1;
  peak(g, x + flip * s * 0.3, y + s * 0.3, s * 0.32, s * 0.55, shade(body, 0.12), cap, ink);  // back peak
  peak(g, x - flip * s * 0.08, y + s * 0.45, s * 0.46, s * 0.85, body, cap, ink);              // main peak
}

function drawHills(g: Graphics, x: number, y: number, s: number, rnd: number, ink: Ink): void {
  const mounds: [number, number, number][] = rnd > 0.5
    ? [[0.02, 0.0, 0.34], [-0.34, 0.32, 0.3], [0.32, 0.34, 0.28]]
    : [[-0.12, 0.02, 0.32], [0.3, 0.1, 0.27], [-0.05, 0.4, 0.3]];
  for (const [dx, dy, r] of mounds) {
    const cx = x + dx * s, cy = y + dy * s, rr = r * s;
    g.poly(bump(cx, cy, rr, 0.75)).fill(ink(0x76643f));
    g.poly(bump(cx - rr * 0.22, cy - rr * 0.08, rr * 0.55, 0.75)).fill({ color: ink(0xb69e68), alpha: 0.75 }); // sunlit side
  }
}

function drawForest(g: Graphics, x: number, y: number, s: number, rnd: number, r2: number, ink: Ink): void {
  const spots = [[-0.2, -0.22], [0.24, -0.2], [-0.45, 0.16], [0.02, 0.12], [0.44, 0.18], [-0.18, 0.46], [0.24, 0.46]];
  spots.forEach(([dx, dy], k) => {
    const j = hash(k * 13 + Math.floor(rnd * 997), Math.floor(r2 * 991));
    const tx = x + (dx + (j - 0.5) * 0.1) * s, ty = y + (dy + (j - 0.5) * 0.08) * s;
    const w = s * (0.15 + j * 0.05), h = s * (0.34 + j * 0.1);
    g.poly([tx - w, ty + h * 0.45, tx, ty - h * 0.55, tx + w, ty + h * 0.45]).fill(ink(j > 0.5 ? 0x2c5e2a : 0x346a2f));
    g.poly([tx, ty - h * 0.55, tx + w, ty + h * 0.45, tx, ty + h * 0.45]).fill({ color: 0x000000, alpha: 0.18 });
  });
}

function drawTufts(g: Graphics, x: number, y: number, s: number, rnd: number, r2: number, ink: Ink): void {
  const spots = [[-0.35 + rnd * 0.15, -0.15], [0.25 - r2 * 0.15, 0.05], [-0.05, 0.38 - rnd * 0.1]];
  for (const [dx, dy] of spots) {
    const tx = x + dx * s, ty = y + dy * s, u = s * 0.07;
    g.poly([tx - 2.2 * u, ty, tx - 1.4 * u, ty - 2.6 * u, tx - 0.6 * u, ty, tx, ty - 3.4 * u, tx + 0.6 * u, ty, tx + 1.4 * u, ty - 2.6 * u, tx + 2.2 * u, ty])
      .fill({ color: ink(0x4f7a32), alpha: 0.55 });
  }
}

function drawDunes(g: Graphics, x: number, y: number, s: number, rnd: number, ink: Ink): void {
  for (const [dx, dy, r] of [[-0.18 + rnd * 0.1, -0.08, 0.38], [0.2, 0.32, 0.3]]) {
    const cx = x + dx * s, cy = y + dy * s;
    g.poly(bump(cx, cy, r * s, 0.32)).fill({ color: ink(0xf3e1ad), alpha: 0.8 });
    g.poly(bump(cx + r * s * 0.15, cy + 1.2, r * s * 0.85, 0.12)).fill({ color: ink(0xa58a52), alpha: 0.35 });
  }
}

function drawSpecks(g: Graphics, x: number, y: number, s: number, rnd: number, r2: number, ink: Ink): void {
  for (const [dx, dy] of [[-0.32 + rnd * 0.2, -0.2 + r2 * 0.1], [0.28 - r2 * 0.2, 0.05 + rnd * 0.1], [-0.05 + r2 * 0.15, 0.42]]) {
    g.circle(x + dx * s, y + dy * s, s * 0.05).fill({ color: ink(0x8a7444), alpha: 0.35 });
  }
}

/** Rivers as smooth polylines (wider for bigger rivers), with a soft darker casing. */
export function renderRivers(rivers: RiverData[]): Graphics {
  const g = new Graphics();
  for (const r of rivers) {
    const width = r.rank <= 3 ? 3.2 : r.rank <= 6 ? 2.3 : 1.6;
    tracePolylines(g, r.lines);
    g.stroke({ width: width + 1.6, color: 0x1d4f7a, alpha: 0.35, cap: 'round', join: 'round' });
    tracePolylines(g, r.lines);
    g.stroke({ width, color: 0x4a9be0, cap: 'round', join: 'round' });
  }
  return g;
}

/**
 * Country boundaries, constant on-screen width; call update(zoom) each frame.
 * - other countries' land borders: thin grey lines
 * - India as recognised by the Government of India: solid saffron line with a dark casing and a faint tint
 */
export class BoundaryLayer extends Container {
  private rings: number[][];
  private borders: number[][];
  private states: number[][];
  private line = new Graphics();
  private drawnZoom = 0;

  constructor(indiaRings: number[][], borders: number[][], states: number[][] = []) {
    super();
    this.rings = indiaRings.map(toWorld);
    this.borders = borders.map(toWorld);
    this.states = states.map(toWorld);
    const tint = new Graphics();
    for (const r of this.rings) tint.poly(r).fill({ color: 0xff9933, alpha: 0.1 });
    this.addChild(tint, this.line);
  }

  update(zoom: number): void {
    // redraw only when zoom drifts >10% from the last drawn width
    if (this.drawnZoom && Math.abs(zoom / this.drawnZoom - 1) < 0.1) return;
    this.drawnZoom = zoom;
    const px = 1 / zoom; // world units per screen pixel
    const g = this.line.clear();

    // Modern Indian state/UT boundaries: fine dashed administrative lines, kept subtle so story trails dominate.
    if (this.states.length) {
      const stateAlpha = clamp(0.24 + (zoom - 0.3) * 0.28, 0.24, 0.38);
      traceDashed(g, this.states, 4.5 * px, 3.5 * px);
      g.stroke({ width: 1.9 * px, color: 0xf7eed8, alpha: stateAlpha * 0.45, cap: 'round' });
      traceDashed(g, this.states, 4.5 * px, 3.5 * px);
      g.stroke({ width: 1.0 * px, color: 0x261d12, alpha: stateAlpha, cap: 'round' });
    }

    const traceBorders = () => {
      for (const b of this.borders) {
        g.moveTo(b[0], b[1]);
        for (let i = 2; i < b.length; i += 2) g.lineTo(b[i], b[i + 1]);
      }
    };
    traceBorders(); // light casing so the line reads on grey mountains too
    g.stroke({ width: 3.4 * px, color: 0xe6e6e6, alpha: 0.55, join: 'round', cap: 'round' });
    traceBorders();
    g.stroke({ width: 1.9 * px, color: 0x555555, join: 'round', cap: 'round' });
    for (const r of this.rings) g.poly(r);
    g.stroke({ width: 5 * px, color: 0x3b1d00, alpha: 0.3, join: 'round' });
    for (const r of this.rings) g.poly(r);
    g.stroke({ width: 2.75 * px, color: 0xff9933, alpha: 0.7, join: 'round' });
  }
}

/** Dashed flat [x, y, ...] polylines with screen-space dash/gap lengths (scaled by px). */
function traceDashed(g: Graphics, lines: number[][], dash: number, gap: number): void {
  for (const pts of lines) {
    if (pts.length < 4) continue;
    let draw = true, left = dash;
    for (let i = 2; i < pts.length; i += 2) {
      let ax = pts[i - 2], ay = pts[i - 1];
      const bx = pts[i], by = pts[i + 1];
      let seg = Math.hypot(bx - ax, by - ay);
      if (draw) g.moveTo(ax, ay);
      while (seg > 0) {
        const step = Math.min(left, seg);
        const u = step / seg;
        const nx = ax + (bx - ax) * u, ny = ay + (by - ay) * u;
        if (draw) g.lineTo(nx, ny);
        ax = nx; ay = ny; seg -= step; left -= step;
        if (left <= 1e-6) {
          draw = !draw;
          left = draw ? dash : gap;
          if (draw) g.moveTo(ax, ay);
        }
      }
    }
  }
}

/** Flat [lon, lat, ...] → flat world [x, y, ...]. */
function toWorld(flat: number[]): number[] {
  const pts: number[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    const p = lonLatToPixel(flat[i], flat[i + 1]);
    pts.push(p.x, p.y);
  }
  return pts;
}

function tracePolylines(g: Graphics, lines: number[][]): void {
  for (const flat of lines) {
    const p0 = lonLatToPixel(flat[0], flat[1]);
    g.moveTo(p0.x, p0.y);
    for (let i = 2; i < flat.length; i += 2) {
      const p = lonLatToPixel(flat[i], flat[i + 1]);
      g.lineTo(p.x, p.y);
    }
  }
}

/** Outline drawn over the hovered hex. */
export function createHoverMarker(): Graphics {
  const g = new Graphics().poly(hexCorners(0, 0)).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
  g.visible = false;
  return g;
}

/** Closed half-ellipse (a mound) sitting on y; squash < 1 flattens it. */
function bump(cx: number, cy: number, r: number, squash = 1): number[] {
  const pts: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI + (Math.PI * i) / 10;
    pts.push(cx + r * Math.cos(a), cy + r * squash * Math.sin(a));
  }
  return pts;
}

/** Deterministic 0..1 noise per tile. */
function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mix(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 255;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return m(16) | m(8) | m(0);
}

/** Desaturated, slightly lightened version of a colour (for greyed-out regions). Keeps relief contrast. */
function grey(c: number): number {
  const l = Math.round(0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255));
  return mix((l << 16) | (l << 8) | l, 0xb8b8b8, 0.35);
}

/** f > 0 lightens toward white, f < 0 darkens toward black. */
function shade(c: number, f: number): number {
  return f >= 0 ? mix(c, 0xffffff, f) : mix(c, 0x000000, -f);
}
