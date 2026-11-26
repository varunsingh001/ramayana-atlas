import { Application, Container } from 'pixi.js';
import { axialToPixel, axialToOffset, inBounds, lonLatToPixel, pixelToAxial, pixelToLonLat, tileIndex } from './hex.ts';
import { loadContent } from './story/content.ts';
import { addLocationPins } from './story/pins.ts';
import { TokenLayer } from './story/tokens.ts';
import { StoryEngine } from './story/engine.ts';
import { StoryUI } from './ui/storyUI.ts';
import { PlacePopup } from './ui/placePopup.ts';
import { loadGeoLabels, loadMap } from './map/mapData.ts';
import { LabelLayer, addGeoLabels, addRiverLabels } from './map/labels.ts';
import { BoundaryLayer, createHoverMarker, renderRivers, renderTerrain } from './map/render.ts';
import { Fog } from './map/fog.ts';
import { TERRAIN_NAME, type Terrain } from './map/terrain.ts';
import { PathFinder } from './path.ts';
import { Camera } from './camera.ts';
import { fontsReady } from './fonts.ts';

async function main(): Promise<void> {
  const app = new Application();
  await app.init({ resizeTo: window, background: 0x0d2a45, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
  document.getElementById('app')!.appendChild(app.canvas);

  const [map, geoLabels, content] = await Promise.all([loadMap(), loadGeoLabels(), loadContent(), fontsReady()]);
  const t0 = performance.now();

  // Layer order: terrain → rivers → borders → labels & pins → fog → trails & tokens
  const world = new Container();
  const boundaries = new BoundaryLayer(map.india, map.borders);
  const labels = new LabelLayer();
  addRiverLabels(labels, map.rivers);
  addGeoLabels(labels, geoLabels);
  let popup: PlacePopup | undefined; // created below, once the camera and engine exist
  let pinTapped = false;
  addLocationPins(labels, content.locations.values(), loc => {
    pinTapped = true;
    if (!camera.dragged) popup?.open(loc);
  });
  const fog = new Fog();
  fog.visible = false;
  const tokens = new TokenLayer(content.characters);
  world.addChild(renderTerrain(map), renderRivers(map.rivers), boundaries, labels, fog, tokens);
  app.stage.addChild(world);
  console.info(`map built in ${Math.round(performance.now() - t0)} ms`);
  document.getElementById('loading')?.remove();

  const camera = new Camera(world, app.canvas);
  const engine = new StoryEngine({ content, paths: new PathFinder(map.terrain), tokens, fog, camera });
  new StoryUI(content, engine, camera);
  popup = new PlacePopup(content, engine, camera);

  // A click on empty map closes the place popup. (Don't make the stage 'static' for this: Pixi then
  // resolves every descendant as a stage hit and the pins stop receiving taps.) Checked after Pixi's
  // own pointerup handling so a pin tap in the same gesture wins.
  app.canvas.addEventListener('pointerup', () => {
    setTimeout(() => {
      if (!pinTapped && !camera.dragged) popup?.close();
      pinTapped = false;
    }, 0);
  });

  app.ticker.add(() => {
    const z = camera.zoom;
    labels.update(z);
    boundaries.update(z);
    tokens.update(z);
    if (popup?.isOpen) popup.update();
  });

  // Start view. URL hash: #event=<id> jumps to an event; #@lon,lat,zoom centres the map (debug).
  const hash = location.hash;
  const ev = /^#event=([\w-]+)$/.exec(hash);
  const at = /^#@(-?[\d.]+),(-?[\d.]+),([\d.]+)$/.exec(hash);
  if (ev) {
    const i = content.events.findIndex(e => e.id === ev[1]);
    await engine.goTo(i, false);
  } else {
    await engine.goTo(-1, false);
    if (at) {
      const p = lonLatToPixel(+at[1], +at[2]);
      camera.stop(); // cancel the intro framing animation
      camera.centerOn(p.x, p.y, +at[3]);
    }
  }

  if (new URLSearchParams(location.search).has('debug')) {
    enableDebugHud(app, world, camera, map.terrain);
    (window as unknown as Record<string, unknown>).__yatra = { app, camera, engine, content, lonLatToPixel, popup }; // test hook
  }
  document.body.dataset.ready = '1'; // signal for automated screenshots
}

/** ?debug: outline the hovered hex and show its lat/lon and terrain. */
function enableDebugHud(app: Application, world: Container, camera: Camera, tiles: Uint8Array): void {
  const hover = createHoverMarker();
  world.addChild(hover);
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
