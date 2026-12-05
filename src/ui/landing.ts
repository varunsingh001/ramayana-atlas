import { getLang, onLangChange, ui } from '../i18n/i18n.ts';
import { lonLatToPixel } from '../hex.ts';
import { reducedMotion, wait } from '../anim.ts';
import type { Camera } from '../camera.ts';
import type { StoryEngine } from '../story/engine.ts';
import { publicOrigin, shareHref, type ShareTarget } from './share.ts';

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
 * panel. Returns an `open()` handle so the Home button can bring the landing screen back anytime.
 */
export function setupLanding(engine: StoryEngine, camera: Camera, onBegin: () => void, startOpen = true): { reopen(): void } {
  const root = document.getElementById('landing');
  const html = document.documentElement;
  if (!root) return { reopen: () => {} };

  const begin = document.getElementById('landing-begin') as HTMLButtonElement;
  const explore = document.getElementById('landing-explore') as HTMLButtonElement;
  const lang = document.getElementById('landing-lang') as HTMLButtonElement;
  const content = root.querySelector('.landing-content') as HTMLElement;
  const shareBox = root.querySelector('.landing-share') as HTMLElement | null;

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
    if (shareBox) {
      shareBox.setAttribute('aria-label', u.shareLabel);
      const lbl = shareBox.querySelector('.share-label');
      if (lbl) lbl.textContent = u.shareLabel;
      const url = `${publicOrigin()}${getLang() === 'hi' ? '/hi/' : '/'}`;
      const text = `${u.docTitle} — ${u.landingTagline}`;
      const map: [ShareTarget, string][] = [['whatsapp', u.shareWhatsApp], ['facebook', u.shareFacebook], ['x', u.shareX]];
      for (const [target, aria] of map) {
        const a = shareBox.querySelector(`.share-${target}`) as HTMLAnchorElement | null;
        if (!a) continue;
        a.href = shareHref(target, url, text);
        a.setAttribute('aria-label', aria);
        a.title = aria;
      }
    }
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

  let open = false;
  let tourGen = 0;
  const tour = async (g: number) => {
    camera.stop();
    const [x0, y0, x1, y1] = rect(0);
    await camera.flyToRect(x0, y0, x1, y1, 0, 0.05, 3);
    if (reducedMotion || g !== tourGen) return;
    await wait(3500); // hold on the whole journey first
    for (let k = 1; open && g === tourGen; k = (k + 1) % TOUR.length) {
      const [a, b, c, d] = rect(k);
      await camera.flyToRect(a, b, c, d, LEG_MS, 0.05, 3);
      if (open && g === tourGen) await wait(k === 0 ? 3500 : 1500);
    }
  };

  const onResize = () => { if (open) lockInsets(); };
  window.addEventListener('resize', onResize);

  const show = () => {
    open = true;
    tourGen++;
    engine.pause();
    html.classList.remove('no-landing');
    html.classList.add('landing-open', 'landing-live');
    root.hidden = false;
    root.classList.remove('closing');
    render();
    engine.showOverview();
    lockInsets();
    void tour(tourGen);
    begin.disabled = explore.disabled = false;
    begin.focus({ preventScroll: true });
  };

  const close = (): void => {
    if (!open) return;
    open = false;
    tourGen++;
    camera.stop();
    camera.lockedInsets = null;
    html.classList.remove('landing-open');
    root.classList.add('closing');
    const done = () => { if (!open) root.hidden = true; };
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

  if (startOpen) show();
  return { reopen: show };
}
