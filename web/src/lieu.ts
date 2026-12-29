import { formatPos, googleDirectionsUrl, plusCode, type Point } from '../../core/geo.ts';
import type { Place, Spot } from './api.ts';
import { h } from './dom.ts';
import { tr } from '../../core/langue.ts';

export const placeLine = (b: Pick<Spot, 'spot' | 'city'>): HTMLElement | null => {
  const text = [b.spot, b.city].filter(Boolean).join(', ');
  return text ? h('p.lieu', {}, text) : null;
};

/** Bouton qui copie un texte et le dit. */
function copyButton(label: string, text: string): HTMLButtonElement {
  const b = h('button.lien', { type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = tr('Copié'); setTimeout(() => { b.textContent = label; }, 2000); } catch { /* le texte reste à l'écran */ }
  } }, label);
  return b;
}

/** Fiche du lieu : photo, nom, ville, coordonnées et code plus. Une zone n'a ni coordonnées ni code, qui passeraient pour le vrai point. */
export function placeSheet(b: Spot & Point & { place?: Place }): HTMLElement | null {
  const photo = b.cover ? h('img.photo-lieu', { src: b.cover, alt: tr('Photo du lieu'), loading: 'lazy', onerror: () => photo!.remove() }) : null, line = placeLine(b);
  const exact = (b.place ?? 'exacte') === 'exacte', code = exact ? plusCode(b) : '';
  if (!photo && !line && !exact) return null;
  return h('section.fiche-lieu', {}, photo, line,
    exact ? h('p.doux', {}, formatPos(b)) : null,
    exact ? h('p.doux', {}, tr`Code plus : ${code} `, copyButton(tr('Copier'), code)) : null);
}

/** Itinéraire dans Google Maps. `name` : dans une liste, un lecteur d'écran dit de quelle bouteille il s'agit. */
export const directions = (b: Point & { place: Place }, name?: string): HTMLElement => {
  const label = b.place === 'exacte' ? tr('Itinéraire') : tr('Itinéraire vers la zone');
  return h('a.contour', { href: googleDirectionsUrl(b), target: '_blank', rel: 'noopener', 'aria-label': name ? `${label} : ${name}` : null }, label);
};

/** Feuille de partage du téléphone, ou lien copié sur un ordinateur qui n'en a pas. */
export function shareButton(title: string, url: string): HTMLButtonElement {
  const b = h('button.contour', { type: 'button', onclick: async () => {
    if ('share' in navigator) return void navigator.share({ title, url }).catch(() => {});
    try { await (navigator as Navigator).clipboard.writeText(url); b.textContent = tr('Lien copié'); } catch { b.textContent = url; }
  } }, tr('Partager'));
  return b;
}
