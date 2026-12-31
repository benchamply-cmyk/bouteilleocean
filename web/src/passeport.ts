import { passport } from '../../core/passeport.ts';
import { logbookHead } from './carnet.ts';
import { api, session } from './api.ts';
import { loadCountries } from './recherche.ts';
import { day, fill, h, poster } from './dom.ts';
import { bookBox } from './garder.ts';
import { claimFinds, localFinds, type Found } from './trouvailles.ts';
import { LOCALE, LANG, tr } from '../../core/langue.ts';

type Line = Omit<Found, 'receipt' | 'signed'>;

export function passportPage(): HTMLElement {
  const page = h('main.page', {}, logbookHead('trouvees'), h('p.doux', {}, tr('Chargement…')));
  const load = async () => {
    let finds: Line[] = localFinds(), note = '';
    if (session.get()) {
      try { await claimFinds(); finds = (await api<{ finds: Line[] }>('GET', '/me/finds')).finds; }
      catch (e) { note = tr`${(e as Error).message} Voici les découvertes gardées sur cet appareil.`; }
    }
    finds = [...finds].sort((a, b) => a.found_at.localeCompare(b.found_at));
    const countries = await loadCountries(), known = countries.length > 0;
    const { km, codes, badges } = passport(finds, countries);
    const names = new Intl.DisplayNames(LANG, { type: 'region' });
    const n = (v: number, one: string, many: string) => h('div', {}, h('strong', {}, Math.round(v).toLocaleString(LOCALE)), v < 2 ? one : many);
    fill(page, logbookHead('trouvees'), note ? h('p.erreur', { role: 'alert' }, note) : null,
      h('div.chiffres', {}, n(finds.length, tr('bouteille trouvée'), tr('bouteilles trouvées')), known ? n(codes.length, 'pays', 'pays') : null, n(km, tr('km entre elles'), tr('km entre elles'))),
      codes.length ? h('p', {}, codes.map((c) => names.of(c) ?? c).join(', ')) : null,
      h('section', {}, h('h2', {}, tr('Mes trouvailles')), h('ul.album', {},
        ...finds.reverse().map((f) => h('li', {}, h('a', { href: f.secret ? `/b/${f.secret}` : `/carte/${f.bottle_id}` }, poster({ id: f.bottle_id }, 'span.affichette', f.title || (f.num ? tr`Bouteille n° ${f.num}` : tr('Bouteille disparue')), !!f.title), h('span.detail', {}, tr`Trouvée le ${day(f.found_at)}`)))),
        h('li', {}, h('div.place', {}, finds.length ? tr('La place de la prochaine') : tr('La place de la première')))),
        h('a.bouton', { href: '/carte' }, finds.length ? tr('Chercher la prochaine') : tr('Partir chercher la première'))),
      h('section', {}, h('h2', {}, tr('Badges')), h('ul.badges', {}, ...badges.filter((b) => known || b.done).map((b) => h(b.done ? 'li.gagne' : 'li', {}, h('strong', {}, b.name), h('span', {}, b.done ? tr`Obtenu : ${b.detail}` : b.detail))))),
      bookBox(),
      session.get() ? null : h('p.doux', {}, tr('Ce carnet de bord est gardé sur cet appareil. '), h('a', { href: '/connexion?retour=/passeport' }, tr('Connecte-toi')), tr(' pour ne pas le perdre.')));
  };
  void load();
  return page;
}
