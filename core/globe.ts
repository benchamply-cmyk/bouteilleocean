/** Échanges entre l'app et la page /globe du site, affichée dans l'app. */
import type { Point } from './geo.ts';
import type { Dot } from './depuis.ts';
import type { TraceLine } from './trace.ts';

export type GlobePin = Point & { id: string; label: string; radius: number; done?: boolean };
export type GlobeState = { markers: GlobePin[]; /** Tracé posé sur le sol. */ trace?: TraceLine[]; sight: { p: Point; km: number }; /** Toutes les bouteilles depuis le début. */ dots?: Dot[]; /** Position de la personne. */ user?: Point | null; /** Endroit où voler ; `n` change à chaque demande. */ fly?: { p: Point; km: number; n: number } | null };
export type GlobeEvent =
  | { t: 'pret' } | { t: 'affiche' } | { t: 'echec' }
  | { t: 'bouteille'; id: string } | { t: 'groupe'; ids: string[] } | { t: 'point'; p: Point } | { t: 'lieu'; p: Point; km: number };

/** Appel de la page depuis l'app. JSON.stringify suffit à protéger les titres écrits par les auteurs. */
export const callGlobe = (s: GlobeState): string => `window.boGlobe?.(${JSON.stringify(s)}); true;`;
/** Message de la page, ou null s'il ne vient pas d'elle. */
export function readGlobe(text: string): GlobeEvent | null {
  try { const m = JSON.parse(text); return m && typeof m === 'object' && typeof m.t === 'string' ? m : null; } catch { return null; }
}
