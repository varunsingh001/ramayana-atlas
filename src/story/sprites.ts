import { Assets, type Texture } from 'pixi.js';

/**
 * Character sprites cut by tools/cut_sprites.py (public/sprites/<id>.png + sprites.json).
 * Missing sprites are fine: those characters fall back to the vector figures in dolls.ts.
 */
const SPRITE_VER = 2;

export async function loadSprites(): Promise<Map<string, Texture>> {
  const base = `${import.meta.env.BASE_URL}sprites/`;
  const out = new Map<string, Texture>();
  try {
    const res = await fetch(`${base}sprites.json?v=${SPRITE_VER}`);
    if (!res.ok) return out;
    const meta = (await res.json()) as Record<string, { w: number; h: number }>;
    await Promise.all(Object.keys(meta).map(async id => {
      try {
        // mipmaps keep the figures smooth when drawn much smaller than the source
        const tex = await Assets.load<Texture>({ src: `${base}${id}.png?v=${SPRITE_VER}`, data: { autoGenerateMipmaps: true } });
        out.set(id, tex);
      } catch (e) {
        console.warn(`sprite ${id} failed to load; using vector figure`, e);
      }
    }));
  } catch (e) {
    console.warn('sprites unavailable; using vector figures', e);
  }
  return out;
}
