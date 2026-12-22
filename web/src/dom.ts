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

export function bottleArt(): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="bouteille" viewBox="0 0 220 150" aria-hidden="true">
    <g class="flotte"><g transform="rotate(-68 110 75)">
      <path d="M99 6h22v30c0 9 20 13 20 34v58a13 13 0 0 1-13 13H92a13 13 0 0 1-13-13V70c0-21 20-25 20-34z" fill="#DDEBE6" stroke="#2F5D62" stroke-width="3"/>
      <rect x="93" y="70" width="34" height="58" rx="5" fill="#FBF3E2" stroke="#C9A76B" stroke-width="2"/>
      <path d="M99 82h22M99 91h22M99 100h15" stroke="#A9906A" stroke-width="2"/><rect x="91" y="110" width="38" height="6" fill="#B50D12"/>
      <rect x="97" y="-6" width="26" height="18" rx="3" fill="#D3A46A"/><path d="M87 72v50" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    </g></g>
    <path d="M0 108q18-13 37 0t37 0 37 0 37 0 37 0 37 0v42H0z" fill="#8FB9BF"/><path d="M-18 122q18-11 37 0t37 0 37 0 37 0 37 0 37 0 37 0v28H-18z" fill="#4F8790"/></svg>`;
  return t.content.firstChild as SVGSVGElement;
}

export const day = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Remplace le contenu d'un élément en ignorant les morceaux absents. */
export function fill(el: HTMLElement, ...children: Child[]): void {
  el.replaceChildren(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
}
