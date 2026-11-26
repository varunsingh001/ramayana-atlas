import { Container, Graphics } from 'pixi.js';
import { COLS, ROWS, MAP, axialToPixel, hexCorners, lonLatToPixel, offsetToAxial } from '../hex.ts';
import { TERRAIN_COLOR, Terrain } from './terrain.ts';
import type { RiverData } from './mapData.ts';

/** Static terrain layer: hex fills plus simple glyphs for mountains, hills and forest. */
export function renderTerrain(tiles: Uint8Array): Container {
  const layer = new Container();
  const fills = new Graphics();
  const glyphs = new Graphics();
  const s = MAP.hexSize;

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const t = tiles[row * COLS + col] as Terrain;
      const { x, y } = axialToPixel(offsetToAxial({ col, row }));
      fills.poly(hexCorners(x, y)).fill(TERRAIN_COLOR[t]);

      if (t === Terrain.Mountains || t === Terrain.Snow) {
        glyphs.poly([x - s * 0.55, y + s * 0.4, x, y - s * 0.5, x + s * 0.55, y + s * 0.4])
          .fill(t === Terrain.Snow ? 0xb9c3cc : 0x5b544b);
        glyphs.poly([x - s * 0.18, y - s * 0.14, x, y - s * 0.5, x + s * 0.18, y - s * 0.14]).fill(0xf4f7f9);
      } else if (t === Terrain.Hills) {
        glyphs.poly(bump(x - s * 0.25, y + s * 0.25, s * 0.32)).fill(0x857449);
        glyphs.poly(bump(x + s * 0.28, y + s * 0.3, s * 0.26)).fill(0x857449);
      } else if (t === Terrain.Forest) {
        for (const [dx, dy] of [[-0.3, 0.15], [0.3, 0.15], [0, -0.2]]) {
          const tx = x + dx * s, ty = y + dy * s;
          glyphs.poly([tx - s * 0.2, ty + s * 0.25, tx, ty - s * 0.3, tx + s * 0.2, ty + s * 0.25]).fill(0x2a5a28);
        }
      }
    }
  }
  // Faint grid on top of the fills, drawn once as a single stroked path.
  const grid = new Graphics();
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const { x, y } = axialToPixel(offsetToAxial({ col, row }));
      grid.poly(hexCorners(x, y));
    }
  }
  grid.stroke({ width: 0.6, color: 0x000000, alpha: 0.1 });

  layer.addChild(fills, grid, glyphs);
  return layer;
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

/** Rivers as smooth polylines (wider for bigger rivers). */
export function renderRivers(rivers: RiverData[]): Graphics {
  const g = new Graphics();
  for (const r of rivers) {
    for (const flat of r.lines) {
      const p0 = lonLatToPixel(flat[0], flat[1]);
      g.moveTo(p0.x, p0.y);
      for (let i = 2; i < flat.length; i += 2) {
        const p = lonLatToPixel(flat[i], flat[i + 1]);
        g.lineTo(p.x, p.y);
      }
    }
    const width = r.rank <= 3 ? 3.2 : r.rank <= 6 ? 2.3 : 1.6;
    g.stroke({ width, color: 0x3b8fd1, cap: 'round', join: 'round' });
  }
  return g;
}

/** Outline drawn over the hovered hex. */
export function createHoverMarker(): Graphics {
  const g = new Graphics().poly(hexCorners(0, 0)).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
  g.visible = false;
  return g;
}
