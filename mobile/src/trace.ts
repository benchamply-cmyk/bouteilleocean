import type { MyTrace } from '../../core/trace.ts';
import { api } from './api';
import { changed, forget, load, save, session } from './stock';

const KEY = 'trace', EVERY = 3600_000;
type Kept = { at: number; trace: MyTrace | null };

/** Trace du compte connecté, gardée sur l'appareil pour être vue sans réseau. */
export const knownTrace = (): MyTrace | null => (session.get() ? load<Kept | null>(KEY, null)?.trace ?? null : null);
export const forgetTrace = (): void => forget(KEY);

/** Relit la trace, au plus une fois par heure sauf si `now` : elle pèse jusqu'à quelques centaines de Ko. */
export async function refreshTrace(now = false): Promise<void> {
  const token = session.get(), kept = load<Kept | null>(KEY, null);
  if (!token || (!now && kept && Math.abs(Date.now() - kept.at) < EVERY)) return;
  const { trace } = await api<{ trace: MyTrace | null }>('GET', '/trace');
  // Déconnecté, ou autre compte, pendant la demande : cette trace n'a plus à être gardée ici.
  if (session.get() !== token) return;
  save(KEY, { at: Date.now(), trace } satisfies Kept);
  if (trace || kept?.trace) changed();
}
