import { teaser } from '../../core/papier.ts';
import { session } from './session.ts';
import type { Config, PublicBottle } from '../../core/types.ts';
import { ZONE_M } from '../../core/recap.ts';
import { tr } from '../../core/langue.ts';
import { h, said } from './dom.ts';
import { CoastMap } from './map.ts';
import { resetTips } from './bulles.ts';
import { spin } from './terre.ts';

/** Langue choisie à la main : le site la lit sur l'appareil, et Netlify dans ce cookie pour choisir la page d'accueil. */
export function keepLang(lang: string): void {
  try { localStorage.setItem('langue', lang); } catch { /* stockage refusé : le cookie suffit à l'accueil */ }
  document.cookie = `nf_lang=${lang}; path=/; max-age=31536000; SameSite=Lax; Secure`;
}
// Page d'accueil : le lien vers l'autre langue retient ce choix avant de s'ouvrir.
document.querySelector<HTMLAnchorElement>('a[data-langue]')?.addEventListener('click', (e) => keepLang((e.currentTarget as HTMLElement).dataset.langue!));
try {
  const member = session.get() !== null;
  document.querySelectorAll<HTMLAnchorElement>('a[data-membre]').forEach((a) => { a.hidden = member; });
} catch { /* stockage refusé : « Connexion » reste */ }

const get = <T>(path: string): Promise<T> => fetch(`/api${path}`, { headers: { 'X-BO': '1' } }).then((r) => (r.ok ? r.json() as Promise<T> : Promise.reject(new Error(String(r.status)))));

/** Carte de l'accueil : la vraie, en image. Les trois bouteilles les plus récentes sont à côté. */
function showMap(place: HTMLElement): void {
  const open = (id?: string) => location.assign(id ? `/carte/${id}` : '/carte');
  const map = new CoastMap({ onSelect: open, onStack: () => open(), onPick: () => open() }, true);
  place.append(map.el);
  void get<{ bottles: PublicBottle[] }>('/carte').then(({ bottles }) => {
    map.setMarkers(bottles.map((b) => ({ id: b.id, lat: b.lat, lon: b.lon, label: b.title, radius: ZONE_M[b.place] / 1000 })));
    const list = document.querySelector<HTMLElement>('[data-liste]')!;
    // Une bouteille unique déjà ouverte ne peut plus l'être : elle reste sur la carte, pas dans cette liste.
    const last = bottles.filter((b) => !(b.once && b.found)).sort((a, b) => b.thrown_at.localeCompare(a.thrown_at)).slice(0, 3);
    list.append(...last.map((b) => h('li', {}, h('a', { href: `/carte/${b.id}` }, said('strong', b.title, tr`Bouteille n° ${b.num}`), h(teaser(b).said ? 'span.extrait.ecrit' : 'span.extrait', {}, teaser(b).text)))));
    list.hidden = !last.length;
  }).catch(() => { /* sans réseau, la carte vide et ses boutons suffisent */ });
}
// « Comment ça marche » mène ici : les bulles de guidage se remontrent ensuite sur les pages.
if (new URLSearchParams(location.search).has('presentation')) resetTips();
const sphere = document.querySelector<HTMLElement>('[data-globe]');
if (sphere) void spin(sphere).catch(() => { /* sans image ou sans 3D, l'océan de la page suffit */ });
const place = document.querySelector<HTMLElement>('[data-carte]');
if (place) {
  showMap(place);
  // La fin de la bêta se décide sur le serveur : la page suit sans nouvelle version.
  void get<Config>('/config').then((c) => document.querySelectorAll<HTMLElement>('[data-beta]').forEach((e) => { e.hidden = (e.dataset.beta === 'oui') !== c.beta; })).catch(() => {});
}
