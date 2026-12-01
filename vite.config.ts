import { execFileSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';

/**
 * In `npm run dev`, serve the stops directory (/stops/, /hi/stops/) the same way the production build
 * generates it (tools/build_seo.ts). Without this the dev server falls back to the map app, which made
 * the "Browse all 74 stops" link look broken locally.
 */
function devStopsPages(): Plugin {
  return {
    name: 'dev-stops-pages',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const m = /^\/(hi\/)?stops\/?$/.exec(path);
        if (!m) return next();
        try {
          const html = execFileSync(process.execPath, ['tools/build_seo.ts', '--print-stops', m[1] ? 'hi' : 'en'], { encoding: 'utf8' });
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch (e) {
          next(e as Error);
        }
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [devStopsPages()],
});
