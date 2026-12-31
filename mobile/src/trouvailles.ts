import { randomUUID } from 'expo-crypto';
import type { Opened, PublicBottle } from '../../core/types.ts';
import { api } from './api';
import { changed, load, save, session } from './stock';

/** Bouteilles trouvées avec cet appareil. Le reçu prouve la découverte et permet de relire la bouteille de n'importe où. */
export type Found = { bottle_id: string; receipt: string; lat: number; lon: number; found_at: string; num: number | null; title: string; signed: boolean; /** Ouverte sans être sur place. */ far?: boolean; /** Lien d'une bouteille privée, donné par le compte. */ secret?: string | null };
type Step = PublicBottle & { previous: string };

const FINDS = 'trouvailles', PENDING = 'recus-en-cours', STEPS = 'etapes';

export const localFinds = (): Found[] => load<Found[]>(FINDS, []);
export const findOf = (id: string): Found | undefined => localFinds().find((f) => f.bottle_id === id);

/** Dernier passeport reçu du compte. */
export const SEEN = 'passeport';
/** Tout ce que la personne a trouvé, sur cet appareil ou avec son compte. */
export const foundIds = (): Set<string> => new Set([...localFinds(), ...load<{ bottle_id: string }[]>(SEEN, [])].map((f) => f.bottle_id));

/** Reçu choisi avant l'envoi et conservé : si la réponse se perd en route, réessayer rouvre la même découverte. */
export function receiptFor(id: string): string {
  const known = findOf(id)?.receipt;
  if (known) return known;
  const pending = load<Record<string, string>>(PENDING, {});
  if (!pending[id]) { pending[id] = randomUUID().replaceAll('-', ''); save(PENDING, pending); }
  return pending[id];
}

/** Étapes de parcours découvertes ici : absentes de la carte publique, elles ne sont montrées qu'à qui a trouvé la précédente. */
export const steps = (): Step[] => load<Step[]>(STEPS, []).filter((s) => !s.expires_at || Date.parse(s.expires_at) > Date.now());
/** Oublie les étapes d'une personne bloquée. */
export const forgetSteps = (ids: string[]): void => save(STEPS, steps().filter((s) => !ids.includes(s.id) && !ids.includes(s.previous)));
/** Preuve à joindre pour ouvrir une étape : le reçu de la bouteille précédente. */
export function proof(id: string): { previous?: string } {
  const before = steps().find((s) => s.id === id)?.previous;
  return before ? { previous: findOf(before)?.receipt } : {};
}

/** `at` : heure du passage sur place, si la bouteille a été ouverte sans réseau. */
export function remember(o: Opened, at?: string): void {
  save(STEPS, [...steps().filter((s) => s.previous !== o.id), ...o.next.map((b) => ({ ...b, previous: o.id }))]);
  if (o.receipt) {
    const old = findOf(o.id);
    const f: Found = { bottle_id: o.id, receipt: o.receipt, lat: o.lat, lon: o.lon, num: o.num, title: o.title, found_at: old?.found_at ?? at ?? new Date().toISOString(), far: o.far, signed: o.signed || (old?.signed ?? false) };
    save(FINDS, [...localFinds().filter((q) => q.bottle_id !== o.id), f]);
  }
  changed();
}
export const markSigned = (id: string): void => save(FINDS, localFinds().map((f) => (f.bottle_id === id ? { ...f, signed: true } : f)));

/** Ajoute au compte les découvertes faites sans être connecté. */
export async function claimFinds(): Promise<void> {
  const receipts = localFinds().map((f) => f.receipt).slice(-200);
  if (session.get() && receipts.length) await api('POST', '/me/finds', { receipts });
}
