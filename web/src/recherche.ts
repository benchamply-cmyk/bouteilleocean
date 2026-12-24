import { countryAt, parseCountries, type Country } from '../../core/passeport.ts';
import { ALL, filtering, KINDS, search, type Search } from '../../core/recherche.ts';
import type { PublicBottle } from './api.ts';
import { h } from './dom.ts';
import { LANG, tr } from '../../core/langue.ts';

let loading: Promise<Country[]> | null = null;
/** Contours des pays, chargés une fois et seulement si on en a besoin. */
export const loadCountries = (): Promise<Country[]> => (loading ??= fetch('/pays.txt').then((r) => (r.ok ? r.text() : '')).then(parseCountries).catch(() => { loading = null; return []; }));

/** Champs de recherche de la carte. `changed` est appelé à chaque réglage, avec vrai si la carte peut se recadrer. */
export function searchBox(found: () => Set<string>, changed: (moved: boolean) => void) {
  let s: Search = { ...ALL }, countries: Country[] = [], list: PublicBottle[] = [];
  const places = new Map<string, string | null>();
  const where = (b: PublicBottle) => { if (!places.has(b.id)) places.set(b.id, countryAt(countries, b)); return places.get(b.id)!; };
  const text = h('input', { type: 'search', placeholder: tr('Un mot, un prénom'), oninput: () => { s.text = text.value; changed(false); } });
  const kind = h('select', { onchange: () => { s.kind = kind.value as Search['kind']; changed(true); } }, ...KINDS.map(([v, label]) => h('option', { value: v }, label)));
  const country = h('select', { onchange: () => { s.country = country.value; changed(true); } }, h('option', { value: '' }, tr('Partout')));
  const drawCountries = () => {
    const names = new Intl.DisplayNames(LANG, { type: 'region' });
    const codes = [...new Set(list.map(where))].filter((c) => c !== null).map((c): [string, string] => [c, names.of(c) ?? c]).sort((a, b) => a[1].localeCompare(b[1], LANG));
    country.replaceChildren(h('option', { value: '' }, tr('Partout')), ...codes.map(([c, name]) => h('option', { value: c, selected: c === s.country }, name)));
  };
  const el = h('details.chercher', { ontoggle: () => { if (el.open && !countries.length) void loadCountries().then((c) => { countries = c; places.clear(); if (c.length) drawCountries(); }); } },
    h('summary', {}, tr('Chercher et filtrer')),
    h('label.champ', {}, tr('Contient'), text), h('label.champ', {}, tr('Lesquelles'), kind), h('label.champ', {}, tr('Pays'), country)) as HTMLDetailsElement;
  return {
    el,
    on: () => filtering(s),
    set(all: PublicBottle[]) { list = all; el.hidden = all.length < 2; if (countries.length) drawCountries(); },
    result: (mine = found()) => search(list, s, (id) => mine.has(id), where),
    clear() { s = { ...ALL }; text.value = ''; kind.value = 'toutes'; country.value = ''; changed(false); },
  };
}
