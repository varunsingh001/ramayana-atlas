import { getLang, onLangChange, ui } from '../i18n/i18n.ts';
import { lonLatToPixel } from '../hex.ts';
import { reducedMotion, wait } from '../anim.ts';
import type { Camera } from '../camera.ts';
import type { StoryEngine } from '../story/engine.ts';

/** Regions the landing camera drifts through: the whole journey (full India incl. J&K/Ladakh + Lanka), then its chapters north → south. */
const TOUR: [number, number, number, number][] = [ // [lonW, latS, lonE, latN]
  [68.0, 5.4, 97.4, 37.8],  // full India (incl. J&K/Ladakh & Arunachal) + Lanka
  [79.2, 23.8, 87.2, 28.2], // Ayodhya, Mithila, the Ganga, Chitrakoot
  [72.6, 17.0, 83.5, 25.8], // Dandakaranya, Panchavati
  [72.8, 13.6, 79.8, 21.2], // Kishkindha, the road south
  [76.6, 5.8, 82.6, 10.6],  // the Setu and Lanka
];
const LEG_MS = 7500;

/**
 * Full-screen landing: the live map (every journey of the epic drawn as trails) drifts behind a text
 * panel. The static HTML (title, poster image) paints before the map loads; the poster fades out once
 * the live map is ready. Deep links (stop pages, #event=, #@) skip it via an inline script.
 */
export function setupLanding(engine: StoryEngine, camera: Camera, onBegin: () => void): void {
  const root = document.getElementById('landing');
  if (!root || root.hidden || document.documentElement.classList.contains('no-landing')) return;
  const html = document.documentElement;
  const begin = document.getElementById('landing-begin') as HTMLButtonElement;
  const explore = document.getElementById('landing-explore') as HTMLButtonElement;
  const lang = document.getElementById('landing-lang') as HTMLButtonElement;
  const content = root.querySelector('.landing-content') as HTMLElement;

  const render = () => {
    const u = ui();
    document.getElementById('landing-title')!.textContent = u.appTitle;
    document.getElementById('landing-tagline')!.textContent = u.landingTagline;
    document.getElementById('landing-sub')!.textContent = u.landingSub;
    document.getElementById('landing-stats')!.textContent = u.landingStats;
    begin.textContent = u.beginBtn;
    const stops = document.getElementById('landing-stops') as HTMLAnchorElement;
    stops.textContent = u.allStopsBtn;
    stops.href = `${import.meta.env.BASE_URL}${getLang() === 'hi' ? 'hi/' : ''}stops/`;
    explore.textContent = u.exploreBtn;
    lang.textContent = u.langSwitchBtn;
    lang.setAttribute('aria-label', u.langSwitchLabel);
  };

  // The map sits beside the text panel (desktop: to its right; portrait phones: below it).
  const lockInsets = () => {
    const r = content.getBoundingClientRect();
    const stacked = window.matchMedia('(max-width: 760px), (orientation: portrait)').matches;
    camera.lockedInsets = stacked
      ? { top: Math.round(r.bottom + 8), right: 0, bottom: 0, left: 0 }
      : { top: 12, right: 12, bottom: 12, left: Math.round(r.right * 0.65) }; // map frames full India beside the dark panel
  };
  const rect = (k: number) => {
    const [w, s, e, n] = TOUR[k];
    const a = lonLatToPixel(w, n), b = lonLatToPixel(e, s);
    return [a.x, a.y, b.x, b.y] as const;
  };

  let open = true;
  const tour = async () => {
    camera.stop();
    const [x0, y0, x1, y1] = rect(0);
    await camera.flyToRect(x0, y0, x1, y1, 0, 0.05, 3);
    if (reducedMotion) return;
    await wait(3500); // hold on the whole journey first
    for (let k = 1; open; k = (k + 1) % TOUR.length) {
      const [a, b, c, d] = rect(k);
      await camera.flyToRect(a, b, c, d, LEG_MS, 0.05, 3);
      if (open) await wait(k === 0 ? 3500 : 1500);
    }
  };

  engine.showOverview();
  lockInsets();
  void tour();
  const onResize = () => { if (open) lockInsets(); };
  window.addEventListener('resize', onResize);
  html.classList.add('landing-live'); // fades the poster out, revealing the live map

  const close = (): void => {
    if (!open) return;
    open = false;
    camera.stop();
    camera.lockedInsets = null;
    window.removeEventListener('resize', onResize);
    html.classList.remove('landing-open');
    root.classList.add('closing');
    const done = () => { root.hidden = true; };
    root.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 800);
    document.getElementById('btn-play')?.focus({ preventScroll: true });
  };

  // While open, keep story shortcuts (Space, arrows) from acting on the map underneath.
  window.addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') { close(); void engine.goTo(-1, false); return; }
    if (e.target instanceof HTMLButtonElement && e.target.closest('#landing')) { e.stopImmediatePropagation(); return; }
    if ([' ', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  begin.onclick = () => { close(); onBegin(); };
  explore.onclick = () => { close(); void engine.goTo(-1, false); };
  lang.onclick = () => document.getElementById('btn-lang')?.click();
  onLangChange(() => { render(); if (open) lockInsets(); });
  render();
  begin.disabled = explore.disabled = false;
  begin.focus({ preventScroll: true });
}
