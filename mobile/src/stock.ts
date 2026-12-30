import Storage from 'expo-sqlite/kv-store';
import * as SecureStore from 'expo-secure-store';
import type { Store } from '../../core/outbox.ts';

/** Mémoire de l'appareil, lisible aussi quand l'app est réveillée en arrière-plan. */
export const store: Store = { getItem: (k) => Storage.getItemSync(k), setItem: (k, v) => Storage.setItemSync(k, v) };
export const forget = (k: string): void => { Storage.removeItemSync(k); };
export function load<T>(k: string, empty: T): T {
  try { return (JSON.parse(store.getItem(k) ?? 'null') as T | null) ?? empty; } catch { return empty; }
}
export const save = (k: string, v: unknown): void => store.setItem(k, JSON.stringify(v));

const listeners = new Set<() => void>();
/** Prévient les écrans qu'une donnée de l'appareil a changé : connexion, attente, trouvailles. */
export const changed = (): void => listeners.forEach((f) => f());
export const onChange = (f: () => void): (() => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

// Le trousseau reste lisible téléphone verrouillé, une fois déverrouillé depuis l'allumage : l'envoi en arrière-plan en a besoin.
const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
export const session = {
  get: (): string | null => { try { return SecureStore.getItem('session', KEYCHAIN); } catch { return null; } },
  set: (t: string | null): void => {
    if (t) SecureStore.setItem('session', t, KEYCHAIN); else void SecureStore.deleteItemAsync('session', KEYCHAIN);
    changed();
  },
};

/** Signature de l'auteur, la même pour toutes ses bouteilles. */
export const SIGN = 'signature';
