// Self-hosted Inter (bundled by Vite; no third-party font request).
import '@fontsource-variable/inter';

export const FONT = '"Inter Variable", Inter, "Noto Sans Devanagari", "Kohinoor Devanagari", "Devanagari Sangam MN", "Nirmala UI", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Wait for Inter so canvas text (Pixi) renders with it; falls back after 3 s. */
export async function fontsReady(): Promise<void> {
  const load = Promise.all([
    document.fonts.load(`500 16px "Inter Variable"`),
    document.fonts.load(`700 16px "Inter Variable"`),
  ]);
  await Promise.race([load, new Promise(r => setTimeout(r, 3000))]).catch(() => undefined);
}
