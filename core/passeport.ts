import { distanceKm, parseCoasts, type Point, type Ring } from './geo.ts';
import { tr } from './langue.ts';

export type Country = { code: string; rings: Ring[] };
export type Badge = { name: string; detail: string; done: boolean };

/** Lit les pays : une ligne par pays, « CODE:anneau;anneau ». */
export const parseCountries = (src: string): Country[] =>
  src.split('\n').filter(Boolean).map((l) => ({ code: l.slice(0, 2), rings: parseCoasts(l.slice(3)) }));

const inside = (r: Ring, { lat, lon }: Point): boolean => {
  if (lon < r.minLon || lon > r.maxLon || lat < r.minLat || lat > r.maxLat) return false;
  let odd = false;
  for (let i = 0, j = r.pts.length - 1; i < r.pts.length; j = i++) {
    const [xi, yi] = r.pts[i], [xj, yj] = r.pts[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
};

/** Marge en km : le contour des pays est simplifié, une plage ou un port peut tomber juste à côté. */
const SHORE_KM = 12;

/** Vrai si le point est dans l'eau d'après le contour simplifié des pays : une plage peut compter comme la mer, un lac non. */
export const atSea = (countries: Country[], p: Point): boolean => countries.length > 0 && !countries.some((c) => c.rings.filter((r) => inside(r, p)).length % 2 === 1);

/** Pays d'un point, ou null en pleine mer. */
export function countryAt(countries: Country[], p: Point): string | null {
  // Un trou dans un pays (Lesotho, Vatican) est aussi un anneau : un nombre pair d'anneaux veut dire dehors.
  const hit = countries.find((c) => c.rings.filter((r) => inside(r, p)).length % 2 === 1);
  if (hit) return hit.code;
  const kx = 111 * Math.cos((p.lat * Math.PI) / 180), margin = SHORE_KM / 111, marginLon = SHORE_KM / Math.max(kx, 1);
  let best = SHORE_KM, code: string | null = null;
  for (const c of countries) for (const r of c.rings) {
    if (p.lon < r.minLon - marginLon || p.lon > r.maxLon + marginLon || p.lat < r.minLat - margin || p.lat > r.maxLat + margin) continue;
    for (let i = 0, j = r.pts.length - 1; i < r.pts.length; j = i++) {
      const ax = (r.pts[j][0] - p.lon) * kx, ay = (r.pts[j][1] - p.lat) * 111, bx = (r.pts[i][0] - p.lon) * kx, by = (r.pts[i][1] - p.lat) * 111;
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) { best = d; code = c.code; }
    }
  }
  return code;
}

/** Bilan d'une liste de découvertes, dans l'ordre où elles ont été faites. La distance relie chaque bouteille à la suivante à vol d'oiseau. */
export function passport(all: (Point & { far?: boolean })[], countries: Country[]) {
  // Lue à distance, une bouteille est dans le carnet, mais personne ne s'est déplacé.
  const finds = all.filter((f) => !f.far);
  const km = finds.slice(1).reduce((sum, p, i) => sum + distanceKm(finds[i], p), 0);
  const places = finds.map((p) => countryAt(countries, p));
  const codes = [...new Set(places.filter((c) => c !== null))];
  const badges: Badge[] = [
    { name: tr('Première trouvaille'), detail: tr('1 bouteille'), done: finds.length >= 1 },
    { name: tr('Habitué du large'), detail: tr('10 bouteilles'), done: finds.length >= 10 },
    { name: tr('Légende des mers'), detail: tr('50 bouteilles'), done: finds.length >= 50 },
    { name: tr('Passe-frontière'), detail: tr('3 pays'), done: codes.length >= 3 },
    { name: tr('Grand voyage'), detail: tr('1 000 km'), done: km >= 1000 },
    { name: tr('Loin des côtes'), detail: tr('1 bouteille en pleine mer'), done: places.includes(null) },
  ];
  return { km, codes, badges };
}
