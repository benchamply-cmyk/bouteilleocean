import { changed, session } from './stock';
import { OLD_SITE_URL, SITE_URL } from '../../core/liens.ts';
import type { Config } from '../../core/types.ts';
import { trServer, tr } from '../../core/langue.ts';

/** Seul serveur de l'app, avec le globe et l'image d'une trouvaille. Il garde l'adresse d'avant Bottle Earth : l'app marche donc avant, pendant et après le changement de domaine. EXPO_PUBLIC_SITE sert aux essais avec un serveur local. */
export const SITE = process.env.EXPO_PUBLIC_SITE ?? OLD_SITE_URL;
/** Adresse des liens montrés ou envoyés. */
export const LINKS = process.env.EXPO_PUBLIC_SITE ?? SITE_URL;
/** Les fichiers arrivent avec une adresse relative au site. */
export const fileUrl = (url: string): string => (url.startsWith('/') ? SITE + url : url);

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Vrai après un appel resté sans aucune réponse, jusqu'au prochain qui aboutit. Un serveur en panne répond quand même, par le site. */
let silent = false;
export const lastCallFailed = (): boolean => silent;
const heard = (yes: boolean): void => { if (silent === yes) { silent = !yes; changed(); } };

export async function api<T = { ok: true }>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = session.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 30_000);
  let status = 0, out: unknown = null;
  try {
    const r = await fetch(`${SITE}/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: stop.signal });
    status = r.status;
    heard(true);
    out = await r.json().catch(() => null);
  } catch {
    heard(false);
    throw new ApiError(0, tr('Pas de réseau. Réessaie dans un instant.'));
  } finally { clearTimeout(timer); }
  if (status < 200 || status > 299 || out === null) {
    // « session » : connexion finie ou retirée. Un autre refus ne déconnecte pas, et une réponse tardive n'efface pas une nouvelle connexion.
    if ((out as { error?: string } | null)?.error === 'session' && session.get() === token) session.set(null);
    throw new ApiError(status, (out as { message?: string } | null)?.message ? trServer((out as { message: string }).message) : tr('Le serveur ne répond pas. Réessaie plus tard.'));
  }
  return out as T;
}

export const getConfig = (): Promise<Config> => api<Config>('GET', '/config');
