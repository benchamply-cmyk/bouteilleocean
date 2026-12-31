import { distanceKm, type Point } from './geo.ts';
import { isAnywhere, metres, reachOf, ZONE_M } from './recap.ts';
import type { PublicBottle } from './types.ts';
import { tr } from './langue.ts';

/** Zone surveillée par le téléphone lui-même : l'app est réveillée en y entrant ou en la quittant. */
export type Zone = Point & { id: string; radius: number };

/** Distance d'alerte la plus courte, en mètres. */
export const ALERT_M = 300;
/** Une bouteille qui s'ouvre de loin prévient de plus loin. Une position approximative ajoute sa propre incertitude. */
const near = (b: PublicBottle): number => Math.max(ALERT_M, reachOf(b) + 200);
export const alertRadius = (b: PublicBottle): number => ZONE_M[b.place] + near(b);

/** Zone autour de la personne : la quitter veut dire qu'il faut choisir de nouvelles bouteilles à surveiller. */
export const HERE = 'ici';
/** Un iPhone surveille vingt zones au plus par app, dont celle autour de la personne. */
const MAX_BOTTLES = 19;
const HERE_MIN = 200, HERE_MAX = 20_000;

/** Bouteille qu'une personne qui passe pourrait ouvrir maintenant. */
export const canOpen = (b: PublicBottle, now: number): boolean =>
  Date.parse(b.arrives_at) <= now && (!b.expires_at || Date.parse(b.expires_at) > now) && !(b.once && b.found > 0);

/**
 * Choisit les zones à surveiller : les bouteilles les plus proches, puis une zone autour de la personne.
 * Le rayon de cette dernière s'arrête avant la première bouteille laissée de côté : aucune n'est atteinte sans nouveau choix.
 */
export function planZones(bottles: PublicBottle[], me: Point, skip: Set<string>, now: number): Zone[] {
  const sorted = bottles.filter((b) => !skip.has(b.id) && canOpen(b, now))
    .map((b) => ({ b, edge: distanceKm(me, b) * 1000 - alertRadius(b) })).sort((x, y) => x.edge - y.edge);
  const next = sorted[MAX_BOTTLES]?.edge ?? HERE_MAX;
  return [
    ...sorted.slice(0, MAX_BOTTLES).map(({ b }) => ({ id: b.id, lat: b.lat, lon: b.lon, radius: alertRadius(b) })),
    { id: HERE, lat: me.lat, lon: me.lon, radius: Math.round(Math.max(HERE_MIN, Math.min(HERE_MAX, next))) },
  ];
}

export function alertText(b: PublicBottle): { title: string; body: string } {
  return {
    title: b.place === 'exacte' ? tr`Une bouteille à moins de ${metres(near(b))}` : tr('Une bouteille se cache dans le coin'),
    body: [b.title, b.preview].filter(Boolean).join('. ') || (isAnywhere(b) ? tr('Ouvre-la pour la lire.') : tr('Va la chercher : elle se lit seulement sur place.')),
  };
}
