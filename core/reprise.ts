/** Reprise de l'écriture : une page rechargée ou une app fermée pendant qu'on était dans Maps rouvre au même endroit. */
import type { Store } from './outbox.ts';
import type { Draft } from './types.ts';

const KEY = 'reprise';
export type Step = 1 | 2 | 3;
/** `asked` : texte de la recherche de lieu, même pas encore validé. `draft` et `base` : modifications d'un brouillon déjà enregistré, et ce qu'il contenait au départ. */
export type Stage = { id: string; step: Step; asked: string; base?: string; draft?: Draft };

const FIELDS: (keyof Draft)[] = ['id', 'title', 'body', 'preview', 'shown', 'recipient', 'lat', 'lon', 'visibility', 'place', 'once', 'hints', 'after_id', 'media', 'spot', 'city', 'opens_at', 'expires_at', 'google', 'reach', 'relay', 'parts', 'files_shown', 'onsite', 'phrase', 'paper', 'motion', 'guide'];
/** Contenu d'un brouillon enregistré, pour reconnaître qu'il a changé ailleurs entre-temps. */
export const baseOf = (d: Draft): string => JSON.stringify(FIELDS.map((k) => d[k] ?? null));

export const hold = (store: Store, s: Stage): void => store.setItem(KEY, JSON.stringify(s));
export const release = (store: Store): void => store.setItem(KEY, 'null');
export function resume(store: Store, id: string): Stage | null {
  try {
    const s = JSON.parse(store.getItem(KEY) ?? 'null') as Stage | null;
    return s?.id === id && [1, 2, 3].includes(s.step) ? s : null;
  } catch { return null; }
}
/** Brouillon enregistré, avec les modifications restées sur l'appareil. Changé depuis un autre appareil, c'est lui qui compte. */
export function restore<T extends Draft>(store: Store, saved: T): T {
  const s = resume(store, saved.id);
  return s?.draft && s.base === baseOf(saved) ? { ...saved, ...s.draft } : saved;
}
