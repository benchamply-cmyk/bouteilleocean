import { Directory, File, Paths } from 'expo-file-system';
import type { FileView, Kind } from '../../core/types.ts';
import { fileUrl } from './api';
import { forget, load, save } from './stock';

/**
 * Bouteilles déjà ouvertes, gardées sur l'appareil pour être relues sans réseau, avec leurs photos et leurs messages vocaux.
 * Les vidéos, trop lourdes, demandent du réseau.
 */
const EXT: Partial<Record<Kind, string>> = { photo: 'jpg', voix: 'm4a' };
type Kept = { files?: FileView[] };
const key = (id: string) => `copie:${id}`;

function place(f: FileView): File | null {
  // L'iPhone choisit son lecteur d'après la fin du nom.
  const ext = f.mime === 'audio/wav' ? 'wav' : EXT[f.kind];
  if (!ext) return null;
  const dir = new Directory(Paths.document, 'copies');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${f.id}.${ext}`);
}

/** Copie gardée. L'adresse des fichiers est recalculée : elle change à chaque mise à jour de l'app. */
export function copyOf<T extends Kept>(id: string): T | null {
  const c = load<{ o: T; until: string | null } | null>(key(id), null);
  if (!c) return null;
  if (c.until && Date.parse(c.until) <= Date.now()) { dropCopy(id); return null; }
  return { ...c.o, files: c.o.files?.map((f) => { const local = place(f); return local?.exists ? { ...f, url: local.uri } : f; }) };
}

/** Garde le texte tout de suite, puis les fichiers un par un. Un fichier manqué sera repris à la prochaine lecture. */
export async function keepCopy(id: string, o: Kept, until: string | null = null): Promise<void> {
  save(key(id), { o, until });
  for (const f of o.files ?? []) {
    const to = place(f);
    if (!to || to.exists) continue;
    // Sous un autre nom jusqu'à la fin : une coupure ne laisse pas un fichier à moitié reçu.
    const part = new File(to.parentDirectory, `${f.id}.part`);
    try {
      if (part.exists) part.delete();
      await File.downloadFileAsync(fileUrl(f.url), part);
      await part.move(to);
    } catch { /* repris plus tard */ }
  }
}

export function dropCopy(id: string): void {
  const c = load<{ o: Kept } | null>(key(id), null);
  for (const f of c?.o.files ?? []) { try { const l = place(f); if (l?.exists) l.delete(); } catch { /* déjà effacé */ } }
  forget(key(id));
}
export const needsNetwork = (files?: FileView[]): boolean => !!files?.some((f) => !f.url.startsWith('file:'));
