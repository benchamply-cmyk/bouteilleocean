import { addWord, dropWord, flushWords, readWords, type Word } from '../../core/mots.ts';
import { addPassage, dropPassage, flushPassages, readPassages, type Passage } from '../../core/passages.ts';
import type { Opened } from '../../core/types.ts';
import { api } from './api';
import { knownBottles } from './carte';
import { keepCopy } from './copies';
import { dropFile, upload } from './fichiers';
import type { Fix } from './position';
import { pathOf, privateCard } from './privees';
import { changed, load, save, store } from './stock';
import { markSigned, proof, receiptFor, remember } from './trouvailles';

/** Bouteilles privées auxquelles cet appareil a répondu. */
const ANSWERED = 'reponses';
export const answered = (id: string): boolean => load<string[]>(ANSWERED, []).includes(id);

export const passages = (): Passage[] => readPassages(store);
export const words = (): Word[] => readWords(store);
export const passageOf = (id: string): Passage | undefined => passages().find((p) => p.id === id);
export const forgetPassage = (id: string): void => { dropPassage(store, id); changed(); };

/** Range une bouteille ouverte : passeport, étapes suivantes et copie à relire sans réseau. */
export function keepOpened(o: Opened, at?: string): void {
  const until = (knownBottles().find((b) => b.id === o.id) ?? privateCard(o.id))?.expires_at ?? null;
  remember(o, at);
  dropPassage(store, o.id);
  void keepCopy(o.id, o, until).then(changed);
}

export function keepPassage(id: string, title: string, p: Fix): void {
  addPassage(store, id, title, { ...p, at: new Date().toISOString() });
  changed();
}
export function forgetWord(w: Word): void { if (w.photo) dropFile(w.photo); dropWord(store, w.id); changed(); }
export function keepWord(w: Word): void { addWord(store, w); changed(); }

export async function sendWord(w: Word): Promise<void> {
  const path = w.path ?? `/carte/${w.id}`;
  if (w.photo) await upload(`${path}/media`, w.photo, { receipt: w.receipt });
  await api('POST', `${path}/note`, { receipt: w.receipt, note: w.note, name: w.name });
  if (w.photo) dropFile(w.photo);
  // Ouverte sur place, une privée est aussi une trouvaille.
  markSigned(w.id);
  if (w.path) save(ANSWERED, [...load<string[]>(ANSWERED, []), w.id]);
}

let running: Promise<Opened[]> | null = null;
/** Présente au serveur les bouteilles ouvertes sans réseau, puis envoie les mots en attente. Renvoie les bouteilles ouvertes. */
export function sendPassages(): Promise<Opened[]> {
  if (!passages().some((p) => !p.error) && !words().some((w) => !w.error)) return Promise.resolve([]);
  return (running ??= (async () => {
    const got: Opened[] = [];
    try {
      await flushPassages(store, (id, { lat, lon, accuracy, at }) => api<Opened>('POST', `${pathOf(id)}/open`, { lat, lon, accuracy, at, ...proof(id), receipt: receiptFor(id) }),
        (o, spot) => { keepOpened(o, spot.at); got.push(o); });
      await flushWords(store, sendWord);
    } finally { running = null; changed(); }
    return got;
  })());
}
