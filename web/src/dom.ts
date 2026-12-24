import { motifOf, stampSvg } from '../../core/timbres.ts';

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
  return el as never;
}

/** Dessin fait par nos propres modules, jamais avec un texte saisi. */
export function art(tag: string, svg: string): HTMLElement {
  const el = h(tag, { 'aria-hidden': 'true' });
  el.innerHTML = svg;
  return el;
}
/** Timbre d'une bouteille. Une fois jetée, elle flotte dedans. */
export const stampOf = (b: { id: string; title?: string }, tag = 'span.timbre', thrown = true): HTMLElement => art(tag, stampSvg(motifOf(b.id, b.title), thrown));

export const day = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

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
