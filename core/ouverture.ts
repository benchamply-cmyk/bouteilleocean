/** Ouverture d'une bouteille : plantée dans le sable du soir, son verre redevient sable, le vent l'emporte, et sa feuille se déroule jusqu'à remplir l'écran. Le film est le même sur le site et dans l'app. */
import type { PublicBottle } from './types.ts';

/** Durées, en millisecondes : l'écran qui se trouble, le film, l'instant du film où la feuille couvre tout, et le fondu vers le message. */
export const OPENING = { blur: 450, film: 5933, full: 5500, fade: 350, /** Au-delà, le film est abandonné : le message d'abord. */ patience: 1500 };
/** Largeur divisée par hauteur du film. Sur un écran plus large, la même photo de mer, floue, continue ses bords. */
export const FILM_RATIO = 9 / 16;

/**
 * Bouteille montrée redevenue sable sur la carte, un petit tas et son bouchon : ouverte par la personne, ou Unique et déjà ouverte par quelqu'un.
 * Une Intemporelle reste entière pour qui ne l'a pas trouvée.
 */
export const isBroken = (b: Pick<PublicBottle, 'id' | 'once' | 'found'>, found: Set<string>): boolean => found.has(b.id) || (b.once && b.found > 0);
