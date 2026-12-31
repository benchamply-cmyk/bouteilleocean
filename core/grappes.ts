/** Regroupe les bouteilles trop proches pour être vues séparément. */
import { distanceKm, wrapLon, type Point } from './geo.ts';

export type Group<T> = Point & { items: T[] };

/** Écart, en pixels, sous lequel deux bouteilles se cachent. */
const GAP = 44;
const mercY = (lat: number): number => 0.5 - Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)) / (2 * Math.PI);

/** `world` : largeur du monde entier, en pixels, à ce niveau de zoom. `alone` : bouteille toujours montrée seule. */
export function groups<T extends Point & { id: string }>(list: T[], world: number, alone?: string): Group<T>[] {
  const out: (Group<T> & { x: number; y: number })[] = [], cells = new Map<string, typeof out>(), last = Math.floor(world / GAP);
  for (const m of list) {
    const x = ((wrapLon(m.lon) + 180) / 360) * world, y = mercY(m.lat) * world, cx = Math.floor(x / GAP), cy = Math.floor(y / GAP);
    let near: (typeof out)[number] | undefined, best = GAP;
    // De part et d'autre du 180e méridien, les bouteilles sont voisines aussi.
    if (m.id !== alone) for (const i of [cx - 1, cx, cx + 1]) for (let j = cy - 1; j <= cy + 1; j++) for (const g of cells.get(`${i < 0 ? last : i > last ? 0 : i} ${j}`) ?? []) {
      const dx = Math.abs(g.x - x), d = Math.hypot(Math.min(dx, world - dx), g.y - y);
      if (d < best) { best = d; near = g; }
    }
    if (near) { near.items.push(m); continue; }
    const g = { lat: m.lat, lon: m.lon, items: [m], x, y };
    out.push(g);
    if (m.id !== alone) { const k = `${cx} ${cy}`, c = cells.get(k); if (c) c.push(g); else cells.set(k, [g]); }
  }
  return out.map(({ lat, lon, items }) => ({ lat, lon, items }));
}

/** Les bouteilles ouvertes ne se regroupent pas et ne comptent pas dans les nombres : seules celles qui restent à trouver le font. */
export const apart = <T extends { done?: boolean }>(list: T[]): { whole: T[]; broken: T[] } => ({ whole: list.filter((m) => !m.done), broken: list.filter((m) => m.done) });

/** Zoom arrondi à la demi-puissance de deux : les groupes ne changent pas à chaque pixel. */
export const step = (world: number): number => 2 ** (Math.round(Math.log2(Math.max(1, world)) * 2) / 2);

/** Groupes gardés d'un dessin à l'autre, tant que ni la liste ni le zoom ne changent. */
export function grouper<T extends Point & { id: string }>(): (list: T[], world: number, alone?: string) => Group<T>[] {
  let known: { list: T[]; world: number; alone?: string; out: Group<T>[] } | null = null;
  return (list, world, alone) => {
    const w = step(world);
    if (!known || known.list !== list || known.world !== w || known.alone !== alone) known = { list, world: w, alone, out: groups(list, w, alone) };
    return known.out;
  };
}

/** Rayon d'un groupe, en km autour de son point. */
export const reach = <T extends Point>(g: Group<T>): number => Math.max(...g.items.map((m) => distanceKm(g, m)));
/** Vrai si zoomer ne séparerait pas ces bouteilles : elles sont au même endroit, il faut une liste. */
export const stacked = <T extends Point>(g: Group<T>): boolean => reach(g) < 0.015;
/** Hauteur à regarder, en km, pour voir les bouteilles d'un groupe séparément. */
export const opening = <T extends Point>(g: Group<T>, now: number): number => Math.max(0.15, Math.min(now / 3, reach(g) * 2.6));
