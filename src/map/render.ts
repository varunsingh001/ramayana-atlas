import { Container, Graphics } from 'pixi.js';
import { COLS, ROWS, axialToPixel, hexCorners, offsetToAxial } from '../hex.ts';
import { TERRAIN_COLOR, type Terrain } from './terrain.ts';

/** Static terrain layer: one Graphics holding every hex (geometry is built once). */
export function renderTerrain(tiles: Uint8Array): Container {
  const layer = new Container();
  const g = new Graphics();
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const t = tiles[row * COLS + col] as Terrain;
      const { x, y } = axialToPixel(offsetToAxial({ col, row }));
      g.poly(hexCorners(x, y)).fill(TERRAIN_COLOR[t]).stroke({ width: 0.6, color: 0x000000, alpha: 0.12 });
    }
  }
  layer.addChild(g);
  return layer;
}

/** Outline drawn over the hovered hex. */
export function createHoverMarker(): Graphics {
  const g = new Graphics().poly(hexCorners(0, 0)).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
  g.visible = false;
  return g;
}
