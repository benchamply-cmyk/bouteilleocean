/**
 * Bouteilles ouvertes sur place sans réseau. L'appareil garde l'endroit et l'heure, jamais le message caché :
 * le serveur vérifie la position au retour du réseau, puis donne le message.
 */
import { distanceKm, type Point } from './geo.ts';
import type { Store } from './outbox.ts';

export type Spot = Point & { accuracy: number; at: string };
/** `error` : le serveur a refusé, réessayer tel quel ne servirait à rien. */
export type Passage = { id: string; title: string; spots: Spot[]; error?: string };

const KEY = 'passages', MAX_SPOTS = 10;
/** Deux relevés plus proches que cela comptent pour un seul, en km. */
const SAME = 0.02;

export function readPassages(s: Store): Passage[] {
  try { const v = JSON.parse(s.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
const write = (s: Store, list: Passage[]) => s.setItem(KEY, JSON.stringify(list));

/** Ajoute un relevé. Dans une zone approximative, la personne peut en faire plusieurs : tous seront essayés. */
export function addPassage(s: Store, id: string, title: string, spot: Spot): void {
  const list = readPassages(s), old = list.find((p) => p.id === id);
  const near = old?.spots.find((q) => distanceKm(q, spot) < SAME);
  const spots = near
    ? old!.spots.map((q) => (q === near && spot.accuracy < q.accuracy ? spot : q))
    : [...(old?.spots ?? []), spot].slice(-MAX_SPOTS);
  write(s, [...list.filter((p) => p.id !== id), { id, title, spots }]);
}
export const dropPassage = (s: Store, id: string): void => write(s, readPassages(s).filter((p) => p.id !== id));

/** Le serveur a répondu non : trop loin, étape manquante, bouteille disparue, déjà prise ou position illisible. */
const refused = (status?: number) => status !== undefined && [403, 404, 409, 410, 422].includes(status);

/**
 * Présente les passages au serveur et renvoie les bouteilles ouvertes, avec l'heure du passage.
 * S'arrête au premier problème de réseau ou de serveur : le reste attend la prochaine fois.
 */
export async function flushPassages<O>(s: Store, open: (id: string, spot: Spot) => Promise<O>, opened: (o: O, spot: Spot) => void): Promise<number> {
  let n = 0;
  for (const p of readPassages(s)) {
    if (p.error) continue;
    let error = '';
    for (const spot of p.spots) {
      try {
        const o = await open(p.id, spot);
        // Rangée avant d'oublier le passage : une coupure ici ne perd pas la découverte.
        opened(o, spot);
        dropPassage(s, p.id);
        n++; error = '';
        break;
      } catch (e) {
        const status = (e as { status?: number }).status;
        if (!refused(status)) return n;
        error = (e as Error).message;
        // Seule la distance dépend du relevé essayé.
        if (status !== 403) break;
      }
    }
    // Un relevé ajouté pendant l'envoi garde ses chances.
    if (error) write(s, readPassages(s).map((q) => (q.id === p.id && q.spots.length === p.spots.length ? { ...q, error } : q)));
  }
  return n;
}
