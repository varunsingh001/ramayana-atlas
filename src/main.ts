import { Application, Container } from 'pixi.js';
import { WORLD_W, WORLD_H, axialToPixel, axialToOffset, inBounds, lonLatToPixel, pixelToAxial, pixelToLonLat, tileIndex } from './hex.ts';
import { loadContent } from './story/content.ts';
import { addLocationPins } from './story/pins.ts';
import { loadGeoLabels, loadMap } from './map/mapData.ts';
import { LabelLayer, addGeoLabels, addRiverLabels } from './map/labels.ts';
import { BoundaryLayer, createHoverMarker, renderRivers, renderTerrain } from './map/render.ts';
import { TERRAIN_NAME, type Terrain } from './map/terrain.ts';
import { Camera } from './camera.ts';

async function main(): Promise<void> {
  const app = new Application();
  await app.init({ resizeTo: window, background: 0x0d2a45, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
  document.getElementById('app')!.appendChild(app.canvas);

  const [map, geoLabels, content] = await Promise.all([loadMap(), loadGeoLabels(), loadContent()]);
  const tiles = map.terrain;
  const world = new Container();
  const t0 = performance.now();
  const india = new BoundaryLayer(map.india, map.borders);
  world.addChild(renderTerrain(map), renderRivers(map.rivers), india);

  const hover = createHoverMarker();
  world.addChild(hover);

  const labels = new LabelLayer();
  addRiverLabels(labels, map.rivers);
  addGeoLabels(labels, geoLabels);
  addLocationPins(labels, content.locations.values());
  world.addChild(labels);
  app.stage.addChild(world);
  console.info(`map built in ${Math.round(performance.now() - t0)} ms`);
  document.getElementById('loading')?.remove();

  const camera = new Camera(world, app.canvas);
  // Optional view from URL: #@lon,lat,zoom  (e.g. #@79.5,9.3,2)
  const view = /^#@(-?[\d.]+),(-?[\d.]+),([\d.]+)$/.exec(location.hash);
  if (view) {
    const p = lonLatToPixel(+view[1], +view[2]);
    camera.centerOn(p.x, p.y, +view[3]);
  } else {
    camera.fit(WORLD_W, WORLD_H);
    window.addEventListener('resize', () => camera.fit(WORLD_W, WORLD_H));
  }

  app.ticker.add(() => {
    labels.update(camera.zoom);
    india.update(camera.zoom);
  });

  // Debug HUD: hovered hex, lat/lon, terrain.
  const hud = document.getElementById('hud')!;
  app.canvas.addEventListener('pointermove', e => {
    const r = app.canvas.getBoundingClientRect();
    const w = camera.toWorld(e.clientX - r.left, e.clientY - r.top);
    const ax = pixelToAxial(w.x, w.y);
    const off = axialToOffset(ax);
    if (!inBounds(off)) { hover.visible = false; hud.textContent = ''; return; }
    const c = axialToPixel(ax);
    hover.position.set(c.x, c.y);
    hover.visible = true;
    const { lon, lat } = pixelToLonLat(c.x, c.y);
    hud.textContent = `${lat.toFixed(2)}°N ${lon.toFixed(2)}°E · ${TERRAIN_NAME[tiles[tileIndex(off)] as Terrain]} · hex ${off.col},${off.row}`;
  });
}

main().catch(err => {
  console.error(err);
  document.body.textContent = 'Failed to start: ' + (err instanceof Error ? err.message : String(err));
});
