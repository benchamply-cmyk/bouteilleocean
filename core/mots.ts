/** Mots laissés à l'auteur d'une bouteille sans réseau : gardés avec leur photo, envoyés au retour. */
import type { Store } from './outbox.ts';
import type { Attached } from './types.ts';

export type Word = { id: string; title: string; receipt: string; note: string; name: string; photo: Attached | null; /** Lien privé de la bouteille. Absent : elle est sur la carte. */ path?: string; error?: string };

const KEY = 'mots';
export function readWords(s: Store): Word[] {
  try { const v = JSON.parse(s.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
const write = (s: Store, list: Word[]) => s.setItem(KEY, JSON.stringify(list));
export const addWord = (s: Store, w: Word): void => write(s, [...readWords(s).filter((q) => q.id !== w.id), w]);
export const dropWord = (s: Store, id: string): void => write(s, readWords(s).filter((q) => q.id !== id));

/** S'arrête au premier problème de réseau ou de serveur. Un mot refusé reste, avec la raison. */
export async function flushWords(s: Store, send: (w: Word) => Promise<unknown>): Promise<number> {
  let n = 0;
  for (const w of readWords(s)) {
    if (w.error) continue;
    try { await send(w); dropWord(s, w.id); n++; } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === undefined || ![400, 403, 404, 409, 413, 422].includes(status)) break;
      addWord(s, { ...w, error: (e as Error).message });
    }
  }
  return n;
}
