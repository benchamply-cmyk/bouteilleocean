import { api } from './api.ts';
import { fill, h } from './dom.ts';
import { CREDIT, findPlace, MIN, placeError, WAIT, type Found } from '../../core/lieux.ts';
import type { Point } from '../../core/geo.ts';
import { tr } from '../../core/langue.ts';

/** Un seul champ pour trouver un endroit : adresse, ville, lien Google Maps ou coordonnées. */
export function placeSearch({ text, onPlace, onText }: { text: string; onPlace: (p: Point, km: number) => void; /** À chaque frappe, pour garder la saisie. */ onText: (t: string) => void }) {
  const status = h('p.etat', { role: 'status' }), list = h('ul.trouves', { hidden: true });
  const say = (t: string, bad = false) => { status.className = bad ? 'etat erreur' : 'etat'; status.textContent = t; };
  let asked = 0, timer = 0, found: Found[] = [], foundFor = '';
  const close = () => { asked++; clearTimeout(timer); found = []; foundFor = ''; list.hidden = true; say(''); };
  const choose = (f: Found) => { close(); field.value = [f.label, f.detail].filter(Boolean).join(', '); onText(field.value); onPlace(f, f.km); say(tr('Pour ajuster, touche la carte.')); };
  const look = async () => {
    clearTimeout(timer);
    const raw = field.value.trim(), mine = ++asked;
    if (raw.length < MIN) return close();
    say(tr('Recherche…'));
    try {
      const r = await findPlace(api, raw);
      if (mine !== asked) return;
      if ('point' in r) { close(); onPlace(r.point, 1); return say(tr('Endroit trouvé. Pour ajuster, touche la carte.')); }
      found = r.places; foundFor = raw;
      list.hidden = !found.length;
      fill(list, ...found.map((f) => h('li', {}, h('button', { type: 'button', onclick: () => choose(f) }, h('strong', {}, f.label), f.detail ? h('small', {}, f.detail) : null))),
        h('li.source', {}, h('a', { href: CREDIT, target: '_blank', rel: 'noopener' }, tr('Données © OpenStreetMap'))));
      say(found.length ? '' : tr('Rien trouvé. Essaie sans le numéro, ou avec la rue et la ville seulement.'));
    } catch (e) { if (mine === asked) { list.hidden = true; say(placeError(e as Error), true); } }
  };
  const field = h('input', { type: 'search', value: text, maxLength: 1000, autocomplete: 'off', enterKeyHint: 'search', placeholder: tr('Rue et ville, ou nom du lieu'),
    oninput: () => { onText(field.value); clearTimeout(timer); asked++; if (field.value.trim().length < MIN) close(); else timer = window.setTimeout(() => void look(), WAIT); },
    onkeydown: (e: KeyboardEvent) => { if (e.key === 'Escape') close(); if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); if (found.length && foundFor === field.value.trim()) choose(found[0]); else void look(); } });
  const el = h('div.trouver', {}, h('label.champ', {}, tr('Chercher une adresse'), field), status, list, h('p.doux', {}, tr('Un lien Google Maps ou des coordonnées marchent aussi.')));
  return { el, /** Relance une recherche laissée en plan. */ look: () => void look(), clear() { close(); if (field.value) { field.value = ''; onText(''); } } };
}
