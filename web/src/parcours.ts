import { frame } from '../../core/geo.ts';
import { reached, trails, type Step } from '../../core/parcours.ts';
import { api, session, type MyBottle } from './api.ts';
import { RADIUS } from './chasse.ts';
import { fill, h } from './dom.ts';
import { chooseMap } from './fond.ts';
import { go } from './nav.ts';
import { tr } from '../../core/langue.ts';

/** Bouteilles publiques de l'auteur, gardées pour composer un parcours même sans réseau. */
const TRAIL = 'mes-publiques';
const title = (b: MyBottle) => b.title || (b.num ? tr`Bouteille n° ${b.num}` : tr('Sans titre'));
/** [identifiant, titre, bouteille unique ou non]. Le dernier manque dans une copie plus ancienne. */
export type Before = [string, string, boolean?];
export const myTrail = (): Before[] => JSON.parse(localStorage.getItem(TRAIL) ?? '[]');
export const keepTrail = (bottles: MyBottle[]) => localStorage.setItem(TRAIL, JSON.stringify(bottles.filter((b) => b.visibility === 'publique' && b.thrown_at && b.status !== 'finie').map((b) => [b.id, title(b), b.once])));

/** Liste des parcours, dans « Mes bouteilles ». */
export function trailList(bottles: MyBottle[]): HTMLElement | null {
  const all = trails(bottles);
  return all.length ? h('section', {}, h('h2', {}, tr('Mes parcours')), h('ul.miennes', {}, ...all.map((t) => h('li', {}, h('a', { href: `/parcours/${t[0].b.id}` },
    h('span', {}, h(t[0].b.title ? 'strong.ecrit' : 'strong', {}, title(t[0].b)), h('span.detail', {}, tr`${t.length} étapes, ${t[0].b.found} départ${t[0].b.found > 1 ? 's' : ''}`))))))) : null;
}

/** Un parcours vu par son auteur : ses étapes sur la carte et dans l'ordre. */
export function trailPage(id?: string): HTMLElement {
  if (!session.get()) { go(`/connexion?retour=/parcours/${id}`); return h('main'); }
  const page = h('main.page', {}, h('p.doux', {}, tr('Chargement…')));
  api<{ bottles: MyBottle[] }>('GET', '/bottles').then(({ bottles }) => {
    keepTrail(bottles);
    const steps = trails(bottles).find((t) => t.some((s) => s.b.id === id));
    if (!steps) return fill(page, h('h1', {}, tr('Parcours introuvable')), h('a', { href: '/mes-bouteilles' }, tr('Voir mes bouteilles jetées')));
    const map = chooseMap({ onSelect: (b) => go(`/ecrire/${b}`) }), placed = steps.filter(({ b }) => b.lat !== null);
    const last = [...steps].reverse().find(({ b }) => b.thrown_at && b.status !== 'finie');
    const row = (s: Step) => h('li', {}, h('a', { href: `/ecrire/${s.b.id}` }, h('span.rang', {}, String(s.rank)), h('span', {}, h(s.b.title ? 'strong.ecrit' : 'strong', {}, title(s.b)), h('span.detail', {}, reached(s)))),
      s.b.thrown_at && s.b.status !== 'finie' ? h('a.suite', { href: `/ecrire?apres=${s.b.id}`, 'aria-label': tr`Ajouter une étape après ${title(s.b)}` }, tr('Ajouter après')) : null);
    fill(page, h(steps[0].b.title ? 'h1.ecrit' : 'h1', {}, title(steps[0].b)), h('p.doux', {}, tr('Chaque étape se dévoile à qui a ouvert la précédente. Toi seul vois cette page.')),
      h('div.carte-lettre', {}, map.el), h('ol.miennes.etapes', {}, ...steps.map(row)),
      h('div.actions', {}, last ? h('a.bouton', { href: `/ecrire?apres=${last.b.id}` }, tr('Ajouter une étape à la fin')) : null, h('a.contour', { href: '/mes-bouteilles' }, tr('Voir mes bouteilles jetées'))));
    map.setMarkers(placed.map(({ b, rank }) => ({ id: b.id, lat: b.lat!, lon: b.lon!, label: tr`Étape ${rank} : ${title(b)}`, radius: RADIUS[b.place!] })));
    if (placed.length) map.look(frame(placed.map(({ b }) => ({ lat: b.lat!, lon: b.lon! }))));
  }).catch((e: Error) => fill(page, h('p.erreur', { role: 'alert' }, e.message)));
  return page;
}
