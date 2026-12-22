import { formatPos } from '../../core/geo.ts';
import { api, type Letter } from './api.ts';
import { letter, RADIUS } from './chasse.ts';
import { bottleArt, day, fill, h } from './dom.ts';
import { CoastMap } from './map.ts';

/** Page du destinataire d'une bouteille privée : son départ, puis le message une fois arrivée. */
export function letterPage(secret?: string): HTMLElement {
  const page = h('main.page.lettre', {}, h('p.doux', {}, 'La bouteille approche…'));
  api<Letter>('GET', `/b/${secret}`).then((b) => {
    const map = new CoastMap();
    const from = b.from || 'Quelqu\'un';
    const open = b.status === 'ouverte';
    fill(page, bottleArt(),
      h('h1', {}, open ? (b.to ? `${b.to}, cette bouteille est pour toi` : 'Cette bouteille est pour toi') : `${from} t'a envoyé une bouteille`),
      open ? letter({ ...b }, (reason) => api('POST', `/b/${secret}/report`, { reason }))
        : h('p.grand-texte', {}, `Elle est encore en mer. Reviens l'ouvrir ici le ${day(b.arrives_at)}.`),
      h('div.carte-lettre', {}, map.el), h('p.doux', {}, `Jetée le ${day(b.thrown_at)}, ${b.place === 'exacte' ? '' : 'vers '}${formatPos(b)}`));
    map.setMarkers([{ id: 'b', lat: b.lat, lon: b.lon, label: 'Point de départ', radius: RADIUS[b.place] }]);
    map.center(b, 12);
  }).catch((e: Error) => fill(page, h('h1', {}, 'Bouteille introuvable'), h('p', { role: 'alert' }, e.message), h('a', { href: '/carte' }, 'Voir la carte des bouteilles')));
  return page;
}
