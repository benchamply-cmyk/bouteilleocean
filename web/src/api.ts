import type { Point } from '../../core/geo.ts';

export type Place = 'exacte' | 'quartier' | 'region';
export type Shown = 'title' | 'from' | 'body';
export type Kind = 'photo' | 'voix' | 'video';
/** Fichier choisi sur l'appareil, envoyé plus tard. */
export type Attached = { id: string; kind: Kind; size: number };
export type FileView = { id: string; kind: Kind; mime: string; url: string };
export type PublicBottle = Point & {
  once: boolean; expires_at: string | null; hints: number; contents: Partial<Record<Kind, number>>;
  id: string; num: number; title: string; from: string; preview: string; body: string; found: number;
  place: Place; thrown_at: string; arrives_at: string;
};
export type Opened = Point & { id: string; signed: boolean; next: PublicBottle[]; files: FileView[]; num: number; title: string; body: string; from: string; thrown_at: string; receipt: string };
export type Hint = { m: number; text: string };
export type Draft = {
  id: string; title: string; body: string; preview: string; shown: Shown[]; recipient: string;
  lat: number | null; lon: number | null; visibility: 'publique' | 'privee' | null; place: Place; once: boolean; hints: Hint[]; after_id: string; media: Attached[];
};
export type MyBottle = Draft & {
  files?: FileView[];
  num: number | null; found: number; secret: string | null; suspended: boolean;
  status: 'brouillon' | 'en_mer' | 'arrivee' | 'ouverte' | 'finie'; expires_at: string | null; created_at: string; thrown_at: string | null; arrives_at: string | null;
};
export type Letter = Point & {
  status: 'en_mer' | 'ouverte'; num: number; from: string; to: string; place: Place;
  thrown_at: string; arrives_at: string; title?: string; body?: string; files?: FileView[];
};
export type Config = { contact: string; google_maps_key: string; beta: boolean };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const KEY = 'session';
export const session = {
  get: () => localStorage.getItem(KEY),
  set: (t: string | null) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY)),
};

export async function api<T = { ok: true }>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = session.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Pas de réseau. Réessaie dans un instant.');
  }
  const out = await r.json().catch(() => null);
  if (!r.ok || out === null) {
    if (r.status === 401 && token) session.set(null);
    throw new ApiError(r.status, out?.message ?? 'Le serveur ne répond pas. Réessaie plus tard.');
  }
  return out as T;
}

let config: Promise<Config> | null = null;
export const getConfig = (): Promise<Config> => (config ??= api<Config>('GET', '/config').catch((e) => { config = null; throw e; }));
