import { formatPos } from '../../core/geo.ts';
import { api, type Letter } from './api.ts';
import { opened, RADIUS } from './chasse.ts';
import { bottle, day, fill, h } from './dom.ts';
import { keepButton, offerCopy } from './garder.ts';
import { placeSheet } from './lieu.ts';
import { CoastMap } from './map.ts';
import { tr } from '../../core/langue.ts';

/** Page du destinataire d'une bouteille privée : son départ, puis le message une fois arrivée. */
export function letterPage(secret?: string): HTMLElement {
  const page = h('main.page.lettre', {}, h('p.doux', {}, tr('La bouteille approche…')));
  api<Letter>('GET', `/b/${secret}`).then((b) => {
    const map = new CoastMap();
    const from = b.from || tr('Quelqu\'un');
    const open = b.status === 'ouverte';
    fill(page, open ? null : h('header.affiche.depart.soir.nuit', {}, h('h1', {}, tr`${from} t'a envoyé une bouteille`), bottle('pose', '.devant.pied-noye')),
      open ? opened(b.to ? tr`${b.to}, cette bouteille est pour toi` : tr('Cette bouteille est pour toi'), b, (r) => api('POST', `/b/${secret}/report`, r))
        : h('p.grand-texte', {}, tr`Elle est encore en mer. Reviens l'ouvrir ici le ${day(b.arrives_at)}.`),
      open ? placeSheet(b) : null,
      h('div.carte-lettre', {}, map.el), h('p.doux', {}, tr`Jetée le ${day(b.thrown_at)}, ${b.place === 'exacte' ? '' : tr('vers ')}${formatPos(b)}`),
      open ? keepButton({ secret }) : null);
    if (open && page.isConnected) offerCopy({ secret });
    map.setMarkers([{ id: secret!, lat: b.lat, lon: b.lon, label: b.title || tr('Point de départ'), radius: RADIUS[b.place] }]);
    map.center(b, 12);
  }).catch((e: Error) => fill(page, h('h1', {}, tr('Bouteille introuvable')), h('p', { role: 'alert' }, e.message), h('a', { href: '/carte' }, tr('Voir la carte des bouteilles'))));
  return page;
}
