import { formatPos } from '../../core/geo.ts';
import { api, ApiError, type Letter } from './api.ts';
import { approach, closedView, opened, RADIUS } from './chasse.ts';
import { bottle, day, fill, h, said } from './dom.ts';
import { keepButton, offerCopy } from './garder.ts';
import { placeSheet } from './lieu.ts';
import { breakOpen, loadFilm } from './ouverture.ts';
import { afterLetter } from './reponse.ts';
import { CoastMap } from './map.ts';
import type { Fix } from './position.ts';
import { tr } from '../../core/langue.ts';

/** Page du destinataire d'une bouteille privée : fermée d'abord, puis ouverte ici ou sur place, selon ce que l'auteur a choisi. */
export function letterPage(secret?: string): HTMLElement {
  const page = h('main.page.lettre', {}, h('p.doux', {}, tr('La bouteille approche…'))), base = `/b/${secret}`, READ = `lue:${secret}`;
  // Fiche déjà reçue : elle revient sans réseau, avec la carte des environs et la flèche.
  const KEPT = `fiche:${secret}`, sheet = () => api<Letter>('GET', `${base}/fiche`).then((b) => {
    try { if (b.status === 'a_ouvrir') localStorage.setItem(KEPT, JSON.stringify(b)); } catch { /* pas gardée */ }
    return b;
  }).catch((e) => {
    const kept = e instanceof ApiError && e.status === 0 ? localStorage.getItem(KEPT) : null;
    if (!kept) throw e;
    return JSON.parse(kept) as Letter;
  });
  sheet().then((b) => {
    const card = b.card, from = (card ?? b).from || tr('Quelqu\'un');
    const map = new CoastMap();
    const chart = () => {
      map.setMarkers([{ id: secret!, lat: b.lat, lon: b.lon, label: b.title || tr('Point de départ'), radius: RADIUS[b.place] }]);
      map.center(b, 12);
      return [h('div.carte-lettre', {}, map.el), h('p.doux', {}, tr`Jetée le ${day(b.thrown_at)}, ${b.place === 'exacte' ? '' : tr('vers ')}${formatPos(b)}`)];
    };
    const head = () => h('header.affiche.depart.soir.nuit', {}, h('h1', {}, tr`${from} t'a envoyé une bouteille`), bottle('pose', '.devant.pied-noye'));
    const read = () => {
      try { localStorage.setItem(READ, '1'); } catch { /* elle se rouvrira fermée */ }
      fill(page, opened(b.to ? tr`${b.to}, cette bouteille est pour toi` : tr('Cette bouteille est pour toi'), b, (r) => api('POST', `${base}/report`, r)), afterLetter(secret!, b.from), placeSheet(b), ...chart(), keepButton({ secret }));
      scrollTo(0, 0);
      if (page.isConnected) offerCopy({ secret }, page.querySelector<HTMLElement>('.ouverte .papier'));
    };
    if (b.status === 'a_ouvrir' && card) {
      let me: Fix | null = null;
      const panel = h('section.panneau.privee');
      const intro = [head(), h('p.grand-texte', {}, tr('Elle t\'attend quelque part. Va la chercher : elle s\'ouvre seulement sur place.'))];
      fill(page, ...intro, panel, ...chart());
      return approach(card, { panel, back: null, base, url: location.href, me: () => me, moved: (p) => { me = p; map.setUser(p); }, opened: () => { intro.forEach((x) => x.remove()); scrollTo(0, 0); }, next: () => {}, seen: false });
    }
    if (b.status === 'ouverte' && (!card || localStorage.getItem(READ))) return read();
    if (b.status === 'ouverte') void loadFilm();
    const closed = card ? h('section.fermee', {}, card.title ? said('h2', card.title) : null, ...closedView(card, tr('La suite est dans la bouteille.')), placeSheet(card, true)) : null;
    fill(page, head(), b.status === 'ouverte' ? null : h('p.grand-texte', {}, tr`Elle est encore en mer. Reviens l'ouvrir ici le ${day(b.arrives_at)}.`), closed,
      b.status === 'ouverte' ? h('div.actions', {}, h('button.bouton.grand', { type: 'button', onclick: () => void breakOpen(read) }, tr('Ouvrir la bouteille'))) : null, ...chart());
  }).catch((e: Error) => fill(page, h('h1', {}, tr('Bouteille introuvable')), h('p', { role: 'alert' }, e.message), h('a', { href: '/carte' }, tr('Voir la carte des bouteilles'))));
  return page;
}
