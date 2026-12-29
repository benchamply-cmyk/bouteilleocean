/** Calculs de position, sans dépendance : partagés par le site et la future app mobile. */
import { LANG, tr } from './langue.ts';

export type Point = { lat: number; lon: number };
export type Ring = { pts: [number, number][]; minLon: number; maxLon: number; minLat: number; maxLat: number };

/** Ramène une longitude entre -180 et 180. */
export const wrapLon = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Lit les côtes (anneaux séparés par « ; », points « lon,lat » séparés par des espaces). */
export function parseCoasts(src: string): Ring[] {
  return src.split(';').filter(Boolean).map((r) => {
    const pts = r.trim().split(' ').map((p) => p.split(',').map(Number) as [number, number]);
    const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
    return { pts, minLon: Math.min(...lons), maxLon: Math.max(...lons), minLat: Math.min(...lats), maxLat: Math.max(...lats) };
  });
}

export type Box = { minLon: number; maxLon: number; minLat: number; maxLat: number };
/**
 * Partie d'une côte visible dans un cadre, sans les détails plus petits que `step` degrés ni les îles de moins de trois pas.
 * Un continent compte des milliers de points : le dessiner entier à chaque mouvement figerait la carte d'un téléphone.
 */
export function clipRing(q: Ring, b: Box, step: number): [number, number][] {
  if (q.maxLon < b.minLon || q.minLon > b.maxLon || q.maxLat < b.minLat || q.minLat > b.maxLat || Math.max(q.maxLon - q.minLon, q.maxLat - q.minLat) < 3 * step) return [];
  let out = q.pts;
  // Un côté du cadre après l'autre : axe (0 longitude, 1 latitude), limite, et sens gardé.
  for (const [axis, limit, sign] of [[0, b.minLon, 1], [0, b.maxLon, -1], [1, b.minLat, 1], [1, b.maxLat, -1]] as const) {
    const from = out, inside = (p: [number, number]) => (p[axis] - limit) * sign >= 0;
    out = [];
    for (let i = 0; i < from.length; i++) {
      const p = from[i], before = from[(i + from.length - 1) % from.length];
      if (inside(p) !== inside(before)) {
        const t = (limit - before[axis]) / (p[axis] - before[axis]);
        const cut: [number, number] = [before[0] + t * (p[0] - before[0]), before[1] + t * (p[1] - before[1])];
        cut[axis] = limit;
        out.push(cut);
      }
      if (inside(p)) out.push(p);
    }
  }
  const thin: [number, number][] = [];
  for (const p of out) { const last = thin.at(-1); if (!last || Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) >= step) thin.push(p); }
  return thin.length > 2 ? thin : [];
}

/** Distance à vol d'oiseau. */
export function distanceKm(a: Point, b: Point): number {
  const r = Math.PI / 180;
  const s = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Direction à suivre de `a` vers `b`, en degrés depuis le nord géographique. */
export function bearing(a: Point, b: Point): number {
  const r = Math.PI / 180, dLon = (b.lon - a.lon) * r;
  const y = Math.sin(dLon) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos(dLon);
  return (Math.atan2(y, x) / r + 360) % 360;
}
const WINDS = [tr('le nord'), tr('le nord-est'), tr("l'est"), tr('le sud-est'), tr('le sud'), tr('le sud-ouest'), tr("l'ouest"), tr('le nord-ouest')];
export const windOf = (degrees: number): string => WINDS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];

export function formatPos({ lat, lon }: Point): string {
  const f = (v: number, plus: string, minus: string) => `${Math.abs(v).toFixed(4).replace('.', LANG === 'fr' ? ',' : '.')}° ${v < 0 ? minus : plus}`;
  return `${f(lat, 'N', 'S')}, ${f(lon, 'E', LANG === 'fr' ? 'O' : 'W')}`;
}

/** Lit « 48.3846, -4.4952 », le format copié depuis Google Maps. */
export function parsePos(text: string): Point | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!m) return null;
  const p = { lat: Number(m[1]), lon: Number(m[2]) };
  return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
}

/** Points d'un cercle au sol, pour les cartes qui ne savent dessiner que des polygones. */
export function circlePoints({ lat, lon }: Point, km: number, n = 48): Point[] {
  const r = Math.PI / 180, d = km / 6371, a = lat * r;
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n, b = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(t));
    return { lat: b / r, lon: wrapLon(lon + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(b)) / r) };
  });
}

/** Projet Google Earth partagé de Bouteille Ocean : toutes les bouteilles publiques, lues par Google dans /api/carte.kml. */
export const EARTH_PROJECT = 'https://earth.google.com/earth/d/1_lKIoqsLWP-JwZWv2CmPoP6py6DT7aNe?usp=sharing';
/** Flèche des liens externes, en texte : sans le second caractère, l'iPhone la dessine en emoji. */
export const OUT = '↗\uFE0E';

/** Vue 3D du site sur un endroit. Il suit un « # » : le navigateur ne l'envoie pas au serveur. */
export const view3d = ({ lat, lon }: Point, km: number): string =>
  `/carte#3d=${lat.toFixed(3)},${lon.toFixed(3)},${Number(Math.min(20_000, Math.max(0.5, km)).toPrecision(2))}`;
export function read3d(hash: string): { p: Point; km: number } | null {
  const m = /^#3d=(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?),(\d{1,5}(?:\.\d+)?)$/.exec(hash);
  if (!m) return null;
  const p = { lat: Number(m[1]), lon: Number(m[2]) }, km = Number(m[3]);
  return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && km > 0 ? { p, km: Math.min(20_000, km) } : null;
}

export const googleMapsUrl = ({ lat, lon }: Point): string =>
  `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(4)},${lon.toFixed(4)}`;

/** Itinéraire dans Google Maps, depuis l'endroit où se trouve la personne. Sans clé ni facturation. */
export const googleDirectionsUrl = ({ lat, lon }: Point): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(4)},${lon.toFixed(4)}`;

/** Code plus complet (Open Location Code), précis à 14 m : Google Maps le comprend partout dans le monde. Calculé ici, sans réseau. */
export function plusCode({ lat, lon }: Point): string {
  const digits = '23456789CFGHJMPQRVWX', steps = (v: number) => Math.floor(Number((v * 8000).toFixed(3)));
  let y = Math.min(steps(lat + 90), 180 * 8000 - 1), x = steps(wrapLon(lon) + 180), code = '';
  for (let i = 0; i < 5; i++) {
    code = digits[y % 20] + digits[x % 20] + code;
    y = Math.floor(y / 20); x = Math.floor(x / 20);
  }
  return `${code.slice(0, 8)}+${code.slice(8)}`;
}

/** Cadre qui montre tous ces points : son centre et sa hauteur en km, avec une marge. */
export function frame(points: Point[]): { p: Point; km: number } {
  const lats = points.map((q) => q.lat), lons = points.map((q) => points[0].lon + wrapLon(q.lon - points[0].lon));
  const p = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lon: wrapLon((Math.min(...lons) + Math.max(...lons)) / 2) };
  return { p, km: Math.max(1, Math.max(...points.map((q) => distanceKm(p, q))) * 2.8) };
}
