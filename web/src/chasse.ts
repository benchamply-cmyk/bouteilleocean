import { googleMapsUrl, type Point } from '../../core/geo.ts';
import { api, type Opened, type Place, type PublicBottle } from './api.ts';
import { day, fill, h } from './dom.ts';
import { chooseMap } from './fond.ts';
import { locate, type Fix } from './position.ts';

/** Rayon affiché, en km, autour d'une position approximative. */
export const RADIUS: Record<Place, number> = { exacte: 0, quartier: 0.8, region: 8 };

const km = (a: Point, b: Point): number => {
  const r = Math.PI / 180;
  const s = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
};
const away = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toLocaleString('fr-FR', { maximumFractionDigits: d < 10 ? 1 : 0 })} km`);

const name = (b: PublicBottle) => b.title || `Bouteille n° ${b.num}`;

/** Lettre dépliée, avec le signalement : commune à la chasse et au lien privé. */
export function letter(o: { title?: string; body?: string; from: string; num: number; thrown_at: string }, report: (reason: string) => Promise<unknown>): HTMLElement {
  const zone = h('div.signaler');
  const ask = h('button.lien', { type: 'button', onclick: () => {
    const why = h('textarea', { maxLength: 500, rows: 2, 'aria-label': 'Raison du signalement', placeholder: 'Qu\'est-ce qui ne va pas ?' });
    const send = h('button.bouton', { type: 'button', onclick: async () => {
      send.disabled = true;
      try { await report(why.value); zone.replaceChildren(h('p', { role: 'status' }, 'Merci. La bouteille est retirée en attendant une vérification.')); }
      catch (e) { send.disabled = false; zone.append(h('p.erreur', { role: 'alert' }, (e as Error).message)); }
    } }, 'Envoyer le signalement');
    zone.replaceChildren(why, send);
    why.focus();
  } }, 'Signaler ce message');
  zone.append(ask);
  return h('div', {}, h('article.papier.deplie', { tabIndex: -1 }, o.title ? h('h2', {}, o.title) : null, h('p.texte', {}, o.body ?? ''),
    h('p.signature', {}, o.from || 'Sans signature'), h('p.cachet', {}, `Bouteille n° ${o.num}, jetée le ${day(o.thrown_at)}`)), zone);
}

export function mapPage(wanted?: string): HTMLElement {
  let bottles: PublicBottle[] = [];
  let me: Fix | null = null;
  const panel = h('section.panneau', { 'aria-label': 'Bouteilles' });
  const map = chooseMap({ onSelect: (id) => select(id) });

  const intro = () => h('div', {}, h('h1', {}, 'Des messages cachés dans le monde. Va les chercher.'),
    h('p.doux', {}, 'Chaque repère est une bouteille. Son aperçu se lit ici, le reste seulement sur place.'));

  const list = () => {
    const near = [...bottles];
    if (me) near.sort((a, b) => km(me!, a) - km(me!, b));
    map.setMarkers(bottles.map((b) => ({ id: b.id, lat: b.lat, lon: b.lon, label: name(b), radius: RADIUS[b.place] })));
    fill(panel, intro(),
      bottles.length > 1 ? h('button.contour', { type: 'button', onclick: (e: Event) => around(e.currentTarget as HTMLButtonElement) }, me ? 'Actualiser ma position' : 'Voir les plus proches de moi') : null,
      bottles.length
        ? h('ul.liste', {}, ...near.slice(0, 100).map((b) => h('li', {}, h('button', { type: 'button', onclick: () => select(b.id) },
            h('strong', {}, name(b)), h('span', {}, b.body || b.preview || 'Aucun indice'), me ? h('em', {}, away(km(me, b))) : null))))
        : h('div.vide', {}, h('p', {}, 'Aucune bouteille sur la carte pour l\'instant.'), h('a.bouton', { href: '/ecrire' }, 'Cacher la première')),
      bottles.length ? h('details.google', {}, h('summary', {}, 'Voir la carte dans Google Earth'),
        h('p', {}, 'Sur ordinateur, ouvre ce fichier dans Google Earth Pro : les nouvelles bouteilles y arrivent toutes seules.'),
        h('a', { href: '/api/google-earth.kml', download: 'bouteille-ocean.kml' }, 'Suivre la carte (Google Earth Pro)'),
        h('p', {}, 'Pour Google Earth sur le web ou Google My Maps, importe plutôt une copie de la carte du jour.'),
        h('a', { href: '/api/carte.kml', download: 'bouteilles-du-jour.kml' }, 'Télécharger la carte du jour')) : null,
      h('p.petit', {}, h('a', { href: '/confidentialite' }, 'Confidentialité')));
  };

  const around = async (b: HTMLButtonElement) => {
    b.disabled = true; b.textContent = 'Recherche de ta position…';
    try { me = await locate(); map.setUser(me); map.center(me); list(); }
    catch (e) { b.disabled = false; b.textContent = 'Voir les plus proches de moi'; b.after(h('p.erreur', { role: 'alert' }, (e as Error).message)); }
  };

  const select = (id: string) => {
    const b = bottles.find((q) => q.id === id);
    if (!b) return;
    history.replaceState(null, '', `/carte/${id}`);
    map.setMarkers(bottles.map((q) => ({ id: q.id, lat: q.lat, lon: q.lon, label: name(q), radius: RADIUS[q.place] })), id);
    map.center(b, b.place === 'exacte' ? 1000 : 40);
    const ready = Date.parse(b.arrives_at) <= Date.now();
    const status = h('p.etat', { role: 'status' });
    const open = h('button.bouton.grand', { type: 'button', disabled: !ready, onclick: async () => {
      open.disabled = true; status.className = 'etat'; status.textContent = 'Recherche de ta position…';
      try {
        me = await locate();
        map.setUser(me);
        const o = await api<Opened>('POST', `/carte/${id}/open`, me);
        const page = letter(o, (reason) => api('POST', `/carte/${id}/report`, { reason, receipt: o.receipt }));
        fill(panel, back, h('p.trouve', {}, 'Tu l\'as trouvée.'), page);
        panel.scrollTo(0, 0);
        page.querySelector('article')!.focus({ preventScroll: true });
      } catch (e) {
        open.disabled = false; status.className = 'etat erreur'; status.textContent = (e as Error).message;
      }
    } }, ready ? 'Je suis sur place, ouvrir' : `S'ouvre le ${day(b.arrives_at)}`);
    const back = h('button.lien', { type: 'button', onclick: () => { history.replaceState(null, '', '/carte'); list(); } }, '← Toutes les bouteilles');
    fill(panel, back,
      h('h1', { tabIndex: -1 }, name(b)),
      h('p.doux', {}, [b.from && `Par ${b.from}`, `jetée le ${day(b.thrown_at)}`, b.found ? `trouvée ${b.found} fois` : 'jamais trouvée'].filter(Boolean).join(', ')),
      b.body ? h('div.papier', {}, h('p.texte', {}, b.body)) : h('div.papier.ferme', {}, b.preview ? h('p.texte', {}, b.preview) : h('p.texte', {}, 'Aucun indice.'), h('p.suite', {}, 'La suite se lit sur place.')),
      b.place === 'exacte' ? null : h('p.doux', {}, 'Le point est approximatif. La bouteille est quelque part dans la zone rouge.'),
      h('div.actions', {}, open, h('a.contour', { href: googleMapsUrl(b), target: '_blank', rel: 'noopener' }, 'Voir dans Google Maps')),
      status);
    panel.scrollTo(0, 0);
  };

  panel.append(intro(), h('p.doux', {}, 'Chargement des bouteilles…'));
  api<{ bottles: PublicBottle[] }>('GET', '/carte').then((r) => {
    bottles = r.bottles;
    list();
    if (!wanted) return;
    if (bottles.some((b) => b.id === wanted)) select(wanted);
    else panel.prepend(h('p.erreur', { role: 'alert' }, 'Cette bouteille n\'est plus sur la carte.'));
  }).catch((e: Error) => fill(panel, intro(), h('p.erreur', { role: 'alert' }, e.message), h('button.contour', { type: 'button', onclick: () => location.reload() }, 'Réessayer')));
  return h('main.chasse', {}, map.el, panel);
}
