/**
 * Bouteilles jetées sans réseau. Elles sont gardées sur l'appareil avec l'endroit et l'heure du dépôt,
 * puis envoyées au retour du réseau. L'identifiant vient de l'appareil : un renvoi ne crée jamais de doublon.
 */
export type Waiting<D extends { id: string } = { id: string }> = { draft: D; opens_at: string | null; expires_at: string | null; name: string; dropped_at: string; error?: string };
export type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
export type Send = (method: string, path: string, body: unknown) => Promise<unknown>;

const KEY = 'en-attente';

export function readOutbox<D extends { id: string }>(s: Store): Waiting<D>[] {
  try { const v = JSON.parse(s.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
const write = (s: Store, list: Waiting[]) => s.setItem(KEY, JSON.stringify(list));

export function enqueue(s: Store, w: Waiting): void { write(s, [...readOutbox(s).filter((q) => q.draft.id !== w.draft.id), w]); }
export function dequeue(s: Store, id: string): void { write(s, readOutbox(s).filter((q) => q.draft.id !== id)); }

/** Envoie une bouteille. Si une réponse s'est perdue la fois d'avant, elle est déjà jetée (409) et le second appel la retrouve. */
export async function publish(send: Send, w: Waiting, files: (w: Waiting) => Promise<void> = async () => {}): Promise<unknown> {
  if (w.name.trim()) await send('PATCH', '/me', { name: w.name });
  try {
    await send('PUT', `/bottles/${w.draft.id}`, w.draft);
    await files(w);
  } catch (e) { if ((e as { status?: number }).status !== 409) throw e; }
  return send('POST', `/bottles/${w.draft.id}/throw`, { opens_at: w.opens_at, expires_at: w.expires_at, dropped_at: w.dropped_at });
}

/** Le serveur a refusé la bouteille elle-même : la renvoyer telle quelle ne servirait à rien. */
const refused = (status?: number) => status !== undefined && [400, 404, 409, 413, 422].includes(status);

type Sized = { after_id?: string; media?: { size: number }[] };
/** Les plus légères d'abord : une vidéo ne retient pas les autres quand le réseau est faible. Une étape de parcours part toujours après la précédente. */
export function lightFirst(list: Waiting[]): Waiting[] {
  const by = new Map(list.map((w) => [w.draft.id, w]));
  const weigh = (w: Waiting, seen: string[] = []): [number, number] => {
    const d = w.draft as Waiting['draft'] & Sized, own = (d.media ?? []).reduce((n, m) => n + m.size, 0);
    const before = d.after_id && !seen.includes(d.id) ? by.get(d.after_id) : undefined;
    if (!before) return [own, 0];
    const [size, depth] = weigh(before, [...seen, d.id]);
    return own > size ? [own, depth + 1] : [size, depth + 1];
  };
  return list.map((w) => ({ w, k: weigh(w) })).sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1]).map((x) => x.w);
}

/** Tente d'envoyer tout ce qui attend. S'arrête au premier problème de réseau, de connexion ou de serveur. */
export async function flush(s: Store, send: Send, files?: (w: Waiting) => Promise<void>): Promise<number> {
  let sent = 0;
  for (const w of lightFirst(readOutbox(s))) {
    if (w.error) continue;
    try {
      await publish(send, w, files);
      dequeue(s, w.draft.id);
      sent++;
    } catch (e) {
      if (!refused((e as { status?: number }).status)) break;
      if (readOutbox(s).some((q) => q.draft.id === w.draft.id)) enqueue(s, { ...w, error: (e as Error).message });
    }
  }
  return sent;
}
