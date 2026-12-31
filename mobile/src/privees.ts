import type { PublicBottle } from '../../core/types.ts';
import { codeOf } from '../../core/partage.ts';
import { LINKS } from './api';
import { load, save } from './stock';

/** Bouteilles privées à ouvrir sur place, reçues par un lien : absentes de la carte, elles se retrouvent ici, même sans réseau. */
type Privee = { secret: string; card: PublicBottle | null };
const KEY = 'privees';
const all = () => load<Record<string, Privee>>(KEY, {});

export const keepPrivate = (id: string, secret: string, card: PublicBottle | null = null): void => { const list = all(); save(KEY, { ...list, [id]: { secret, card: card ?? list[id]?.card ?? null } }); };
export const privateCard = (id: string): PublicBottle | undefined => all()[id]?.card ?? undefined;
export const isPrivate = (id: string): boolean => id in all();
/** Adresse d'une bouteille dans l'API : par son lien secret si elle est privée. */
export const pathOf = (id: string): string => { const p = all()[id]; return p ? `/b/${encodeURIComponent(p.secret)}` : `/carte/${id}`; };
export const secretOf = (id: string): string | undefined => all()[id]?.secret;
/** Lien à partager. */
export const linkOf = (id: string): string => `${LINKS}${pathOf(id)}`;
/** Bouteille déjà vue par ce lien, pour la retrouver sans réseau. */
export const privateOf = (secret: string): string | undefined => Object.entries(all()).find(([, p]) => (codeOf(p.secret) ?? p.secret) === (codeOf(secret) ?? secret) && p.card)?.[0];
