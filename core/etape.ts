/** Où en est la personne par rapport à une bouteille : la fiche n'a qu'un bouton principal, choisi ici. Le même sur le site et dans l'app. */
import { isAnywhere, reachOf, ZONE_M } from './recap.ts';
import type { Place } from './types.ts';

export type Etape = 'loin' | 'pres' | 'place';
/** En dessous, en mètres, la flèche sert mieux que l'itinéraire. */
const NEAR = 500;
/**
 * `m` : distance au point de la carte. `left` : mètres qui restent avant de pouvoir ouvrir ; pour une zone, ils se comptent depuis son bord.
 * Même tolérance que le serveur : l'imprécision du GPS, au plus 50 m, et 15 m pour l'arrondi de la carte.
 */
export function etapeOf(b: { place: Place; reach?: number }, m: number, accuracy = 0): { at: Etape; left: number } {
  if (isAnywhere(b)) return { at: 'place', left: 0 };
  const left = m - ZONE_M[b.place] - reachOf(b);
  return { at: left <= 15 + Math.min(accuracy, 50) ? 'place' : left <= NEAR ? 'pres' : 'loin', left: Math.max(0, left) };
}
