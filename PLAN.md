# Ramayana Yatra — Plan

A browser-based, Civ/Unciv-style hex map of the Indian subcontinent and Sri Lanka that tells the Ramayana as an animated journey. Characters move between real locations along a timeline of events. Useful for teaching and fun to explore.

**Constraints:** runs entirely in the browser, deploys as static files to a free CDN (no server, so traffic can't take it down), and has privacy-friendly analytics so you can see global interest.

---

## 1. Product scope

### Core experience (MVP)
- **Hex map** of India and Sri Lanka in a stylized Civ look, with terrain (plains, forest, hills, mountains, desert, coast, ocean), major rivers and mountain ranges.
- **Story mode:** step through about 60–80 events in order. Each step:
  - pans and zooms the camera to the location
  - animates character tokens moving along a path (for example Ayodhya → Chitrakoot)
  - shows a story card with title, Kanda, short narration, characters, a "why it matters" line and the source reference (Valmiki Kanda/Sarga)
  - lifts the fog of war to reveal the region, like discovering territory in Civ
- **Timeline bar** at the bottom: the 7 Kandas as segments, a scrubber, and play/pause/speed controls.
- **Explore mode:** free pan and zoom, click any location to see every event that happened there.
- **Character filter:** show only Rama's, Hanuman's or Ravana's path, drawn as a trail.

### Later (post-MVP)
- **Quiz mode:** "Where did Jatayu fall?" Click the hex to score.
- **"Choose the path" mini-game:** lead Hanuman's search party south and unlock events as you go.
- Hindi, Tamil and other languages through i18n JSON.
- Narration audio and ambient music.
- Shareable deep links (`#event=setu-bandhan`).
- Variant traditions (Kamba Ramayanam, Ramcharitmanas) as alternate layers.

### Content honesty (important for education)
- **Dates are disputed.** The timeline is a **relative sequence by Kanda and event order**, not years. Proposed astronomical dates (for example ~5114 BCE) appear only in an "About dating" panel, labeled as contested.
- **Locations are traditional identifications.** Each one gets a confidence field: `traditional` | `widely-accepted` | `speculative`, plus a note.
- The primary source is the **Valmiki Ramayana**, with Kanda/Sarga cited on every event.

---

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Build | **Vite + TypeScript** | Fast; outputs plain static files |
| Rendering | **PixiJS v8** (WebGL, falls back to Canvas) | Handles thousands of hex sprites, tweens and camera smoothly |
| Animation | **GSAP** (or a hand-rolled tween) | Token movement and camera pans |
| UI (cards, timeline) | Plain TS + CSS, or **Preact** if it grows | Small bundle |
| Map data pipeline | **Python script, run offline once** → baked JSON | Runtime needs no GIS libraries |
| Geo sources | Natural Earth (coastline, rivers, lakes), ETOPO1 / SRTM 30 arc-sec elevation (downsampled), optional Köppen/landcover for forest and desert | Free and public domain |
| Hosting | **Cloudflare Pages** (or GitHub Pages / Netlify) | Free, global CDN, unlimited static bandwidth on CF |
| Analytics | **Cloudflare Web Analytics** or **GoatCounter** | Free, no cookies, shows countries and referrers |

Scalability: everything is static and cached at the CDN edge, so the target is a total payload under 2 MB (map JSON gzipped plus sprites).

---

## 3. Map generation (the Civ look)

1. **Projection:** equirectangular crop, lon 66°E–98°E and lat 5°N–37°N (covers Kekaya/NW to Mithila/East, plus Sri Lanka).
2. **Hex grid:** pointy-top axial coordinates, about 0.25° per hex, which gives roughly 130×130 ≈ 15k hexes. That keeps Sri Lanka at about 15–20 hexes. Tunable.
3. **Per hex, classify:**
   - ocean / coast (Natural Earth land polygon plus distance to shore)
   - elevation band → plains / hills / mountains / snow (Himalaya)
   - aridity → desert (Thar)
   - forest overlay (Dandakaranya, Western Ghats, Terai)
4. **Rivers:** rasterize Natural Earth river lines onto **hex edges** (as Civ does), smoothed, with the Ganga, Yamuna, Sarayu, Godavari, Tungabhadra, Kaveri, Narmada and Krishna named.
5. **Named features:** Himalaya, Vindhya, Satpura, Western/Eastern Ghats, Mahendragiri, Rishyamukha, Malyavan, Trikuta (Lanka), Ram Setu shoal.
6. **Output:** `public/data/map.json` holding `{w, h, hexSize, tiles: [terrainId,...], rivers: [[q,r,edge],...], features: [...]}`. Store terrain as a compact array, or a base64 Uint8Array if it gets large.
7. **Art:** a simple flat-shaded hex tileset (SVG → sprite atlas), with mountains as small triangles and forest as tree clusters. Original art in a Civ-like style, not copied assets.

---

## 4. Content data model

`public/data/locations.json`
```json
{ "id": "chitrakoot", "name": "Chitrakoot", "modern": "Chitrakoot, MP/UP",
  "lat": 25.17, "lon": 80.86, "confidence": "widely-accepted",
  "note": "Kamadgiri hill; Mandakini river", "kanda": ["ayodhya"] }
```

`public/data/characters.json`
```json
{ "id": "hanuman", "name": "Hanuman", "color": "#e07a1f", "sprite": "hanuman.png", "side": "rama" }
```

`public/data/events.json`
```json
{ "id": "sita-haran", "order": 31, "kanda": "aranya", "title": "Abduction of Sita",
  "location": "panchavati", "moves": [{"char":"ravana","from":"panchavati","to":"lanka","mode":"pushpaka"}],
  "present": ["sita","ravana","jatayu"], "text": "...", "significance": "...",
  "source": "Valmiki, Aranya Kanda, Sarga 49" }
```

Movement modes (walk, chariot, flight by Pushpaka or Hanuman's leap, boat across the Ganga, bridge) control path style: ground paths follow land hexes using A*, flights draw arcs.

### Key locations (first pass, about 30)
**Bala Kanda:** Ayodhya, Siddhashrama (Buxar), Ahalya's ashram (Ahiari), Mithila (Janakpur), Kekaya (NW, Bharata's maternal home)
**Ayodhya Kanda:** Tamasa river bank, Shringaverapura (Singraur), Prayag (Bharadwaja ashram), Chitrakoot, Nandigram
**Aranya Kanda:** Atri ashram, Dandakaranya, Sharabhanga/Sutikshna ashrams, Agastya ashram, Panchavati (Nashik), Janasthana, Jatayu's fall (Lepakshi, per tradition), Kabandha's forest, Shabari ashram / Pampa Sarovar
**Kishkindha Kanda:** Rishyamukha, Kishkindha (Hampi), Prasravana/Malyavan hill, Swayamprabha's cave, Mahendragiri (Hanuman's leap)
**Sundara Kanda:** Lanka (Trikuta), Ashoka Vatika
**Yuddha Kanda:** Rameswaram, Dhanushkodi / Ram Setu, Lanka battlefield, Dronagiri (Sanjeevani, Himalaya), return by Pushpaka → Bharadwaja ashram → Nandigram → Ayodhya
**Uttara Kanda (optional layer):** Valmiki ashram (Bithoor), Lava-Kusha

### Key events (skeleton, about 70 to expand)
Putrakameshti yagna → birth of four princes → Vishwamitra takes Rama and Lakshmana → Tataka slain → Ahalya freed → breaking of Shiva's bow, marriage → Kaikeyi's boons → exile → crossing the Ganga with Guha → Bharadwaja → Chitrakoot → Dasharatha dies → Bharata's visit, padukas → Dandaka ashrams → Panchavati → Shurpanakha → Khara-Dushana → golden deer (Maricha) → Sita's abduction → Jatayu → Kabandha → Shabari → meeting Hanuman and Sugriva → Vali slain → monsoon at Prasravana → search parties → Sampati → Hanuman's leap → Lanka, Ashoka Vatika, ring → Lanka burned → return with the chudamani → march south → Vibhishana's surrender → Setu built → Angada's embassy → battle → Indrajit's nagapasha → Lakshmana struck, Sanjeevani → Kumbhakarna → Indrajit → Ravana slain → Agni pariksha → Pushpaka return → coronation.

---

## 5. Code architecture

```
ramayana/
  tools/                  # offline, Python
    build_map.py          # Natural Earth + DEM -> public/data/map.json
    validate_content.py   # checks event->location/char refs, order gaps
    raw/                  # downloaded GIS data (gitignored)
  public/
    data/ map.json locations.json characters.json events.json
    sprites/ atlas.png atlas.json
  src/
    main.ts               # bootstrap, load JSON, init Pixi
    hex.ts                # axial coords, latlon<->hex, neighbors
    map/render.ts         # terrain layer, rivers, features, labels
    map/fog.ts            # revealed-hex mask
    camera.ts             # pan/zoom/flyTo
    path.ts               # A* over land hexes, arc for flights
    units.ts              # character tokens, trails, move tweens
    story/engine.ts       # step/play/scrub state machine
    ui/card.ts ui/timeline.ts ui/filters.ts
    i18n/en.json
  index.html  vite.config.ts  package.json
```

State is one `StoryState { eventIndex, revealed:Set, unitPositions }` derived purely from `eventIndex`. Scrubbing backward means recomputing from event 0, which is cheap and avoids bugs.

---

## 6. Session-by-session breakdown

Each session is about 2–4 hours. **To resume, open this file and find the first unchecked session.**

### Session 1: Skeleton and hex map rendering
- [x] `git init`, Vite + TS scaffold, PixiJS installed
- [x] `hex.ts`: axial math, lat/lon ↔ hex conversion (tests: `npm run check:hex`)
- [x] Render a placeholder map (land/ocean from a coarse hard-coded mask) with pan and zoom
- **Done when:** a draggable, zoomable hex grid is visible in the browser ✅
- Notes: the grid is 145×179 (~26k hexes, 0.22° each). `src/map/placeholder.ts` is throwaway; Session 2 replaces it with `map.json`, keeping the `Terrain` ids in `src/map/terrain.ts`. A debug HUD (bottom left) shows lat/lon, terrain and hex under the cursor.

### Session 2: Real geography pipeline
- [x] Download Natural Earth (10m land, minor islands, rivers) and ETOPO1 into `tools/raw/` (`tools/fetch_data.sh`)
- [x] `build_map.py`: classify hexes, emit `map.json` (`uv run tools/build_map.py`, ~13s)
- [x] Renderer draws terrain colors, rivers and mountain/hill/forest glyphs
- **Done when:** India and Sri Lanka are recognizable, with the Ganga, Godavari, Himalaya and Vindhya visible ✅
- Notes:
  - **Change from plan:** rivers are smooth simplified polylines, not hex edges. They look better and the story has no river-crossing mechanic. 35 rivers carry epic names (Sarayu = Ghaghara, Pampa = Tungabhadra).
  - Biomes (forest/desert/grassland) come from hand-drawn polygons in `BIOMES` in `build_map.py`; edit them there. Elevation rules (hills/mountains/snow) override biomes.
  - `FORCE_LAND` keeps story-critical tiny islands (Rameswaram/Pamban) as land.
  - `map.json` is committed (112 KB) so deploys don't need the raw data.
  - Debug view via URL: `#@lon,lat,zoom`, e.g. `#@79.5,9.3,2.2`.
  - Polish for Session 3: Tibet's snow is patchy and noisy; there's no relief shading yet.

### Session 3: Art pass
- [x] Procedural hex art (no sprite atlas needed): hillshade from elevation, ocean depth gradient, beach coastline, per-tile colour jitter, mountain/hill/forest glyphs
- [x] Labels for major rivers and ranges that fade in and out with zoom (`public/data/labels.json`, `src/map/labels.ts`), with epic names (Himavat, Sahyadri, Dandaka, Sagara)
- [x] Noisy snow cleaned up (despeckle plus higher thresholds); biome edges warped so they look natural
- [x] **India boundary as recognised by the Government of India**, drawn as a solid saffron line (constant screen width) with a faint tint. Source: Natural Earth admin-0 *India point of view*. `build_map.py` fails if the boundary does not contain Aksai Chin, Gilgit-Baltistan, Muzaffarabad, Siachen and Arunachal. The map now extends to 38°N so the northern tip fits.
- [x] Land north of India (China/Tibet, Afghanistan, Central Asia) is greyed out (`MUTED_COUNTRIES` in `build_map.py`). Nepal and Bhutan stay in colour because Mithila/Janakpur is in Nepal.
- [x] Other countries' land borders are drawn as thin grey lines with a light casing, from the same India point-of-view dataset, so no line crosses India's official territory. India's saffron line is drawn on top.
- **Done when:** it looks like a Civ map, not a heatmap ✅
- Carry-over: on a real phone, check map build time (~27k hexes). If it's slow, cache the terrain layer to a texture (`cacheAsTexture`).

### Session 4: Content, part 1
- [x] `locations.json`: 33 locations covering all Kandas, each with confidence, tier, modern site, note and rival sites (`alt`)
- [x] `characters.json`: 37 characters. 8 are moving tokens (Rama, Sita, Lakshmana, Bharata, Vishvamitra, Hanuman, Sugriva, Ravana), each with a colour and initial.
- [x] `events.json`: 28 events for the Bala and Ayodhya Kandas, in original paraphrase with Kanda/sarga citations. Token ops are `place`, then `moves`, then `exit`.
- [x] `tools/validate_content.ts` (`npm run check:content`). It checks schema, references, ordering, that every location is on land, and replays token positions so each move starts where the character actually is. Mutation-tested.
- [x] Location pins render from data: filled = widely accepted, ringed = traditional, hollow = speculative. Labels appear by tier and zoom; `labelSide` handles overlaps.
- **Done when:** the validator passes and location pins render on the map ✅
- Label tweaks (user request): removed the Western Ghats, Thar Desert and Deccan Plateau labels; Vindhya is `soft` (faded, slightly blurred).
- ⚠️ **Before launch:** check sarga citations against a reference edition (e.g. valmikiramayan.net / IIT Kanpur Valmiki Ramayana). Numbering differs between the critical edition and the Gita Press vulgate.

### Session 5: Story engine and animation
- [x] `story/engine.ts`: step/play/pause/jump. State at event i is always replayed from event 0; only single forward steps animate. Autoplay pauses for reading time.
- [x] `path.ts`: A* over hexes with terrain costs (mountains expensive, water impassable on foot or by chariot, allowed by boat), smoothed. Flights and leaps follow arcs. `npm run check:routes` flags unreachable or detouring journeys.
- [x] Tokens travel as a party (screen-space slots) with per-character trails; camera `flyToRect` frames each journey; soft-edged fog (`map/fog.ts`) clears around events and along routes, with a toggle
- [x] Story card + controls (`ui/storyUI.ts`): side panel on desktop, bottom sheet on mobile. Keys ←/→/Space/Home/End. Supports reduced motion.
- [x] Deep links `#event=<id>` (pulled forward from Session 7)
- **Done when:** pressing Play animates the exile from Ayodhya to Chitrakoot with cards ✅
- Post-session tweaks (user feedback):
  - Hexes enlarged from 12 to 18 world px (~35 km; grid 97×124 ≈ 12k tiles) so the map reads at a glance. Fog reveal radii scaled to 5/3.
  - Hills now come from **local prominence** (hex elevation minus its neighbourhood mean), not just absolute height, so the Aravalli, Vindhya, Satpura and Eastern Ghats show up.
  - Removed the sea labels (Arabian Sea, Bay of Bengal, Indian Ocean). Vindhya uses the normal range style.
  - Modern typography: self-hosted **Inter** (`@fontsource-variable/inter`, `src/fonts.ts`) for map labels, pins, tokens and UI, with lighter halos. Canvas text waits for `fontsReady()`.
  - Richer tile art: inset bevel per hex, twin-peak mountains with snow caps and shadow faces, layered shaded hill mounds, clusters of 7 two-tone trees, grass tufts, dunes, plains specks. Hill threshold lowered (prominence > 80 m).
  - Gotcha: never set `app.stage.eventMode = 'static'`. Pixi then resolves all descendants as stage hits and pins stop receiving taps. Empty-map clicks are detected with a DOM `pointerup` listener instead.
  - `?debug` exposes `window.__yatra` (app, camera, engine, content, popup) for automated tests.
- Testing note: CDP screenshot drivers must delete their temp Chrome profile on exit (~12 MB each). Leftover profiles filled the disk once.
- Testing note: headless `--screenshot` is unreliable with WebGL. Use a CDP driver that waits for `body[data-ready]` (the scratch `shot.mjs` pattern). Ready time is about 2 s even on software WebGL.

### Session 6: Content, part 2
- [x] Events 29–73 for the Aranya, Kishkindha, Sundara and Yuddha Kandas (source-cited, original paraphrase). Ravana, Hanuman and Sugriva tokens join. New locations: Mount Suvela (Rama's camp; Valmiki has Rama stay outside the city) and Talaimannar (Setu's end). New characters: Nala, Tara.
- [x] Special animations:
  - Hanuman's leap and all flights: tokens lift and grow mid-arc, trails are dashed, and arcs bow to the left of travel so round trips draw loops
  - Setu: `build` event effect lays a stone causeway progressively; a new `bridge` travel mode can cross shallow water but not deep ocean, so the army crosses along the real Adam's Bridge shoal
  - Sanjeevani: `carry` puts a herb mountain on Hanuman's token for the return flight
  - Pushpaka return: Lanka → Kishkindha → Prayaga → Nandigrama → Ayodhya
- [x] Pathfinding: ground routes may wade shallow tiles only next to the start or goal, so island landings like Rameswaram are reachable without cutting across bays
- **Done when:** the full story plays start to finish ✅ (stress-tested: jumped through all 73 events and played the Setu sequence with animation, no errors)
- Post-session additions (user requests):
  - **Illustrated character sprites** (user-generated with Nano Banana Pro from `art/character-prompts.md`; source `art/raw/sheet.jpg`). `tools/cut_sprites.py` keys out the magenta background with despill, finds the eight figures, and exports `public/sprites/<id>.png` at one shared scale (~215 KB total) plus `sprites.json`. `story/sprites.ts` loads them; figures are ~60 px on screen, stand on a disc in their trail colour, and parties are spaced by each figure's real width. Re-run the cutter after regenerating the art. **Current art: v2 sheet** (user's second generation, more detailed/realistic chibi style); v1 kept as `art/raw/sheet-v1.jpg`. The cutter measures the background magenta from the sheet border (v2's background is ≈ #DD17B1, not pure #FF00FF) and allows tighter row spacing. Characters without a sprite fall back to the vector dolls.
  - (Earlier) **Character figures** replace the lettered circles: original vector dolls in `story/dolls.ts` (Rama blue with bow, Sita in red sari and veil, Lakshmana with bow, Bharata with padukas, Vishvamitra with beard and staff, Hanuman with tail and mace, Sugriva crowned, Ravana with ten heads). Each stands on a disc in its trail colour; hovering shows the name. Drawn at 1.5× (~50 px on screen).
  - **Sparkles** (`fx/sparkles.ts`) for events marked `"magic": true` (22 events): a burst at the place, a trail behind magical travel, and a gentle aura while the event is shown. Off under reduced motion.
  - **Distances**: each journey on the card shows ≈ km (along the route on the ground, as the crow flies for flights and leaps), plus "Rama has travelled ≈ X km so far" (`geo.ts`).
  - **Terrain info**: click any tile for its terrain type, a description, elevation or depth, nearby range or region, nearest river, nearest story place and coordinates (`map/terrainInfo.ts`). The same popup is used for places.
  - **Discoverability**: + / − / fit zoom buttons, a hint banner that fades after the first interaction, hex outline on hover, pins grow and their labels turn gold on hover.
  - **Place photos**: a location can carry an `image` (openly licensed only, with credit, licence and source URLs, and any changes noted). It shows in the story card and the place popup (`ui/placeImage.ts`); the checker requires attribution fields and the file. First photo: the Jatayu sculpture at Jatayu Earth's Center, Kerala, captioned as one of the traditional sites (the map pin follows Valmiki, near Nashik). Images live in `public/images/`, resized to 720 px, about 60 KB each.
  - **Diwali epilogue** (event 74, `"celebrate": true`): after the coronation, "Lamps for the homecoming: Diwali". The text is clear that lamps for Rama's return are later tradition (Valmiki describes the city decorated) and that Diwali carries other stories too. 90 flickering diyas light up outward around Ayodhya (`fx/diyas.ts`, wall-clock timed) plus a sparkle aura. Events can now carry their own `image` (overrides the location photo); the card shows an attributed photo of Diwali on the Sarayu in Ayodhya, 2021 (Abhimanyu7793, CC BY-SA 4.0). The About credits include event photos automatically.
- Not included: Uttara Kanda (Sita's exile, Lava–Kusha). `vishala` and `valmiki_ashram` are defined but unused until then.

### Session 7: Timeline, explore mode and polish
- [x] Kanda-segmented timeline (`ui/timeline.ts`): one coloured segment per Kanda sized by its event count, white thumb, current Kanda named above. Click or drag to scrub (touch too), hover tooltip with the event title. ARIA slider.
- [x] Click a location to see a details popup (modern site, confidence, note, other traditions, its events with jump links); `ui/placePopup.ts`. Pulled forward.
- [x] **Card** toggle in the control bar hides or shows the story card, and the map re-centres. Pulled forward.
- [x] Character path filter: **Paths** menu (characters seen so far, with km) or tap a figure. Followed character's trail is bold, others are dimmed to 15%, other figures to 30%; camera frames the whole journey; banner "Following X · ≈ N km so far". `engine.follow()` / `tokens.setFocus()`.
- [x] **About** dialog (`ui/about.ts`, native `<dialog>`): how to use, sources and sarga-numbering caveat, on dating (order, not years), confidence legend, map data, **India boundary per Government of India depiction**, art, photo (auto-listed from `locations.json`) and software credits.
- [x] Mobile: two-row control bar (timeline + 40 px buttons); card, popups and banner sit above it via a `--controls-h` CSS variable kept in sync by ResizeObserver. Keyboard: ←/→/Space/Home/End, Esc closes menus and dialogs, arrow keys move within the Paths menu.
- [x] Deep links `#event=<id>` are read on load **and written** as you navigate (`history.replaceState`). Gotcha: StoryUI's first render must not touch the hash, or it erases the incoming link before `main.ts` reads it.

### Session 8: Ship
- [x] Performance check (Lighthouse; payload under 2 MB; 60fps on a mid-range phone) — baked static terrain with `cacheAsTexture`, reduced grid/bevel geometry; initial transfer 545 KiB, FCP 0.8s, CLS 0, accessibility 100
- [x] OG image and meta tags for social sharing — 1200×630 `public/og.png`, `public/favicon.svg`, `theme-color`, Open Graph and Twitter Card tags in `index.html`
- [x] Deploy to GitHub Pages (`varunsingh001/ramayana-atlas` via GitHub Actions → https://ramayanayatra.fyi)
- [ ] Turn on Cloudflare Web Analytics or GoatCounter
- [ ] Share (Reddit r/india, r/hinduism, r/IndiaSpeaks, HN "Show HN", X)

### Session 9+: Game layer
- [ ] Quiz mode
- [ ] Hanuman search mini-game
- [x] i18n (Hindi first) — lazy-loaded `public/data/hi.json` + English/Hindi toggle in topbar (`src/i18n/i18n.ts`)
- [x] Narration audio (Hindi & English) — lazy-loaded `public/audio/{en,hi}/*.mp3` generated via `tools/gen_audio.py`, synced with autoplay & language toggle (`src/audio/narrator.ts`)

---

## 7. Risks and decisions

- **Location disputes:** show confidence and notes; never assert as fact.
- **Religious sensitivity:** respectful tone, no caricature in sprites, cite sources, and add a "suggest a correction" link (a GitHub issue).
- **Art scope creep:** keep tiles flat and minimal; ship first.
- **Data licensing:** Natural Earth and ETOPO are public domain. Write story text in your own words; Valmiki is public domain, but modern translations are not, so don't copy them verbatim.

---

## 8. Resume checklist (start of each day)
1. Open `PLAN.md`, find the first unchecked session
2. `npm install && npm run dev`
3. If content changed: `python tools/validate_content.py`
4. Tick boxes as you finish and commit at the end of the session
