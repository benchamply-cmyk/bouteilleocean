import { channels, channelUrl, DRAWN, LOGOS, mapsUrl, NAMES, type Channel, type Maps, type Thing, type Where } from '../../core/canaux.ts';
import { tr } from '../../core/langue.ts';
import { h } from './dom.ts';

const touch = (): boolean => matchMedia('(pointer: coarse)').matches;
/** Plans n'existe que chez Apple. */
const apple = (): boolean => /iPhone|iPad|Macintosh/.test(navigator.userAgent);

function drawing(name: Channel | Maps | 'plus' | 'copier'): SVGElement {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path'), logo = LOGOS[name as Channel];
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  if (logo) svg.classList.add('logo');
  path.setAttribute('d', logo ?? DRAWN[name as keyof typeof DRAWN]);
  svg.append(path);
  return svg;
}
const tile = (name: Channel | Maps, href: string, onclick?: () => void) =>
  h('a.canal', { href, target: href.startsWith('https:') ? '_blank' : undefined, rel: 'noopener', onclick }, drawing(name), h('span', {}, NAMES[name]));

/** Feuille de partage, en bas de l'écran. « Plus d'apps » ouvre celle du téléphone, qui montre les apps installées. */
export function openShare(t: Thing): void {
  const where: Where = touch() ? 'telephone' : 'ordinateur', note = h('p.doux', { role: 'status' });
  const say = (text: string) => { note.textContent = text; };
  const copy = h('button.canal', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(t.url); say(tr('Lien copié')); } catch { say(t.url); } } }, drawing('copier'), h('span', {}, tr('Copier le lien')));
  const more = 'share' in navigator ? h('button.canal', { type: 'button', onclick: () => void navigator.share({ title: t.title, text: t.intro, url: t.url }).then(() => sheet.close()).catch(() => {}) }, drawing('plus'), h('span', {}, tr('Plus d\'apps'))) : null;
  const sheet = h('dialog.feuille-partage', { 'aria-label': tr('Partager'), onclick: (e: Event) => { if (e.target === sheet) sheet.close(); }, onclose: () => sheet.remove() },
    h('div', {}, h('h2', {}, tr('Partager')),
      h('div.canaux', {}, ...channels(t, where).map((c) => tile(c, channelUrl(c, t, where), c === 'instagram' ? () => {
        void navigator.clipboard?.writeText(t.message).catch(() => {});
        say(tr('Message copié. Colle-le dans Instagram, qui ne laisse pas une autre app le préparer.'));
      } : undefined)), copy, more),
      note,
      t.spot ? h('div', {}, h('h3', {}, tr('Voir l\'endroit')), h('div.canaux', {}, tile('maps', mapsUrl('maps', t.spot)), apple() ? tile('plans', mapsUrl('plans', t.spot)) : null)) : null,
      h('button.contour', { type: 'button', onclick: () => sheet.close() }, tr('Fermer'))));
  document.body.append(sheet);
  sheet.showModal();
}
export const shareButton = (t: () => Thing, label = tr('Partager'), tag: 'button.contour' | 'button.bouton' = 'button.contour'): HTMLButtonElement =>
  h(tag, { type: 'button', onclick: () => openShare(t()) }, label);
