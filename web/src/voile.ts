import type { Draft, Kind, Part } from './api.ts';
import { fill, h, said } from './dom.ts';
import { closedText, elements, paragraphs, PREVIEW_MAX, show, touch, words } from '../../core/voile.ts';
import { tr } from '../../core/langue.ts';

/** Texte d'une bouteille fermée : les passages visibles, et la place de ceux qui sont cachés. */
export const closedLines = (parts: Part[]): HTMLElement => h('p.indice', {}, ...parts.map((p) => (p.hidden ? h('span.voile', {}, tr('caché')) : h('span.ecrit', {}, p.text))));

/** Une case par élément, cochée pour le cacher jusqu'à l'ouverture. `d` est modifié, puis `changed` est appelé. */
export function veilBox(d: Draft, about: () => { name: string; cover: boolean; files: { id: string; kind: Kind }[] }, changed: () => void): { el: HTMLElement; draw: () => void } {
  const list = h('div.voiles'), card = h('div.apercu-carte.nuit');
  const lead = h('textarea', { value: d.preview, maxLength: PREVIEW_MAX, rows: 2, placeholder: tr('Un indice, le début de l\'histoire…'), oninput: () => { d.preview = lead.value; changed(); } });
  const leadBox = h('label.champ', {}, tr('Une accroche à lire avant de l\'ouvrir (facultatif)'), lead);
  const put = (more: Partial<Draft>) => { Object.assign(d, more); lead.value = d.preview; changed(); };
  const box = (key: string, name: string, hidden: boolean, locked: boolean, set: (hide: boolean) => void) =>
    h('label.oeil', {}, h('input', { type: 'checkbox', checked: hidden, disabled: locked, 'data-cle': key, 'aria-label': tr`Cacher : ${name}`, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), tr('Cacher'));
  let painted = '';
  const draw = () => {
    const { name, cover, files } = about(), all = elements(d, { name, cover, files }), text = paragraphs(d);
    leadBox.hidden = text.some((p) => p.seen > 0);
    const parts = d.shown.includes('body') ? d.parts! : closedText({ body: '', preview: d.preview, parts: d.parts }), seen = all.filter((e) => e.shown), get = (k: string) => seen.find((e) => e.key === k)?.text;
    const open = seen.filter((e) => !['title', 'from', 'spot', 'city'].includes(e.key));
    fill(card, said('strong', get('title'), tr('Bouteille n° …')), get('spot') || get('city') ? h('p.lieu.ecrit', {}, [get('spot'), get('city')].filter(Boolean).join(', ')) : null, get('from') ? h('small', {}, tr`Par ${get('from')!}`) : null,
      parts.length ? closedLines(parts) : h('p', {}, tr('Aucun aperçu')), open.length ? h('p', {}, open.map((e) => e.label).join(', ')) : null);
    // Taper une accroche ne refait pas la liste.
    const now = JSON.stringify([d.parts, all]);
    if (now === painted) return;
    painted = now;
    const focus = (list.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.cle) || '';
    fill(list, ...text.map((p, i) => h(p.seen ? 'div.element' : 'div.element.cache', {},
      h('p.passage.ecrit', {}, ...words(p.text).map((w) => h(w.at + w.text.trimEnd().length <= p.seen ? 'span' : 'mark', { onclick: () => put(show(d, p, touch(p, w))) }, w.text.trimEnd(), ' '))),
      box(`p${i}`, tr`paragraphe ${i + 1}`, !p.seen, false, (hide) => put(show(d, p, hide ? 0 : p.text.length))))),
    ...all.map((e) => h(e.shown ? 'div.element' : 'div.element.cache', {}, h('p', {}, h('small', {}, e.label), e.text ? h('mark.ecrit', {}, e.text) : null, e.locked ? h('small', {}, tr('La carte montre une zone : il reste caché.')) : null),
      box(e.key, e.label, !e.shown, e.locked, (hide) => put(e.set(!hide))))));
    if (focus) list.querySelector<HTMLElement>(`[data-cle="${focus}"]`)?.focus({ preventScroll: true });
  };
  return { draw, el: h('div', {}, h('p', {}, tr('En jaune, ce qui reste caché jusqu\'à l\'ouverture. Dans un paragraphe, touche un mot pour en montrer seulement le début.')), list, leadBox, h('p.legende', {}, tr('Avant de l\'ouvrir, on verra')), card) };
}
