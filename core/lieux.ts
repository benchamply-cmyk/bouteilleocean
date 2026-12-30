/** Trouver un endroit à partir de ce que la personne tape ou colle : adresse, coordonnées ou lien Google Maps. */
import { parsePos, type Point } from './geo.ts';
import { LANG, tr } from './langue.ts';

/** Proposition de la recherche. `km` : largeur à montrer autour. */
export type Found = Point & { label: string; detail: string; km: number };
/** Une position lue sur l'appareil, un lien court que seul le serveur peut ouvrir, ou des mots à chercher. */
export type Read = { point: Point } | { short: string } | { text: string };
export const MIN = 3, WAIT = 350;
export const CREDIT = 'https://www.openstreetmap.org/copyright';

const decode = (t: string): string => { try { return decodeURIComponent(t.replace(/\+/g, ' ')); } catch { return t; } };
const pair = (lat: string, lon: string): Point | null => parsePos(`${lat}, ${lon}`);

/** Degrés, minutes, secondes : 48°23'04.6"N 4°29'42.7"W, comme Google Maps les affiche. O est l'ouest en français. */
function parseDms(text: string): Point | null {
  const one = String.raw`(\d{1,3}(?:[.,]\d+)?)\s*°\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['′’]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”]|''|’’)\s*)?`;
  const m = new RegExp(String.raw`^\s*${one}([NS])[\s,]*${one}([EWO])\s*$`, 'i').exec(text);
  if (!m) return null;
  const n = (v?: string) => Number((v ?? '0').replace(',', '.')), deg = (i: number, minus: RegExp) => (n(m[i]) + n(m[i + 1]) / 60 + n(m[i + 2]) / 3600) * (minus.test(m[i + 3]) ? -1 : 1);
  const p = { lat: deg(1, /s/i), lon: deg(5, /[wo]/i) };
  return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
}

/** Lit un texte tapé ou collé. Un lien partagé arrive souvent avec le nom du lieu devant : seul le lien compte. */
export function readPlace(raw: string): Read {
  const text = raw.trim(), here = parsePos(text) ?? parseDms(text);
  if (here) return { point: here };
  const link = /https?:\/\/\S+/i.exec(text)?.[0];
  if (!link) return { text };
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(link)) return { short: link };
  if (!/^https?:\/\/((www|maps)\.)?(google\.[a-z.]{2,6}|apple\.com)\//i.test(link)) return { text: '' };
  const N = String.raw`(-?\d{1,3}(?:\.\d+)?)`, url = link.replace(/%2C/gi, ',').replace(/%2B|%20/gi, '+');
  const param = (names: string) => new RegExp(`[?&](?:${names})=([^&#]*)`, 'i').exec(url)?.[1] ?? '';
  // Le lieu lui-même d'abord ; « @ » n'est que le centre de la carte regardée.
  const pin = [...url.matchAll(new RegExp(`!3d${N}!4d${N}`, 'g'))].at(-1);
  const asked = param('q|query|ll|coordinate|destination|daddr').replace(/^loc:/, '') || (/\/maps\/(?:place|search)\/([^/@?]+)/.exec(url)?.[1] ?? '');
  const said = decode(asked), at = new RegExp(`/@${N},${N}`).exec(url);
  const point = (pin && pair(pin[1], pin[2])) ?? parsePos(said) ?? parseDms(said) ?? (at && pair(at[1], at[2]));
  return point ? { point } : { text: said };
}

type Call = <T>(method: string, path: string, body?: unknown) => Promise<T>;
/** Cherche un endroit. Une position ou un lien complet se lit sans réseau ; le reste passe par le serveur, qui ne transmet que les mots. */
export async function findPlace(api: Call, raw: string): Promise<{ point: Point } | { places: Found[] }> {
  let r = readPlace(raw);
  if ('short' in r) r = readPlace((await api<{ url: string }>('POST', '/lieux', { link: r.short })).url);
  if ('point' in r) return r;
  if ('short' in r || r.text.length < MIN) {
    if (/https?:/i.test(raw)) throw new Error(tr('Ce lien ne donne pas d\'endroit. Écris plutôt l\'adresse.'));
    return { places: [] };
  }
  return api<{ places: Found[] }>('POST', '/lieux', { q: r.text.slice(0, 200), lang: LANG });
}
/** Message d'une recherche qui échoue : sans réseau, dire ce qui marche encore. */
export const placeError = (e: { status?: number; message: string }): string =>
  e.status === 0 ? tr('Pas de réseau pour chercher une adresse. Touche la carte, utilise ta position ou colle des coordonnées.') : e.message;
