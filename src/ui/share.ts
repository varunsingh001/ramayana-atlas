import { ui } from '../i18n/i18n.ts';

export type ShareTarget = 'whatsapp' | 'facebook' | 'x';

const CANONICAL_ORIGIN = 'https://ramayanayatra.fyi';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICON_PATH: Record<ShareTarget, string> = {
  whatsapp: 'M12.04 2a9.94 9.94 0 0 0-8.44 15.17L2.5 21.5l4.46-1.08A9.95 9.95 0 1 0 12.04 2Zm5.79 14.08c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.8-4.18-4.94-4.37-.14-.19-1.18-1.57-1.18-3s.75-2.12 1.01-2.41c.27-.29.58-.36.78-.36h.56c.18 0 .42-.07.66.5.24.58.83 2.02.9 2.17.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.75 1.24 1.61 2.01 1.1.98 2.04 1.29 2.33 1.43.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38Z',
  facebook: 'M13.5 21v-8.2h2.75l.41-3.2H13.5V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14c-.29-.04-1.3-.13-2.48-.13-2.45 0-4.13 1.5-4.13 4.25V9.6H7.4v3.2h2.78V21h3.32Z',
  x: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z',
};

export function publicOrigin(): string {
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? CANONICAL_ORIGIN : location.origin;
}

export function shareHref(target: ShareTarget, url: string, text: string): string {
  if (target === 'whatsapp') return `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  if (target === 'facebook') return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}

export function makeShareRow(url: string, text: string, cls = 'share-row'): HTMLElement {
  const u = ui();
  const row = document.createElement('div');
  row.className = cls;
  const lbl = document.createElement('span');
  lbl.className = 'share-label';
  lbl.textContent = u.shareLabel;
  row.append(lbl);

  const items: [ShareTarget, string, string][] = [
    ['whatsapp', 'WhatsApp', u.shareWhatsApp],
    ['facebook', 'Facebook', u.shareFacebook],
    ['x', 'X', u.shareX],
  ];
  for (const [target, name, aria] of items) {
    const a = document.createElement('a');
    a.className = `share-btn share-${target}`;
    a.href = shareHref(target, url, text);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', aria);
    a.title = aria;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', ICON_PATH[target]);
    svg.append(path);
    a.append(svg);

    const span = document.createElement('span');
    span.textContent = name;
    a.append(span);
    row.append(a);
  }
  return row;
}
