import type { MyBottle, PublicBottle } from '../../core/types.ts';
import { api } from './api';
import { load, save, session } from './stock';
import { steps } from './trouvailles';

const MAP = 'carte', MINE = 'miennes', WHEN = 'carte-date', PART = 'carte-partielle';

/** Dernière carte reçue, avec les étapes de parcours dévoilées ici. Elle reste lisible sans réseau. */
export function knownBottles(): PublicBottle[] {
  const list = load<PublicBottle[]>(MAP, []);
  return [...list, ...steps().filter((s) => !list.some((b) => b.id === s.id))];
}
export async function refreshMap(): Promise<PublicBottle[]> {
  const { bottles, partial } = await api<{ bottles: PublicBottle[]; partial?: boolean }>('GET', '/carte');
  save(MAP, bottles);
  save(PART, !!partial);
  save(WHEN, new Date().toISOString());
  return knownBottles();
}
/** Date de la dernière carte reçue. */
export const mapDate = (): string | null => load<string | null>(WHEN, null);

/** Vrai si le serveur a donné seulement les bouteilles les plus récentes. */
export const partialMap = (): boolean => load(PART, false);

/** Bouteilles de l'auteur, gardées pour composer un parcours et les écarter des alertes. */
export const myKnown = (): MyBottle[] => (session.get() ? load<MyBottle[]>(MINE, []) : []);
export async function refreshMine(): Promise<MyBottle[]> {
  const { bottles } = await api<{ bottles: MyBottle[] }>('GET', '/bottles');
  save(MINE, bottles);
  return bottles;
}
