/** Toutes les bouteilles depuis le début : de petits points de plus en plus nombreux, et leur nombre. */
import type { Point } from './geo.ts';

/** Jours comptés depuis le 1er janvier 1970. `points` : [lat, lon, jour du jet, jour de la première ouverture ou 0], par jour de jet. `days` : [jour, jetées, ouvertes], privées comprises. */
export type Depuis = { points: [number, number, number, number][]; days: [number, number, number][] };
/** Petit point sur la carte. `key` ne change pas d'un jour à l'autre. */
export type Dot = Point & { key: string; opened: boolean };

export const dayOf = (ms: number): number => Math.floor(ms / 86_400_000);
export const dateOf = (day: number): string => new Date(day * 86_400_000).toISOString();
export const firstDay = (d: Depuis): number | null => d.days[0]?.[0] ?? null;

/** Ce qui se voyait à la fin de ce jour. */
export const dotsAt = (d: Depuis, day: number): Dot[] => d.points.flatMap(([lat, lon, thrown, opened], i) => (thrown > day ? [] : [{ lat, lon, key: String(i), opened: opened > 0 && opened <= day }]));
export function countsAt(d: Depuis, day: number): { thrown: number; opened: number } {
  let thrown = 0, opened = 0;
  for (const [at, t, o] of d.days) if (at <= day) { thrown += t; opened += o; }
  return { thrown, opened };
}
/** Jours montrés par la relecture : le premier, le dernier, et au plus `max` étapes. */
export function steps(first: number, last: number, max = 60): number[] {
  const n = Math.min(max, Math.max(1, last - first + 1));
  return n === 1 ? [last] : Array.from({ length: n }, (_, i) => Math.round(first + ((last - first) * i) / (n - 1)));
}

/** Couleurs des points, les mêmes partout : jetée, puis ouverte. */
export const TEINTE = { jetee: '#ECC55C', ouverte: '#FF9270' } as const;
/** Au-delà de `max`, les points voisins se confondent : le globe ne saurait pas en porter des milliers. Une case où l'une est ouverte prend sa couleur. */
export function thin(dots: Dot[], max: number): Dot[] {
  for (let cell = 0.05, out = dots; ; cell *= 2) {
    if (out.length <= max || cell > 90) return out;
    const by = new Map<string, Dot>();
    for (const d of dots) {
      const key = `${Math.round(d.lat / cell)} ${Math.round(d.lon / cell)}`, old = by.get(key);
      if (!old || (d.opened && !old.opened)) by.set(key, { ...d, key: `${cell} ${key}` });
    }
    out = [...by.values()];
  }
}
