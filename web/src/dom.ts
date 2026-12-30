import { ICONS, measure, POSTERS, posterOf, titleSize } from '../../core/affiche.ts';
import { LOCALE } from '../../core/langue.ts';

type Child = Node | string | null | false | undefined;
type Props = Record<string, unknown>;

type Tag<K extends string> = K extends `${infer T}.${string}` ? Tag<T> : K extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[K] : HTMLElement;

/** Crée un élément : h('button.rouge', { onclick }, 'Texte'). Le texte n'est jamais interprété comme du HTML. */
export function h<K extends string>(tag: K, props: Props = {}, ...children: Child[]): Tag<K> {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  el.classList.add(...classes);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k in el && !k.startsWith('aria')) (el as unknown as Props)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
  // Titre d'affiche : son corps suit la largeur du bloc, et ses mots restent entiers (style.css).
  if (/^h[1-3]$/.test(name)) { const { word, shrink } = measure(el.textContent!); el.style.setProperty('--mot', word.toFixed(2)); el.style.setProperty('--serre', shrink.toFixed(2)); }
  return el as never;
}

/** Icône tracée d’un trait, la même que dans l’app. Dans le menu, elle ne se montre que sur téléphone (style.css). */
export function menuIcon(name: keyof typeof ICONS): SVGElement {
  const make = (tag: string, props: Record<string, string | number>) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) el.setAttribute(k, String(v)); return el; };
  const { path, ring } = ICONS[name], svg = make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }) as SVGElement;
  svg.append(make('path', { d: path }));
  if (ring) svg.append(make('circle', { cx: 12, cy: ring[0], r: ring[1] }));
  return svg;
}

/** La bouteille, en image de synthèse. `droite` : debout. `pose` : penchée, pour l'envoi. */
export const bottle = (kind: 'droite' | 'pose', cls = ''): HTMLImageElement => h(`img${cls}`, { src: `/images/${kind}.webp`, alt: '' }) as HTMLImageElement;

/** Affichette d'une bouteille, avec son nom en grand si on le donne. `own` : nom écrit par un membre. */
export function poster(b: { id: string }, tag = 'span.affichette', name = '', own = false): HTMLElement {
  const p = POSTERS[posterOf(b.id)], el = h(p.photo ? `${tag}.${p.photo}` : tag, name ? {} : { 'aria-hidden': 'true' }), pic = bottle('droite');
  if (p.photo) el.style.backgroundPositionX = `${p.at * 100}%`; else el.style.backgroundColor = p.color;
  pic.style.rotate = `${p.tilt}deg`;
  if (name) { const s = h(own ? 'strong.ecrit' : 'strong', {}, name); s.style.color = p.ink; s.style.setProperty('--corps', String(titleSize(name, 900, 230) / 10)); el.append(s); pic.style.top = '72%'; pic.style.height = '50%'; }
  el.append(pic);
  return el;
}

/** Texte écrit par un membre, dans sa propre typographie ; à défaut, le texte de l'app dans la sienne. */
export const said = <K extends string>(tag: K, text: string | undefined, or = ''): Tag<K> => h((text ? `${tag}.ecrit` : tag) as K, {}, text || or);

export const day = (iso: string): string => new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

/** Bouton qui demande une confirmation dans la page, au second appui. */
export function sureButton(label: string, sure: string, act: () => Promise<unknown>): HTMLButtonElement {
  const b = h('button.lien', { type: 'button', onclick: async () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = sure; b.classList.add('danger'); return; }
    b.disabled = true;
    await act();
  } }, label);
  return b;
}

/** Remplace le contenu d'un élément en ignorant les morceaux absents. */
export function fill(el: HTMLElement, ...children: Child[]): void {
  el.replaceChildren(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
}

/** Donne un texte à enregistrer comme fichier. */
export function download(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
