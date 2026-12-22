import { flush, readOutbox, type Waiting } from '../../core/outbox.ts';
import { api, session, type Draft } from './api.ts';

export const waiting = (): Waiting<Draft>[] => readOutbox<Draft>(localStorage);

/** Envoie les bouteilles en attente. Un verrou évite que deux onglets le fassent en même temps. */
export async function sendWaiting(): Promise<void> {
  if (!session.get() || !waiting().some((w) => !w.error)) return;
  const work = async () => { if (await flush(localStorage, api)) dispatchEvent(new Event('bouteilles-envoyees')); };
  await (navigator.locks ? navigator.locks.request('envoi', { ifAvailable: true }, (lock) => (lock ? work() : undefined)) : work());
}

export function startOffline(): void {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const retry = () => { if (document.visibilityState === 'visible') void sendWaiting(); };
  addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);
  // « online » dit seulement qu'un réseau est là, pas qu'il mène quelque part : on réessaie aussi régulièrement.
  setInterval(retry, 60_000);
  retry();
}
