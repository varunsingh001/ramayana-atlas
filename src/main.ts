import { Application, Container } from 'pixi.js';
import { axialToPixel, axialToOffset, inBounds, lonLatToPixel, offsetToAxial, pixelToAxial, pixelToLonLat, tileIndex, type Offset } from './hex.ts';
import { loadContent } from './story/content.ts';
import { addLocationPins } from './story/pins.ts';
import { TokenLayer } from './story/tokens.ts';
import { loadSprites } from './story/sprites.ts';
import { StoryEngine } from './story/engine.ts';
import { StoryUI } from './ui/storyUI.ts';
import { Narrator } from './audio/narrator.ts';
import { PlacePopup } from './ui/placePopup.ts';
import { setupAbout } from './ui/about.ts';
import { setupLanding } from './ui/landing.ts';
import { loadGeoLabels, loadMap } from './map/mapData.ts';
import { LabelLayer, addGeoLabels, addRiverLabels } from './map/labels.ts';
import { BoundaryLayer, createHoverMarker, renderRivers, renderTerrain } from './map/render.ts';
import { describeTile } from './map/terrainInfo.ts';
import { Fog } from './map/fog.ts';
import { TERRAIN_NAME, type Terrain } from './map/terrain.ts';
import { Sparkles } from './fx/sparkles.ts';
import { Diyas } from './fx/diyas.ts';
import { EventFx } from './fx/moments.ts';
import { PathFinder } from './path.ts';
import { Camera } from './camera.ts';
import { fontsReady } from './fonts.ts';
import { getLang, initLang, onLangChange, setLang, txTerrain, ui } from './i18n/i18n.ts';

async function main(): Promise<void> {
  const app = new Application();
  await initLang();
  const loadingEl = document.getElementById('loading');
  if (loadingEl) loadingEl.textContent = ui().loading;
  await app.init({ resizeTo: window, background: 0x0d2a45, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
  document.getElementById('app')!.appendChild(app.canvas);

  const [map, geoLabels, content, sprites] = await Promise.all([loadMap(), loadGeoLabels(), loadContent(), loadSprites(), fontsReady()]);
  const t0 = performance.now();

  // Layer order: terrain → rivers → borders → hover outline → labels & pins → fog → event light → diyas → trails & figures → event particles → sparkles
  const world = new Container();
  const boundaries = new BoundaryLayer(map.india, map.borders, map.states);
  const hover = createHoverMarker();
  const labels = new LabelLayer();
  addRiverLabels(labels, map.rivers);
  addGeoLabels(labels, geoLabels);
  let popup: PlacePopup | undefined; // created below, once the camera and engine exist
  let tapped = false;                // a pin or figure handled this tap; don't treat it as a terrain click
  addLocationPins(labels, content.locations.values(), loc => {
    tapped = true;
    if (!camera.dragged) popup?.open(loc);
  });
  const fog = new Fog();
  fog.visible = false;
  const tokens = new TokenLayer(content.characters, sprites);
  // tapping a character follows (or stops following) their journey
  tokens.onTap = id => {
    tapped = true;
    if (!camera.dragged) engine.follow(engine.focus === id ? null : id);
  };
  const sparkles = new Sparkles();
  const diyas = new Diyas();
  const fx = new EventFx();
  world.addChild(renderTerrain(map), renderRivers(map.rivers), boundaries, hover, labels, fog, fx.under, diyas, tokens, fx.over, sparkles);
  app.stage.addChild(world);
  console.info(`map built in ${Math.round(performance.now() - t0)} ms`);
  document.getElementById('loading')?.remove();

  const camera = new Camera(world, app.canvas);
  const narrator = new Narrator();
  const engine = new StoryEngine({ content, paths: new PathFinder(map.terrain), tokens, fog, camera, sparkles, fx, narrator });
  new StoryUI(content, engine, camera, narrator);
  // Diwali: light diyas around the place of any 'celebrate' event
  engine.onChange(() => {
    const e = engine.current;
    const l = e?.celebrate ? content.locations.get(e.location) : undefined;
    diyas.setAt(l ? lonLatToPixel(l.lon, l.lat) : null);
  });
  setupAbout(content);
  popup = new PlacePopup(content, engine, camera);
  document.getElementById('btn-lang')!.onclick = () => {
    void setLang(getLang() === 'en' ? 'hi' : 'en');
  };
  onLangChange(() => {
    labels.refreshLang();
    tokens.refreshLang();
    popup?.refresh();
  });

  const tileAt = (clientX: number, clientY: number): Offset | null => {
    const r = app.canvas.getBoundingClientRect();
    const w = camera.toWorld(clientX - r.left, clientY - r.top);
    const o = axialToOffset(pixelToAxial(w.x, w.y));
    return inBounds(o) ? o : null;
  };

  // Hover: outline the tile under the mouse, so it's clear the terrain can be clicked.
  app.canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const o = tileAt(e.clientX, e.clientY);
    hover.visible = !!o && e.buttons === 0;
    if (o) hover.position.copyFrom(axialToPixel(offsetToAxial(o)));
  });
  app.canvas.addEventListener('pointerleave', () => { hover.visible = false; });

  // Click/tap on the map (not a pin or figure): show what that terrain is; a second click closes it.
  // (Don't make the stage 'static' for this: Pixi then resolves every descendant as a stage hit and
  // pins stop receiving taps.) Checked after Pixi's own pointerup handling so a pin tap wins.
  app.canvas.addEventListener('pointerup', e => {
    setTimeout(() => {
      if (!tapped && !camera.dragged) {
        const o = tileAt(e.clientX, e.clientY);
        if (popup!.isOpen || !o) popup!.close();
        else popup!.openTerrain(() => describeTile(o, map, geoLabels, content.locations.values()), axialToPixel(offsetToAxial(o)));
      }
      tapped = false;
    }, 0);
  });

  setupZoomControls(camera);

  app.ticker.add(ticker => {
    const z = camera.zoom;
    labels.update(z);
    boundaries.update(z);
    tokens.update(z);
    sparkles.update(ticker.deltaMS, z);
    diyas.update(ticker.deltaMS, z);
    fx.update(ticker.deltaMS, z);
    if (popup?.isOpen) popup.update();
  });

  // Start view. URL hash: #event=<id> or /stop/<id>/ jumps to an event; #@lon,lat,zoom centres the map (debug).
  const hash = location.hash;
  const ev = /^#event=([\w-]+)$/.exec(hash);
  const stopPath = /^\/(?:(?:en|hi)\/)?stop\/([\w-]+)\/?$/.exec(location.pathname);
  const at = /^#@(-?[\d.]+),(-?[\d.]+),([\d.]+)$/.exec(hash);
  if (ev || stopPath) {
    const rawId = (ev?.[1] ?? stopPath?.[1])!;
    const id = rawId === 'ram-setu' ? 'setu' : rawId;
    const i = content.events.findIndex(e => e.id === id);
    engine.setFog(false);
    await engine.goTo(i, false);
  } else {
    await engine.goTo(-1, false);
    if (at) {
      const p = lonLatToPixel(+at[1], +at[2]);
      camera.stop(); // cancel the intro framing animation
      camera.centerOn(p.x, p.y, +at[3]);
    }
  }

  // Landing hero: enable its buttons now the map is ready (deep links start closed, Home reopens it)
  const startOpen = !(ev || stopPath || at);
  const landing = setupLanding(engine, camera, () => engine.play(), startOpen);
  document.getElementById('btn-home')!.onclick = () => {
    if (stopPath) location.assign(`${import.meta.env.BASE_URL}${getLang() === 'hi' ? 'hi/' : ''}`);
    else {
      if (popup?.isOpen) popup.close();
      landing.reopen();
    }
  };

  if (new URLSearchParams(location.search).has('debug')) {
    enableDebugHud(app, camera, map.terrain);
    (window as unknown as Record<string, unknown>).__yatra = { app, camera, engine, content, lonLatToPixel, popup, sparkles }; // test hook
  }
  document.body.dataset.ready = '1'; // signal for automated screenshots
}

/** + / − / fit buttons and a one-time hint that fades after the first interaction. */
function setupZoomControls(camera: Camera): void {
  document.getElementById('zoom-in')!.onclick = () => void camera.zoomBy(1.6);
  document.getElementById('zoom-out')!.onclick = () => void camera.zoomBy(1 / 1.6);
  document.getElementById('zoom-fit')!.onclick = () => {
    const a = lonLatToPixel(66.5, 38.6), b = lonLatToPixel(97.5, 5);
    void camera.flyToRect(a.x, a.y, b.x, b.y, 700, 0.1, 1);
  };
  const hint = document.getElementById('hint')!;
  const dismiss = () => {
    hint.classList.add('gone');
    window.removeEventListener('wheel', dismiss);
    window.removeEventListener('pointerdown', dismiss);
  };
  window.addEventListener('wheel', dismiss, { passive: true });
  window.addEventListener('pointerdown', dismiss);
  setTimeout(dismiss, 7000);
}

/** ?debug: show the hovered tile's lat/lon and terrain in a HUD. */
function enableDebugHud(app: Application, camera: Camera, tiles: Uint8Array): void {
  const hud = document.getElementById('hud')!;
  app.canvas.addEventListener('pointermove', e => {
    const r = app.canvas.getBoundingClientRect();
    const w = camera.toWorld(e.clientX - r.left, e.clientY - r.top);
    const ax = pixelToAxial(w.x, w.y);
    const off = axialToOffset(ax);
    if (!inBounds(off)) { hud.textContent = ''; return; }
    const c = axialToPixel(ax);
    const { lon, lat } = pixelToLonLat(c.x, c.y);
    hud.textContent = `${lat.toFixed(2)}°N ${lon.toFixed(2)}°E · ${txTerrain(tiles[tileIndex(off)] as Terrain).name || TERRAIN_NAME[tiles[tileIndex(off)] as Terrain]} · hex ${off.col},${off.row}`;
  });
}

main().catch(err => {
  console.error(err);
  document.body.textContent = 'Failed to start: ' + (err instanceof Error ? err.message : String(err));
});
