import { api, session, type Opened, type PublicBottle } from './api.ts';

/** Bouteilles trouvées depuis cet appareil. Le reçu prouve la découverte et permet de relire la bouteille de n'importe où. */
export type Found = { bottle_id: string; receipt: string; lat: number; lon: number; found_at: string; num: number | null; title: string; signed: boolean; /** Ouverte sans être sur place. */ far?: boolean; /** Lien d'une bouteille privée, donné par le compte. */ secret?: string | null };

const KEY = 'trouvailles', PENDING = 'recus-en-cours', NEXT = 'etapes';
const load = <T>(k: string, empty: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') ?? empty; } catch { return empty; } };

export const localFinds = (): Found[] => load<Found[]>(KEY, []);
export const findOf = (id: string): Found | undefined => localFinds().find((f) => f.bottle_id === id);

let account: string[] = [];
/** Tout ce que la personne a trouvé, ici ou avec son compte. */
export const foundIds = (): Set<string> => new Set([...localFinds().map((f) => f.bottle_id), ...(session.get() ? account : [])]);
/** Relit les découvertes du compte, faites peut-être sur un autre appareil. Vrai s'il y en a de nouvelles ici. */
export async function syncFound(): Promise<boolean> {
  if (!session.get()) return false;
  const before = foundIds().size;
  try { account = (await api<{ finds: { bottle_id: string }[] }>('GET', '/me/finds')).finds.map((f) => f.bottle_id); } catch { return false; }
  return foundIds().size !== before;
}

/** Reçu choisi avant l'envoi et conservé : si la réponse se perd en route, réessayer rouvre la même découverte. */
export function receiptFor(id: string): string {
  const known = findOf(id)?.receipt;
  if (known) return known;
  const pending = load<Record<string, string>>(PENDING, {});
  pending[id] ??= crypto.randomUUID().replaceAll('-', '');
  localStorage.setItem(PENDING, JSON.stringify(pending));
  return pending[id];
}

/** Étapes de parcours découvertes ici : absentes de la carte publique, elles ne sont montrées qu'à qui a trouvé la précédente. */
type Step = PublicBottle & { previous: string };
export const steps = (): Step[] => load<Step[]>(NEXT, []).filter((s) => !s.expires_at || Date.parse(s.expires_at) > Date.now());
/** Oublie les étapes d'une personne bloquée. */
export const forgetSteps = (ids: string[]): void => localStorage.setItem(NEXT, JSON.stringify(steps().filter((s) => !ids.includes(s.id) && !ids.includes(s.previous))));
/** Preuve à joindre pour ouvrir une étape : le reçu de la bouteille précédente. */
export function proof(id: string): { previous?: string } {
  const before = steps().find((s) => s.id === id)?.previous;
  return before ? { previous: findOf(before)?.receipt } : {};
}

export function remember(o: Opened, secret?: string): void {
  localStorage.setItem(NEXT, JSON.stringify([...steps().filter((s) => s.previous !== o.id), ...o.next.map((b) => ({ ...b, previous: o.id }))]));
  if (!o.receipt) return;
  const old = findOf(o.id);
  const f: Found = { bottle_id: o.id, receipt: o.receipt, lat: o.lat, lon: o.lon, num: o.num, title: o.title, found_at: old?.found_at ?? new Date().toISOString(), far: o.far, signed: o.signed || (old?.signed ?? false), secret: secret ?? old?.secret };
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
