# Agent handoff: Ramayana Yatra

Read this first, then `PLAN.md` (the session checklist and decision log). Sessions 1–7 are done; **Session 8 (Ship)** is next.

## What this is
A static, browser-only, Civ-style hex map of India + Sri Lanka that tells the Valmiki Ramayana as an animated journey: 73 events across six Kandas plus a Diwali epilogue (event 74, flagged as later tradition), character sprites that travel along routes, fog of war, a Kanda timeline, place and terrain popups, follow-a-character paths, and an About dialog. No backend. It deploys as static files to a CDN.

## Stack and layout
- Vite 6 + TypeScript (strict) + PixiJS 8, self-hosted Inter font. Entry `index.html` → `src/main.ts`.
- `src/hex.ts` grid math · `src/map/*` terrain, labels, fog, borders · `src/story/*` content, engine, tokens, sprites · `src/ui/*` card, timeline, popups, About · `src/fx/sparkles.ts`.
- Data (static JSON): `public/data/{map,labels,locations,characters,events}.json`. Sprites: `public/sprites/`. Photos: `public/images/`.
- Offline tools: `tools/build_map.py` (needs `tools/fetch_data.sh` raw GIS data, gitignored), `tools/cut_sprites.py` (cuts `art/raw/sheet.jpg` into sprites), `tools/validate_content.ts`, `tools/check_routes.ts`, `tools/check_hex.ts`, `tools/shot.mjs` (headless-Chrome screenshot/interaction driver).

## Commands
```bash
npm install
npm run dev              # local dev server
npm run build            # tsc + vite build → dist/
npx vite preview --port 4173
npm run check:hex        # grid math tests      (Node ≥ 22.6 with type stripping; dev uses Node 26)
npm run check:content    # schema/refs/token replay/image attribution
npm run check:routes     # every journey reachable, no big detours
uv run tools/build_map.py      # only if map geometry changes (fetch_data.sh first)
uv run tools/cut_sprites.py    # only if character art changes
```
Screenshot/interaction test (Chrome must be installed; macOS path is hard-coded in `tools/shot.mjs`):
```bash
SCRATCH=/tmp node tools/shot.mjs "http://localhost:4173/?debug#event=the-leap" /tmp/out.png 1280 860 "wait:1500"
```
`?debug` exposes `window.__yatra` (app, camera, engine, content, popup, sparkles). The page sets `body[data-ready="1"]` when loaded.

## Owner's requirements (do not regress)
- **India's boundary must follow the Government of India depiction** (all of J&K/Ladakh incl. Aksai Chin and Gilgit-Baltistan, and Arunachal), drawn as a solid, slightly translucent saffron line. `build_map.py` fails if the boundary loses any of those areas. Neighbouring countries' borders are thin grey lines; lands north of India are greyed out.
- Clean, modern, uncluttered look: minimal labels, Inter typography, big readable hexes. Ask before adding new label categories.
- Respectful treatment of a sacred text. Story text is original paraphrase (never paste modern translations). Dates are shown as order of events, not years. Places carry confidence levels and alternative traditions.
- Images must be openly licensed and attributed (the checker enforces this). Character art is the owner's AI-generated sheet (`art/raw/sheet.jpg`).

## Gotchas learned the hard way
- Never set `app.stage.eventMode = 'static'`: Pixi then treats every descendant as a stage hit and pins stop receiving taps. Empty-map clicks use a DOM `pointerup` listener.
- `StoryUI`'s first render must not rewrite `location.hash`, or it erases the incoming `#event=` link before `main.ts` reads it.
- Pixi font weights must be multiples of 100 (`'650'` is a type error).
- Don't name a Container method `emit` (it collides with Pixi's EventEmitter).
- Headless Chrome `--screenshot` is unreliable with WebGL; use `tools/shot.mjs` (waits for `data-ready`). It deletes its temp Chrome profile on exit. Leftover profiles once filled the disk.
- The ground pathfinder may wade shallow tiles only next to the start or goal (keeps Rameswaram reachable without bay-cutting).

## Session 8: Ship (next)
1. **Repo**: there is **no git remote yet**. The owner creates a GitHub repo, then `git remote add origin … && git push -u origin main` (local branch is `main`). Do not commit `tools/raw/` (gitignored).
2. **Performance**: `npm run build`; check the payload (currently JS ≈ 123 KB gzip, map.json ≈ 275 KB, sprites ≈ 245 KB, fonts, one photo). Target total < 2 MB and a fast first paint. Run Lighthouse on `vite preview`. Consider `cacheAsTexture` for the terrain layer if mobile frame rate is poor.
3. **Social sharing**: add Open Graph and Twitter meta tags in `index.html` (title, description, `og:image` 1200×630). Make the OG image from a real screenshot (e.g. the Setu or the herb-mountain scene) via `tools/shot.mjs`, saved to `public/og.png`. Also add a favicon and `theme-color`.
4. **Deploy to Cloudflare Pages**: connect the GitHub repo; build command `npm run build`, output dir `dist`, env `NODE_VERSION=22`. Everything is static; no functions needed. (`vite.config` base is `/`, fine for a root domain.) Optionally add `public/_headers` with long-cache headers for `/assets/*` and `/sprites/*`.
5. **Analytics**: enable Cloudflare Web Analytics (cookie-free; shows countries and referrers), or GoatCounter.
6. **Before announcing**: the owner should spot-check the Valmiki sarga citations in `events.json` against a reference edition (numbering differs between editions; About explains this). Add a "suggest a correction" link (GitHub issues) to the About dialog once the repo URL exists.
7. Tick the boxes in `PLAN.md` and commit.

Open art follow-ups (optional): regenerate **Bharata** holding the padukas, and make **Sugriva** visually distinct from Hanuman (`art/character-prompts.md`, Prompt 2).
