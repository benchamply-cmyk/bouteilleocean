import { randomUUID } from 'expo-crypto';
import { fetch } from 'expo/fetch';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Share } from 'react-native';
import type { Attached, Kind } from '../../core/types.ts';
import { api, ApiError, SITE } from './api';
import { tr } from '../../core/langue.ts';

// ---------- Fichiers gardés sur l'appareil jusqu'à leur envoi ----------

const MAX: Record<Kind, number> = { photo: 15e6, voix: 6e6, video: 80e6 };
const EXT: Record<Kind, string> = { photo: 'jpg', voix: 'm4a', video: 'mp4' };

/** L'adresse complète change à chaque mise à jour de l'app : elle est toujours recalculée. */
export function localFile(a: { id: string; kind: Kind }): File {
  const dir = new Directory(Paths.document, 'fichiers');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${a.id}.${EXT[a.kind]}`);
}
export function dropFile(a: { id: string; kind: Kind }): void {
  try { const f = localFile(a); if (f.exists) f.delete(); } catch { /* déjà effacé */ }
}

export async function keepFile(kind: Kind, uri: string): Promise<Attached> {
  const from = new File(uri), size = from.size;
  if (size > MAX[kind]) throw new Error(tr`Fichier trop gros : ${MAX[kind] / 1e6} Mo au plus.`);
  const a = { id: randomUUID(), kind, size };
  await from.copy(localFile(a));
  return a;
}

/** Propose d'enregistrer ou d'envoyer un texte comme fichier. iPhone seulement : Android ne partage pas un fichier ainsi. */
export async function shareText(name: string, text: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  try { await Share.share({ url: file.uri }); } finally { file.delete(); }
}

/** Propose de partager une image PNG, reçue en base64. iPhone seulement, comme shareText. */
export async function shareImage(name: string, base64: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  try { await Share.share({ url: file.uri }); } finally { file.delete(); }
}

/** Réduit la photo sur l'appareil. La redessiner retire aussi le lieu et la date de prise de vue. */
export async function shrinkPhoto(uri: string, width: number, height: number): Promise<string> {
  const image = ImageManipulator.manipulate(uri), k = 2000 / Math.max(width, height, 1);
  if (k < 1) image.resize({ width: Math.round(width * k), height: Math.round(height * k) });
  return (await (await image.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.84 })).uri;
}

// ---------- Envoi en morceaux, repris là où il s'est arrêté ----------

type Progress = { received: number; ready: boolean };

async function sendChunk(url: string, body: Uint8Array<ArrayBuffer>): Promise<Progress> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 90_000);
  try {
    const r = await fetch(url, { method: 'PUT', body, headers: { 'Content-Type': 'application/octet-stream' }, signal: stop.signal })
      .catch(() => { throw new ApiError(0, tr('Réseau coupé pendant l\'envoi. Il reprendra où il en était.')); });
    const out = await r.json().catch(() => null) as (Progress & { message?: string }) | null;
    if (!r.ok || !out) throw new ApiError(r.status, out?.message ?? tr('Le serveur ne répond pas. Réessaie plus tard.'));
    return out;
  } finally { clearTimeout(timer); }
}

export async function upload(path: string, a: Attached, more: object = {}, tell: (part: number) => void = () => {}): Promise<void> {
  const s = await api<Progress & { key: string; chunk: number }>('POST', path, { ...a, ...more });
  let at: Progress = s;
  if (!at.ready) {
    const file = localFile(a);
    if (!file.exists) throw new ApiError(422, tr('Un fichier a disparu de cet appareil. Retire-le de la bouteille puis ajoute-le de nouveau.'));
    const handle = file.open();
    try {
      while (!at.ready) {
        const before = at.received;
        handle.offset = before;
        at = await sendChunk(`${SITE}/api/media/${a.id}/${s.key}/${before}`, await handle.readBytes(Math.min(s.chunk, a.size - before)));
        if (!at.ready && at.received === before) throw new ApiError(500, tr('L\'envoi n\'avance pas. Réessaie plus tard.'));
        tell(at.received / a.size);
      }
    } finally { handle.close(); }
  }
}

const PART: Record<Kind, [string, string]> = { photo: ['photo', 'photos'], voix: [tr('message vocal'), tr('messages vocaux')], video: [tr('vidéo'), tr('vidéos')] };
export const contents = (c: Partial<Record<Kind, number>>): string =>
  (Object.entries(c) as [Kind, number][]).map(([k, n]) => `${n} ${PART[k][n > 1 ? 1 : 0]}`).join(', ');
