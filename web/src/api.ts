export type * from '../../core/types.ts';
import type { Config } from '../../core/types.ts';
import { trServer, tr } from '../../core/langue.ts';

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
    throw new ApiError(0, tr('Pas de réseau. Réessaie dans un instant.'));
  }
  const out = await r.json().catch(() => null);
  if (!r.ok || out === null) {
    if (r.status === 401 && token) session.set(null);
    throw new ApiError(r.status, out?.message ? trServer(out.message) : tr('Le serveur ne répond pas. Réessaie plus tard.'));
  }
  return out as T;
}

let config: Promise<Config> | null = null;
export const getConfig = (): Promise<Config> => (config ??= api<Config>('GET', '/config').catch((e) => { config = null; throw e; }));
