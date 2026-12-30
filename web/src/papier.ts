// Personnaliser sa bouteille, sur le site : papier de la lettre, mouvement de son texte et phrase à découvrir.
import { aloud, arrivals, BYS, MOTIONS, PAPERS, PHRASE_MAX, PHRASE_START, progress, sample, unveil, unveilFor } from '../../core/papier.ts';
import { HINT_M, metres } from '../../core/recap.ts';
import { tr } from '../../core/langue.ts';
import type { By, Draft, Look, Motion, Paper, Phrase, PublicBottle } from '../../core/types.ts';
import { fill, h } from './dom.ts';
import type { Fix } from './position.ts';

/** Papier d'une feuille. Absent d'une copie plus ancienne : la feuille simple. */
export const papier = ({ paper = 'feuille' }: Look): string => `div.papier.p-${paper}`;

/** Texte qui arrive selon son mouvement. Lu d'un seul tenant à voix haute, et sans mouvement si la personne l'a demandé (style.css). */
export function moving(text: string, motion: Motion = 'pose'): HTMLElement {
  if (motion === 'pose') return h('p.texte', {}, text);
  return h('p.texte', {}, h('span.lu', {}, text), h(`span.anime.${motion}`, { 'aria-hidden': 'true' }, ...arrivals(text, motion).map((w) => {
    const end = w.text.trimEnd().length, lead = w.text.length - w.text.trimStart().length, b = h('b', {}, w.text.slice(lead, end));
    b.style.animationDelay = `${w.at}ms`;
    return h('span', {}, w.text.slice(0, lead), b, w.text.slice(end));
  })));
}

/** Phrase, ses lettres cachées dessinées floues avec de fausses lettres. */
const blurred = (bits: ReturnType<typeof unveil>['bits']) => h('p.phrase.ecrit', { role: 'img', 'aria-label': aloud(bits) }, ...bits.map((b) => h(b.shown ? 'span' : 'span.flou', {}, b.text)));

/** Phrase d'une bouteille à trouver. `draw` la refait à chaque nouvelle position. */
export function phraseBox(b: PublicBottle, p: Phrase): { el: HTMLElement; draw: (me: Fix | null) => void } {
  const el = h('div'), draw = (me: Fix | null) => { const u = unveilFor(b, p, me); fill(el, h('h2', {}, tr('Phrase à découvrir')), blurred(u.bits), h('p.doux', { role: 'status' }, progress(p, u))); };
  draw(null);
  return { el, draw };
}

const radio = (group: string, on: boolean, label: string, hint: string, pick: () => void) =>
  h('label.option', {}, h('input', { type: 'radio', name: group, checked: on, onchange: pick }), h('span', {}, h('strong', {}, label), h('small', {}, hint)));

/** Choix du papier et du mouvement, avec un aperçu qui se rejoue à chaque appui. */
export function lookBox(d: Draft, changed: () => void): HTMLElement {
  const view = h('div');
  const play = () => fill(view, h(papier(d), {}, moving(sample(d.body), d.motion)));
  const set = (more: Partial<Draft>) => { Object.assign(d, more); changed(); play(); };
  const papers = h('div.papiers', { role: 'radiogroup', 'aria-label': tr('Papier') }, ...PAPERS.map(([v, label]) => h(`label.echantillon.papier.p-${v}`, {},
    h('input', { type: 'radio', name: 'papier', checked: d.paper === v, onchange: () => set({ paper: v as Paper }) }), h('span.texte', {}, label))));
  return h('details.personnaliser', { ontoggle: play }, h('summary', {}, tr('Choisir le papier et le mouvement')), papers,
    h('p.legende', {}, tr('Mouvement du texte à l\'ouverture')), h('div.options', { role: 'radiogroup', 'aria-label': tr('Mouvement du texte à l\'ouverture') }, ...MOTIONS.map(([v, label, hint]) => radio('mouvement', d.motion === v, label, hint, () => set({ motion: v })))),
    h('p.legende', {}, tr('À l\'ouverture, on verra')), view, h('button.lien', { type: 'button', onclick: play }, tr('Revoir le mouvement')));
}

/** Écrire la phrase à découvrir. `get` et `set` lisent et changent la bouteille ; `set` reçoit null si la phrase est vide. */
export function phraseEditor(start: Phrase | null, set: (p: Phrase | null) => void): HTMLElement {
  const p: Phrase = { ...(start ?? PHRASE_START) }, more = h('div'), view = h('div');
  const text = h('input.ecrit', { value: p.text, maxLength: PHRASE_MAX, placeholder: tr('Cherche le banc bleu'), oninput: () => { p.text = text.value; send(); } });
  const from = h('select', { onchange: () => { p.m = Number(from.value); send(); } }, ...HINT_M.map((m) => h('option', { value: String(m), selected: m === p.m }, tr`À moins de ${metres(m)}`)));
  // Aperçu à mi-chemin : la moitié de la phrase se lit déjà.
  const draw = () => { more.hidden = !p.text.trim(); fill(view, blurred(unveil({ ...p, text: p.text.trim() }, p.m / 2, 0).bits)); };
  const send = () => { draw(); set(p.text.trim() ? { ...p } : null); };
  more.append(h('label.champ', {}, tr('Elle commence à se dévoiler'), from),
    h('div.options', { role: 'radiogroup', 'aria-label': tr('Elle se dévoile') }, ...BYS.map(([v, label, hint]) => radio('phrase', p.by === v, label, hint, () => { p.by = v as By; send(); }))),
    h('p.legende', {}, tr('À mi-chemin, on lira')), view);
  draw();
  return h('div.phrase-choix', {}, h('label.champ', {}, tr('Une phrase floue, plus nette en approchant (facultatif)'), text), h('p.doux', {}, tr('C\'est un jeu, pas un secret : n\'y mets rien de confidentiel. Elle se lit en entier à l\'ouverture.')), more);
}
