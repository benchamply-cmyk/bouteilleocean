import { api, session, type Opened } from './api.ts';

/** Bouteilles trouvées depuis cet appareil. Le reçu prouve la découverte et permet de relire la bouteille de n'importe où. */
export type Found = { bottle_id: string; receipt: string; lat: number; lon: number; found_at: string; num: number | null; title: string; signed: boolean };

const KEY = 'trouvailles', PENDING = 'recus-en-cours';
const load = <T>(k: string, empty: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') ?? empty; } catch { return empty; } };

export const localFinds = (): Found[] => load<Found[]>(KEY, []);
export const findOf = (id: string): Found | undefined => localFinds().find((f) => f.bottle_id === id);

/** Reçu choisi avant l'envoi et conservé : si la réponse se perd en route, réessayer rouvre la même découverte. */
export function receiptFor(id: string): string {
  const known = findOf(id)?.receipt;
  if (known) return known;
  const pending = load<Record<string, string>>(PENDING, {});
  pending[id] ??= crypto.randomUUID().replaceAll('-', '');
  localStorage.setItem(PENDING, JSON.stringify(pending));
  return pending[id];
}

export function remember(o: Opened): void {
  if (!o.receipt) return;
  const old = findOf(o.id);
  const f: Found = { bottle_id: o.id, receipt: o.receipt, lat: o.lat, lon: o.lon, num: o.num, title: o.title, found_at: old?.found_at ?? new Date().toISOString(), signed: o.signed || (old?.signed ?? false) };
  localStorage.setItem(KEY, JSON.stringify([...localFinds().filter((q) => q.bottle_id !== o.id), f]));
}
export function markSigned(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(localFinds().map((f) => (f.bottle_id === id ? { ...f, signed: true } : f))));
}

/** Ajoute au compte les découvertes faites sans être connecté. */
export async function claimFinds(): Promise<void> {
  const receipts = localFinds().map((f) => f.receipt).slice(-200);
  if (session.get() && receipts.length) await api('POST', '/me/finds', { receipts });
}
