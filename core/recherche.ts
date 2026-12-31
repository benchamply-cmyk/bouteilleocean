/** Recherche et filtres de la carte, faits sur l'appareil. */
import type { PublicBottle } from './types.ts';
import { tr } from './langue.ts';

export type Kind = 'toutes' | 'a-trouver' | 'trouvees' | 'jamais' | 'photo' | 'unique' | 'parcours';
export const KINDS: [Kind, string][] = [['toutes', tr('Toutes les bouteilles')], ['a-trouver', tr('Que je n\'ai pas trouvées')], ['trouvees', tr('Que j\'ai trouvées')],
  ['jamais', tr('Jamais trouvées par personne')], ['photo', tr('Avec une photo')], ['unique', tr('Bouteilles uniques')], ['parcours', tr('Étapes d\'un parcours')]];
export type Search = { text: string; kind: Kind; country: string };
export const ALL: Search = { text: '', kind: 'toutes', country: '' };
export const filtering = (s: Search): boolean => s.text.trim() !== '' || s.kind !== 'toutes' || s.country !== '';

const plain = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** `mine` : la personne a-t-elle trouvé cette bouteille ? `where` : son pays, si les pays sont chargés. */
export function search(list: PublicBottle[], s: Search, mine: (id: string) => boolean, where: (b: PublicBottle) => string | null = () => null): PublicBottle[] {
  const words = plain(s.text).split(/\s+/).filter(Boolean);
  const kind: Record<Kind, (b: PublicBottle) => boolean> = {
    toutes: () => true, 'a-trouver': (b) => !mine(b.id), trouvees: (b) => mine(b.id), jamais: (b) => b.found === 0,
    photo: (b) => !!b.contents.photo, unique: (b) => b.once, parcours: (b) => !!b.parcours,
  };
  return list.filter((b) => {
    if (!kind[s.kind](b) || (s.country && where(b) !== s.country)) return false;
    if (!words.length) return true;
    const text = plain(`${b.title} ${b.from} ${b.preview} ${b.body} ${b.spot ?? ''} ${b.city ?? ''} ${b.num}`);
    return words.every((w) => text.includes(w));
  });
}
