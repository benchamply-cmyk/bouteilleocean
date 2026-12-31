/** Bulles de guidage, les mêmes sur le site et dans l'app : une phrase par section importante, la première fois qu'elle s'ouvre. */
import { tr } from './langue.ts';

export const TIPS = {
  carte: [tr('La carte'), tr('Chaque repère est une bouteille. Touches-en un.')],
  bouteille: [tr('Une bouteille'), tr('Tu lis le début ici. La suite s\'ouvre sur place.')],
  message: [tr('Ton message'), tr('Un mot, une photo ou ta voix, cachés dans la bouteille.')],
  endroit: [tr('L\'endroit'), tr('Touche la carte, ou cherche une adresse.')],
  qui: [tr('Qui peut la lire'), tr('Tout le monde, ou une seule personne par un lien.')],
  carnet: [tr('Ton carnet'), tr('Tes bouteilles trouvées et jetées sont gardées ici.')],
} satisfies Record<string, [string, string]>;
export type Tip = keyof typeof TIPS;
export const ALL_TIPS = Object.keys(TIPS) as Tip[];
/** Rang de la bulle, dans l'ordre où la personne les découvre. */
export const tipRank = (name: Tip, seen: readonly string[]): number => ALL_TIPS.filter((k) => k !== name && seen.includes(k)).length + 1;
/** Jaune vif et encre noire : ces deux couleurs ne servent qu'aux bulles, pour qu'on ne les confonde avec rien d'autre. */
export const VIF = '#FFE500', ENCRE = '#111111';
