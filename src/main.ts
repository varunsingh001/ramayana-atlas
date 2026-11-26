import { Application, Container, Graphics, Text } from 'pixi.js';
import { WORLD_W, WORLD_H, axialToPixel, axialToOffset, inBounds, lonLatToPixel, pixelToAxial, pixelToLonLat, tileIndex } from './hex.ts';
import { loadGeoLabels, loadMap } from './map/mapData.ts';
import { LabelLayer, addGeoLabels, addRiverLabels } from './map/labels.ts';
import { BoundaryLayer, createHoverMarker, renderRivers, renderTerrain } from './map/render.ts';
import { TERRAIN_NAME, type Terrain } from './map/terrain.ts';
import { Camera } from './camera.ts';

// Projection sanity pins — replaced by locations.json in Session 4.
const TEST_PINS: [string, number, number][] = [
  ['Ayodhya', 82.2, 26.8],
  ['Chitrakoot', 80.86, 25.17],
  ['Panchavati', 73.79, 20.01],
  ['Kishkindha', 76.46, 15.33],
  ['Rameswaram', 79.31, 9.29],
  ['Lanka', 80.8, 7.3],
];

async function main(): Promise<void> {
  const app = new Application();
  await app.init({ resizeTo: window, background: 0x0d2a45, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
  document.getElementById('app')!.appendChild(app.canvas);

  const [map, geoLabels] = await Promise.all([loadMap(), loadGeoLabels()]);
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
  for (const [name, lon, lat] of TEST_PINS) {
    const pin = new Container();
    pin.position.copyFrom(lonLatToPixel(lon, lat));
    pin.addChild(new Graphics().circle(0, 0, 5).fill(0xffd166).stroke({ width: 1.5, color: 0x5a2a00 }));
    const label = new Text({ text: name, resolution: 2, style: { fill: 0xffffff, fontSize: 13, fontFamily: 'Georgia, serif', stroke: { color: 0x000000, width: 3 } } });
    label.position.set(8, -8);
    pin.addChild(label);
    labels.add(pin);
  }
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
