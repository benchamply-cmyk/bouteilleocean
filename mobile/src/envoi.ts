import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { flushCopies, waitingCopies } from '../../core/garder.ts';
import { dequeue, flush, readOutbox, type Waiting } from '../../core/outbox.ts';
import type { Draft } from '../../core/types.ts';
import { api } from './api';
import { dropFile, upload } from './fichiers';
import { sendPassages } from './passages';
import { sendTrajet } from './trajet';
import { changed, session, store } from './stock';
import { tr } from '../../core/langue.ts';

export const waiting = (): Waiting<Draft>[] => readOutbox<Draft>(store);

/** Envoie les fichiers d'une bouteille avant de la jeter. Ils restent sur l'appareil jusqu'à ce qu'elle soit partie. */
export async function sendFiles(d: Pick<Draft, 'id' | 'media'>, tell?: (text: string) => void): Promise<void> {
  for (const [i, a] of d.media.entries()) await upload(`/bottles/${d.id}/media`, a, {}, (p) => tell?.(tr`Envoi du fichier ${i + 1} : ${Math.round(p * 100)} %`));
}
export const dropFiles = (d: Pick<Draft, 'media'>): void => d.media.forEach(dropFile);

/** Envoi en cours, pour l'afficher : bouteille concernée et avancement de ses fichiers. */
let now: { id: string; text: string } | null = null;
export const sending = (id: string): string | undefined => (now?.id === id ? now.text : undefined);
const show = (next: typeof now): void => { if (next?.id !== now?.id || next?.text !== now?.text) { now = next; changed(); } };

let running: Promise<number> | null = null;
/** Envoie les bouteilles en attente, une seule fois à la fois. Renvoie le nombre de bouteilles parties. */
export function sendWaiting(): Promise<number> {
  if (!session.get() || !waiting().some((w) => !w.error)) return Promise.resolve(0);
  return (running ??= (async () => {
    const before = waiting();
    try {
      const n = await flush(store, api, async (w) => {
        show({ id: w.draft.id, text: tr('Envoi en cours') });
        await sendFiles((w as Waiting<Draft>).draft, (text) => show({ id: w.draft.id, text }));
      });
      const left = new Set(waiting().map((w) => w.draft.id));
      before.filter((w) => !left.has(w.draft.id)).forEach((w) => dropFiles(w.draft));
      return n;
    } finally { running = null; now = null; changed(); }
  })());
}
export function takeBack(id: string): Draft | undefined {
  const w = waiting().find((q) => q.draft.id === id);
  dequeue(store, id);
  changed();
  return w && { ...w.draft, opens_at: w.opens_at, expires_at: w.expires_at };
}

let copying = false;
/** Envoie les copies demandées sans réseau, après les bouteilles. */
export async function sendCopies(): Promise<void> {
  if (copying || !waitingCopies(store).length) return;
  copying = true;
  try { await flushCopies(store, api, waiting().map((w) => w.draft.id), !!session.get()); } finally { copying = false; }
}

/** Réessaie dès que le réseau revient, à l'ouverture de l'app, puis chaque minute tant qu'elle est affichée. `back` suit chaque retour du réseau. */
export function startSending(back: () => void): () => void {
  const all = () => { void sendWaiting().catch(() => {}).then(sendCopies).catch(() => {}); void sendPassages().catch(() => {}); void sendTrajet(); };
  const retry = () => { if (AppState.currentState === 'active') all(); };
  let cut = false;
  const net = NetInfo.addEventListener((s) => {
    if (!s.isConnected || s.isInternetReachable === false) { cut = true; return; }
    all();
    if (cut) { cut = false; back(); }
  });
  const app = AppState.addEventListener('change', retry);
  const timer = setInterval(retry, 60_000);
  retry();
  return () => { net(); app.remove(); clearInterval(timer); };
}
