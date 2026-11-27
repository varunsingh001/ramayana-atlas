import type { PlaceImage } from '../story/content.ts';
import { ui } from '../i18n/i18n.ts';

/** <figure> with the photo, caption and licence attribution (TASL: title/author/source/licence). */
export function placeFigure(img: PlaceImage): HTMLElement {
  const fig = document.createElement('figure');
  fig.className = 'place-img';
  const im = document.createElement('img');
  im.src = `${import.meta.env.BASE_URL}${img.src}`;
  im.alt = img.alt;
  im.width = img.width;
  im.height = img.height;
  im.loading = 'lazy';
  im.decoding = 'async';
  const cap = document.createElement('figcaption');
  cap.append(document.createTextNode(img.caption + ' '));
  const credit = document.createElement('span');
  credit.className = 'credit';
  credit.append(document.createTextNode(`${img.credit}, `));
  credit.append(link(img.license, img.licenseUrl), document.createTextNode(', via '), link(ui().wikimediaCommons, img.sourceUrl));
  if (img.changes) credit.append(document.createTextNode(` (${img.changes})`));
  cap.append(credit);
  fig.append(im, cap);
  return fig;
}

function link(text: string, href: string): HTMLAnchorElement {
  const a = document.createElement('a');
  a.textContent = text;
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
