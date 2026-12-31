/** « Guidez-moi » : carte des environs gardée avec une bouteille privée, et tracé de la marche. Le même calcul et le même dessin sur le site et dans l'app, sans réseau. */
import { distanceKm, wrapLon, type Point } from './geo.ts';
import { tr } from './langue.ts';
import { ZONE_M } from './recap.ts';
import type { Guide, GuideShow, Place } from './types.ts';

/** Points d'un tracé, le premier en premier. */
export type Trail = [lat: number, lon: number][];
/** Tracé montré à l'auteur, tel que le serveur le lui donne. */
export type SharedTrail = { found_at: string; points: Trail };
/** Tracé d'une seule liste : le premier point, puis l'écart avec le précédent. En mètres depuis le centre, x vers l'est, y vers le sud. */
type Flat = number[];
/** Dessin reçu du serveur (server/lib/Plan.php). `c` d'une route : 1 grande, 2 petite, 3 chemin, 4 voie ferrée, 5 ligne de bateau. `k` d'un nom : 1 lieu, 2 sommet, 3 eau, 4 rue. */
export type PlanData = Point & {
  r: number; water: Flat[][]; sand: Flat[][]; green: Flat[][]; streams: Flat[][]; roads: { c: number; d: Flat[] }[]; buildings: Flat[][]; names: { t: string; x: number; y: number; k: number }[];
};
export type Xy = { x: number; y: number };

export const GUIDE: Guide = { r: 1000, show: ['chemins', 'batiments', 'noms'] };
/** Rayons proposés, en mètres, les mêmes que dans server/lib/Api.php. */
export const GUIDE_R = [500, 1000, 2000] as const;
export const GUIDE_SHOWS: [GuideShow, string][] = [['chemins', tr('Les rues et les chemins')], ['batiments', tr('Les maisons')], ['noms', tr('Les noms de lieux et de rues')]];
/** Mention demandée par OpenStreetMap, OpenMapTiles et OpenFreeMap. */
export const CREDIT = 'OpenFreeMap © OpenMapTiles, © OpenStreetMap';

/** Du monde vers le dessin, avec les mêmes échelles que le serveur. */
export const local = (o: Point, p: Point): Xy => ({ x: wrapLon(p.lon - o.lon) * 111320 * Math.max(0.01, Math.cos((o.lat * Math.PI) / 180)), y: (o.lat - p.lat) * 110574 });

/** Le téléphone relève sa position sans arrêt : un point tous les 6 m suffit, et un relevé trop vague ferait un zigzag. */
const STEP_KM = 0.006, VAGUE = 60, MAX = 2000;
export function addStep(list: Trail, p: Point & { accuracy: number }): Trail {
  const last = list.at(-1);
  if (p.accuracy > VAGUE || (last && distanceKm({ lat: last[0], lon: last[1] }, p) < STEP_KM)) return list;
  // Très longue marche : un point sur deux est oublié, le début compris reste visible.
  const kept = list.length >= MAX ? list.filter((_, i) => i % 2 === 0) : list;
  return [...kept, [Number(p.lat.toFixed(5)), Number(p.lon.toFixed(5))]];
}
/** Partie du tracé que l'auteur pourra voir : les environs de la bouteille seulement, jamais l'endroit d'où la personne est partie. Le serveur refait ce tri. */
export const nearby = (list: Trail, o: Point & { place: Place }, r: number): Trail => list.filter(([lat, lon]) => distanceKm({ lat, lon }, o) * 1000 <= r + ZONE_M[o.place]);
export const lengthKm = (t: Trail): number => t.reduce((all, [lat, lon], i) => (i ? all + distanceKm({ lat: t[i - 1][0], lon: t[i - 1][1] }, { lat, lon }) : 0), 0);

/** Fenêtre montrée : son centre et la demi-largeur, en mètres. */
export type View = Xy & { half: number };
const CLOSE = 60;
/** Tout ce qui compte à l'écran, avec une marge. Un point hors de la carte n'y entre pas : elle resterait vide. */
export function fit(plan: Pick<PlanData, 'r'>, points: Xy[]): View {
  const seen = points.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.y)) <= plan.r), xs = seen.map((p) => p.x), ys = seen.map((p) => p.y);
  if (!seen.length) return { x: 0, y: 0, half: plan.r / 2 };
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return inside(plan, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, half: Math.max(CLOSE * 2, Math.max(x1 - x0, y1 - y0) * 0.68) });
}
/** Garde la fenêtre sur la carte. */
export function inside({ r }: Pick<PlanData, 'r'>, v: View): View {
  const half = Math.min(r, Math.max(CLOSE, v.half)), free = r - half * 0.5;
  return { half, x: Math.min(free, Math.max(-free, v.x)), y: Math.min(free, Math.max(-free, v.y)) };
}

const line = (f: Flat): string => { let x = 0, y = 0, d = ''; for (let i = 0; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; d += `${i ? 'L' : 'M'}${x} ${y}`; } return d; };
// Deux tuiles voisines se recouvrent un peu : le remplissage doit être « nonzero », sinon ce qui est en double se troue. Les trous des tuiles tournent à l'envers, ils restent vides.
const all = (list: Flat[][]): string => list.map((s) => s.map((f) => `${line(f)}Z`).join('')).join('');
export const trailPath = (o: Point, t: Trail): string => t.map(([lat, lon], i) => { const p = local(o, { lat, lon }); return `${i ? 'L' : 'M'}${Math.round(p.x)} ${Math.round(p.y)}`; }).join('');

/** Un tracé à dessiner. `w` et `dash` sont en points d'écran : l'épaisseur ne change pas avec le zoom. */
export type Stroke = { d: string; fill?: string; stroke?: string; w?: number; dash?: number[] };
export const COLORS = {
  jour: { terre: '#FFF6D8', mer: '#8CC7D8', sable: '#FFE08A', vert: '#CFE3AE', maison: '#DDCB94', bord: '#C2AC66', rue: '#FFFFFF', sentier: '#7A5A1E', rail: '#6F7F86', nom: '#12485F', halo: '#FFF6D8' },
  nuit: { terre: '#0F4154', mer: '#042230', sable: '#3A5A52', vert: '#17503F', maison: '#28637A', bord: '#0A2F3E', rue: '#5E93A6', sentier: '#E9CF7A', rail: '#A9C6D1', nom: '#FFFFFF', halo: '#042230' },
};
/** Couches de la carte, du fond vers le dessus. */
export function layers(plan: PlanData, night: boolean): Stroke[] {
  const k = COLORS[night ? 'nuit' : 'jour'], road = (c: number) => plan.roads.filter((r) => r.c === c).map((r) => r.d.map(line).join('')).join('');
  const [big, small, path, rail, boat] = [1, 2, 3, 4, 5].map(road);
  const list: Stroke[] = [
    { d: all(plan.green), fill: k.vert }, { d: all(plan.sand), fill: k.sable }, { d: all(plan.water), fill: k.mer },
    { d: plan.streams.map((s) => s.map(line).join('')).join(''), stroke: k.mer, w: 2.5 }, { d: all(plan.buildings), fill: k.maison },
    { d: path, stroke: k.sentier, w: 2, dash: [5, 4] }, { d: small, stroke: k.bord, w: 6 }, { d: big, stroke: k.bord, w: 9 }, { d: small, stroke: k.rue, w: 4 }, { d: big, stroke: k.rue, w: 7 },
    { d: rail, stroke: k.rail, w: 2 }, { d: boat, stroke: k.nom, w: 1.5, dash: [6, 6] }];
  return list.filter((s) => s.d);
}

/** Noms qui tiennent sans se toucher, du plus utile au moins utile. `mpp` : mètres par point d'écran. Les rues n'apparaissent que de près. */
export function labels(plan: PlanData, v: View, mpp: number, tall: number): (PlanData['names'][number] & { size: number })[] {
  const out: (PlanData['names'][number] & { size: number; w: number })[] = [];
  for (const n of plan.names) {
    const size = n.k === 4 ? 12 : 15, w = n.t.length * size * 0.56 * mpp, h = size * 1.4 * mpp;
    if ((n.k === 4 && mpp > 2.5) || Math.abs(n.x - v.x) + w / 2 > v.half || Math.abs(n.y - v.y) > tall) continue;
    if (out.some((o) => Math.abs(o.x - n.x) < (o.w + w) / 2 && Math.abs(o.y - n.y) < h)) continue;
    out.push({ ...n, size, w });
  }
  return out;
}
