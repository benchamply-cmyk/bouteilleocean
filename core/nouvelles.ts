/** Nouvelles d'une bouteille pour son auteur : ce qui s'est passé depuis la dernière fois qu'il l'a regardée. */
import type { MyBottle } from './types.ts';
import { tr } from './langue.ts';

/** Compte déjà vu pour chaque bouteille. */
export type Seen = Record<string, number>;
type Known = Pick<MyBottle, 'id' | 'visibility' | 'found' | 'words' | 'opened_at' | 'trips'>;

/** Tout ce qui est arrivé à une bouteille : ouvertures et mots, ou lecture du lien privé et réponses. */
export const events = (b: Known): number => ((b.visibility === 'privee' ? (b.opened_at ? 1 : 0) : b.found) + (b.words ?? 0) + (b.trips?.length ?? 0));
export const seenNow = (list: Known[]): Seen => Object.fromEntries(list.map((b) => [b.id, events(b)]));
/** Nombre de nouvelles par bouteille. Sans rien de noté, sur un appareil neuf par exemple, tout est considéré comme vu. */
export function news(list: Known[], seen: Seen | null): Record<string, number> {
  if (!seen) return {};
  return Object.fromEntries(list.map((b) => [b.id, events(b) - (seen[b.id] ?? 0)] as const).filter(([, n]) => n > 0));
}
export function newsText(b: Pick<MyBottle, 'title' | 'num' | 'visibility' | 'found' | 'words'>): string {
  const name = b.title ? `« ${b.title} »` : tr`La bouteille n° ${b.num}`;
  if (b.visibility === 'privee' && b.words) return tr`${name} a reçu une réponse.`;
  return b.visibility === 'privee' ? tr`${name} a été ouverte avec son lien.` : tr`${name} a été trouvée ${b.found} fois. Va voir qui est passé.`;
}
