import { onLangChange, ui } from '../i18n/i18n.ts';

/**
 * Full-screen landing hero (static HTML in index.html, so the image paints before the map loads).
 * Buttons are disabled until the map is ready; "Begin" starts the story, "Explore" reveals the map.
 * Deep links (stop pages, #event=, #@) skip it via an inline script that sets html.no-landing.
 */
export function setupLanding(onBegin: () => void): void {
  const root = document.getElementById('landing');
  if (!root || root.hidden || document.documentElement.classList.contains('no-landing')) return;
  const begin = document.getElementById('landing-begin') as HTMLButtonElement;
  const explore = document.getElementById('landing-explore') as HTMLButtonElement;
  const lang = document.getElementById('landing-lang') as HTMLButtonElement;

  const render = () => {
    const u = ui();
    document.getElementById('landing-title')!.textContent = u.appTitle;
    document.getElementById('landing-tagline')!.textContent = u.landingTagline;
    document.getElementById('landing-sub')!.textContent = u.landingSub;
    (document.getElementById('landing-img') as HTMLImageElement).alt = u.landingImgAlt;
    begin.textContent = u.beginBtn;
    explore.textContent = u.exploreBtn;
    lang.textContent = u.langSwitchBtn;
    lang.setAttribute('aria-label', u.langSwitchLabel);
  };

  let open = true;
  const close = (): void => {
    if (!open) return;
    open = false;
    root.classList.add('closing');
    const done = () => { root.hidden = true; };
    root.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 800); // reduced motion / no transition
    document.getElementById('btn-play')?.focus({ preventScroll: true });
  };

  // While open, keep story shortcuts (Space, arrows) from acting on the map underneath.
  window.addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') { close(); return; }
    if ([' ', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) && !(e.target instanceof HTMLButtonElement)) {
      e.stopImmediatePropagation();
      e.preventDefault();
    } else if (e.target instanceof HTMLButtonElement && e.target.closest('#landing')) {
      e.stopImmediatePropagation(); // let the button act natively, but not the story shortcuts
    }
  }, true);

  begin.onclick = () => { close(); onBegin(); };
  explore.onclick = close;
  lang.onclick = () => document.getElementById('btn-lang')?.click();
  onLangChange(render);
  render();
  begin.disabled = explore.disabled = false;
  begin.focus({ preventScroll: true });
}
