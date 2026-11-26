import { Container, Graphics } from 'pixi.js';
import { AXIAL_DIRS, COLS, ROWS, MAP, axialToOffset, axialToPixel, hexCorners, inBounds, lonLatToPixel, offsetToAxial, tileIndex, type Axial } from '../hex.ts';
import { TERRAIN_COLOR, Terrain, isWater } from './terrain.ts';
import type { MapData, RiverData } from './mapData.ts';

const DIR_SE = 1, DIR_NW = 4; // indices into AXIAL_DIRS

/** Static terrain layer: shaded hex fills, coastline, faint grid, and glyphs. */
export function renderTerrain(map: MapData): Container {
  const { terrain, elev, depth, muted } = map;
  const layer = new Container();
  const fills = new Graphics();
  const glyphs = new Graphics();
  const grid = new Graphics();
  const coast = new Graphics();
  const s = MAP.hexSize;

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
      const corners = hexCorners(x, y);
      const jitter = (hash(col, row) - 0.5) * 0.06;
      const ink = muted[i] ? grey : (c: number) => c;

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
      grid.poly(corners);

      if (isWater(t)) continue;

      // Coastline: stroke each edge that borders water. Edge d joins corners d and d+1.
      for (let d = 0; d < 6; d++) {
        const n = at(ax, d);
        if (n >= 0 && isWater(terrain[n] as Terrain)) {
          const a = d * 2, b = ((d + 1) % 6) * 2;
          coast.moveTo(corners[a], corners[a + 1]).lineTo(corners[b], corners[b + 1]);
        }
      }

      if (t === Terrain.Mountains || t === Terrain.Snow) {
        glyphs.poly([x - s * 0.55, y + s * 0.4, x, y - s * 0.5, x + s * 0.55, y + s * 0.4])
          .fill(ink(t === Terrain.Snow ? 0xb9c3cc : 0x5b544b));
        glyphs.poly([x, y - s * 0.5, x + s * 0.55, y + s * 0.4, x + s * 0.1, y + s * 0.4])
          .fill({ color: 0x000000, alpha: 0.18 }); // shadowed east face
        glyphs.poly([x - s * 0.18, y - s * 0.14, x, y - s * 0.5, x + s * 0.18, y - s * 0.14]).fill(ink(0xf4f7f9));
      } else if (t === Terrain.Hills) {
        glyphs.poly(bump(x - s * 0.25, y + s * 0.25, s * 0.32)).fill(ink(0x857449));
        glyphs.poly(bump(x + s * 0.28, y + s * 0.3, s * 0.26)).fill(ink(0x857449));
      } else if (t === Terrain.Forest) {
        for (const [dx, dy] of [[-0.3, 0.15], [0.3, 0.15], [0, -0.2]]) {
          const tx = x + dx * s, ty = y + dy * s;
          glyphs.poly([tx - s * 0.2, ty + s * 0.25, tx, ty - s * 0.3, tx + s * 0.2, ty + s * 0.25]).fill(ink(0x2a5a28));
        }
      }
    }
  }
  grid.stroke({ width: 0.6, color: 0x000000, alpha: 0.08 });
  coast.stroke({ width: 2.4, color: 0xf2e6bf, alpha: 0.95, cap: 'round' });

  layer.addChild(fills, grid, coast, glyphs);
  return layer;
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
  private line = new Graphics();
  private drawnZoom = 0;

  constructor(indiaRings: number[][], borders: number[][]) {
    super();
    this.rings = indiaRings.map(toWorld);
    this.borders = borders.map(toWorld);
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

/** Closed half-disc polygon (a hill bump) sitting on y. */
function bump(cx: number, cy: number, r: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (Math.PI * i) / 8;
    pts.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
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
