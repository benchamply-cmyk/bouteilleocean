import { flush, readOutbox, type Waiting } from '../../core/outbox.ts';
import { upload } from './fichiers.ts';
import { sendCopies } from './garder.ts';
import { api, session, type Draft } from './api.ts';
import { tr } from '../../core/langue.ts';

export const waiting = (): Waiting<Draft>[] => readOutbox<Draft>(localStorage);

/** Envoie les fichiers d'une bouteille avant de la jeter. */
export async function sendFiles(d: { id: string; media?: Draft['media'] }, tell?: (text: string) => void): Promise<void> {
  for (const [i, a] of (d.media ?? []).entries()) await upload(`/bottles/${d.id}/media`, a, {}, (p) => tell?.(tr`Envoi du fichier ${i + 1} : ${Math.round(p * 100)} %`));
}

/** Envoie les bouteilles en attente. Un verrou évite que deux onglets le fassent en même temps. */
export async function sendWaiting(): Promise<void> {
  if (!session.get() || !waiting().some((w) => !w.error)) return;
  const work = async () => { if (await flush(localStorage, api, (w) => sendFiles(w.draft))) dispatchEvent(new Event('bouteilles-envoyees')); };
  await (navigator.locks ? navigator.locks.request('envoi', { ifAvailable: true }, (lock) => (lock ? work() : undefined)) : work());
}

export function startOffline(): void {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const retry = () => { if (document.visibilityState === 'visible') void sendWaiting().catch(() => {}).then(sendCopies).catch(() => {}); };
  addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);
  // « online » dit seulement qu'un réseau est là, pas qu'il mène quelque part : on réessaie aussi régulièrement.
  setInterval(retry, 60_000);
  retry();
}
