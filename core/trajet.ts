/**
 * Trajet noté par l'app : un point à chaque ouverture, ou à la demande. Les points restent sur l'appareil jusqu'au retour du réseau.
 * L'heure sert d'identifiant : un renvoi ne crée jamais de doublon.
 */
import { distanceKm, type Point } from './geo.ts';
import type { Store } from './outbox.ts';

/** Heure Unix, en secondes. */
export type Pas = Point & { at: number };
type State = { on: boolean; /** Dernier point noté, même déjà envoyé. */ last: Pas | null; wait: Pas[] };

const KEY = 'trajet';
/** Entre deux points notés tout seuls : une minute de plus au port n'apprend rien. */
const EVERY = 600, FAR_KM = 0.2;
/** Taille d'un envoi, la même limite qu'au serveur. */
export const PAR_ENVOI = 500;
/** Un point moins précis placerait le bateau n'importe où. */
export const PRECIS_M = 1000;

export function readTrajet(s: Store): State {
  const empty: State = { on: false, last: null, wait: [] };
  try { const v = JSON.parse(s.getItem(KEY) ?? 'null') as Partial<State> | null; return v && Array.isArray(v.wait) ? { ...empty, ...v } : empty; } catch { return empty; }
}
const write = (s: Store, t: State): void => s.setItem(KEY, JSON.stringify(t));
export const setTrajet = (s: Store, on: boolean): void => write(s, { ...readTrajet(s), on });
export const clearTrajet = (s: Store): void => write(s, { on: false, last: null, wait: [] });

/** Vrai s'il faut chercher la position à cette ouverture de l'app. */
export const dueTrajet = (s: Store, now: number): boolean => { const t = readTrajet(s); return t.on && (!t.last || Math.abs(now - t.last.at) >= EVERY); };

/** Note un point. Sans geste de la personne, un bateau qui n'a pas bougé n'en ajoute pas. */
export function addPas(s: Store, p: Point, at: number, asked = false): boolean {
  const t = readTrajet(s);
  if (!asked && t.last && distanceKm(t.last, p) < FAR_KM) { write(s, { ...t, last: { ...t.last, at } }); return false; }
  const pas = { lat: Number(p.lat.toFixed(5)), lon: Number(p.lon.toFixed(5)), at: Math.floor(at) };
  write(s, { ...t, last: pas, wait: [...t.wait.filter((q) => q.at !== pas.at), pas] });
  return true;
}

/** Envoie ce qui attend. Le trajet retiré depuis un autre appareil arrête l'enregistrement ici aussi. */
export async function flushTrajet(s: Store, send: (method: string, path: string, body: unknown) => Promise<unknown>): Promise<number> {
  let sent = 0;
  for (;;) {
    const part = readTrajet(s).wait.slice(0, PAR_ENVOI);
    if (!part.length) return sent;
    try { await send('POST', '/trace/points', { points: part.map((p) => [p.lat, p.lon, p.at]) }); } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 404) { clearTrajet(s); return sent; }
      // Refusés pour eux-mêmes : les renvoyer bloquerait tous les suivants.
      if (status !== 422) return sent;
    }
    const gone = new Set(part.map((p) => p.at)), t = readTrajet(s);
    write(s, { ...t, wait: t.wait.filter((p) => !gone.has(p.at)) });
    sent += part.length;
  }
}
