import { parseCountries, passport } from '../../core/passeport.ts';
import { api, session } from './api.ts';
import { day, fill, h, stampOf } from './dom.ts';
import { claimFinds, localFinds, type Found } from './trouvailles.ts';

type Line = Omit<Found, 'receipt' | 'signed'>;

export function passportPage(): HTMLElement {
  const page = h('main.page', {}, h('h1', {}, 'Mon passeport'), h('p.doux', {}, 'Chargement…'));
  const load = async () => {
    let finds: Line[] = localFinds(), note = '';
    if (session.get()) {
      try { await claimFinds(); finds = (await api<{ finds: Line[] }>('GET', '/me/finds')).finds; }
      catch (e) { note = `${(e as Error).message} Voici les découvertes gardées sur cet appareil.`; }
    }
    finds = [...finds].sort((a, b) => a.found_at.localeCompare(b.found_at));
    const text = await fetch('/pays.txt').then((r) => (r.ok ? r.text() : '')).catch(() => '');
    const { km, codes, badges } = passport(finds, parseCountries(text));
    const names = new Intl.DisplayNames('fr', { type: 'region' });
    const n = (v: number, one: string, many: string) => h('div', {}, h('strong', {}, Math.round(v).toLocaleString('fr-FR')), v < 2 ? one : many);
    fill(page, h('h1', {}, 'Mon passeport'), note ? h('p.erreur', { role: 'alert' }, note) : null,
      h('div.chiffres', {}, n(finds.length, 'bouteille trouvée', 'bouteilles trouvées'), text ? n(codes.length, 'pays', 'pays') : null, n(km, 'km entre elles', 'km entre elles')),
      codes.length ? h('p', {}, codes.map((c) => names.of(c) ?? c).join(', ')) : null,
      h('section', {}, h('h2', {}, 'Mes timbres'), h('ul.album', {},
        ...finds.reverse().map((f) => h('li', {}, h('a', { href: `/carte/${f.bottle_id}` }, stampOf({ id: f.bottle_id, title: f.title }), h('strong', {}, f.title || (f.num ? `Bouteille n° ${f.num}` : 'Bouteille disparue')), h('span.detail', {}, `Trouvée le ${day(f.found_at)}`)))),
        h('li', {}, h('div.place', {}, finds.length ? 'La place du prochain' : 'La place du premier'))),
        h('a.bouton', { href: '/carte' }, finds.length ? 'Chercher le prochain' : 'Partir chercher le premier')),
      h('section', {}, h('h2', {}, 'Badges'), h('ul.badges', {}, ...badges.filter((b) => text || b.done).map((b) => h(b.done ? 'li.gagne' : 'li', {}, h('strong', {}, b.name), h('span', {}, b.done ? `Obtenu : ${b.detail}` : b.detail))))),
      session.get() ? null : h('p.doux', {}, 'Ce passeport est gardé sur cet appareil. ', h('a', { href: '/connexion?retour=/passeport' }, 'Connecte-toi'), ' pour ne pas le perdre.'));
  };
  void load();
  return page;
}
