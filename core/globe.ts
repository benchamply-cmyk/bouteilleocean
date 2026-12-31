/** Échanges entre l'app et ses deux cartes, affichées dans un écran web : la page /globe du site, et la carte dessinée, gardée dans l'app (web/src/carteapp.ts). */
import type { Point } from './geo.ts';
import type { Dot } from './depuis.ts';
import type { TraceLine } from './trace.ts';

export type GlobePin = Point & { id: string; label: string; radius: number; done?: boolean };
export type GlobeState = { markers: GlobePin[]; /** Tracé posé sur le sol. */ trace?: TraceLine[]; sight: { p: Point; km: number }; /** Toutes les bouteilles depuis le début. */ dots?: Dot[]; /** Position de la personne. */ user?: Point | null; /** Endroit où voler ; `n` change à chaque demande. */ fly?: { p: Point; km: number; n: number; /** Durée du trajet sur la carte dessinée. */ ms?: number } | null; /** Carte dessinée : bords couverts par les commandes de l'app, et mode nuit. */ pad?: { top: number; bottom: number }; dark?: boolean };
export type GlobeEvent =
  | { t: 'pret' } | { t: 'affiche' } | { t: 'echec' }
  | { t: 'bouteille'; id: string } | { t: 'groupe'; ids: string[] } | { t: 'point'; p: Point } | { t: 'lieu'; p: Point; km: number }
  /** La carte dessinée demande un de ses fichiers, gardés dans l'app. */
  | { t: 'fichier'; name: string };

/** Appel de la page depuis l'app. JSON.stringify suffit à protéger les titres écrits par les auteurs. */
export const callGlobe = (s: GlobeState): string => `window.boGlobe?.(${JSON.stringify(s)}); true;`;
/** Message de la page, ou null s'il ne vient pas d'elle. */
export function readGlobe(text: string): GlobeEvent | null {
  try { const m = JSON.parse(text); return m && typeof m === 'object' && typeof m.t === 'string' ? m : null; } catch { return null; }
}

/** Donne un fichier à la carte dessinée, en base64, par morceaux : un seul appel de plusieurs millions de signes serait fragile. */
export function giveFile(name: string, base64: string, size = 400_000): string[] {
  const n = Math.max(1, Math.ceil(base64.length / size));
  return Array.from({ length: n }, (_, i) => `window.boFichier?.(${JSON.stringify(name)},${JSON.stringify(base64.slice(i * size, (i + 1) * size))},${i === n - 1}); true;`);
}

/** Position lue chez Google : ses champs sont des accesseurs, que `{ ...c }` ne copie pas. Une copie vide fait ignorer tout le mouvement, sans erreur. */
export const spotOf = (c: { lat: number; lng: number; altitude: number }) => ({ lat: c.lat, lng: c.lng, altitude: c.altitude });
