/** Page publique du voyage : ce que donne le serveur, et ce qui s'en déduit. Le retard est déjà appliqué par le serveur. */
import { distanceKm, type Point } from './geo.ts';
import { LANG } from './langue.ts';
import type { TraceView } from './trace.ts';

/** `to` : dernière heure notée à cet endroit. `name` : ville la plus proche, vide si elle n'est pas connue. */
export type Stop = Point & { from: number; to: number; name: string };
/** `id` absent : bouteille terminée, placée à une dizaine de kilomètres près. */
export type TripBottle = Point & { id: string | null; at: number };
export type Trip = TraceView & { name: string; delay: number; /** Heure Unix du départ. */ start: number; over: boolean; stops: Stop[]; bottles: TripBottle[] };
/** Dates choisies par la personne qui publie, au format AAAA-MM-JJ. */
export type TripDates = { start: string | null; end: string | null };

const KM = 1.852;
/** Au-delà, le bateau a quitté l'escale : la légende dit qu'il est en mer. */
const LEFT_NM = 25;

/** La route d'un seul tenant : points dans l'ordre, avec les milles déjà parcourus. Les points trop serrés pour se voir sont sautés. */
export type Course = { points: Point[]; at: number[]; miles: number[]; total: number };
export function course(t: TraceView): Course {
  const all = t.lines.flatMap((l) => l.points.map(([lat, lon], i) => ({ lat, lon, at: l.times?.[i] ?? 0 }))).sort((a, b) => a.at - b.at);
  if (!all.length && t.last) all.push(t.last);
  const c: Course = { points: [], at: [], miles: [], total: 0 };
  all.forEach((p, i) => {
    const before = c.points[c.points.length - 1], nm = before ? distanceKm(before, p) / KM : 0;
    if (before && nm < 0.3 && i < all.length - 1) return;
    c.total += nm;
    c.points.push({ lat: p.lat, lon: p.lon }); c.at.push(p.at); c.miles.push(c.total);
  });
  return c;
}

/** Valeur de `to` là où `from` vaut `x`, entre deux points. Les deux listes montent. */
function read(from: number[], to: number[], x: number): number {
  const i = from.findIndex((v) => v >= x);
  if (i < 0) return to[to.length - 1] ?? 0;
  if (!i) return to[0];
  const span = from[i] - from[i - 1];
  return to[i - 1] + (span ? (x - from[i - 1]) / span : 1) * (to[i] - to[i - 1]);
}
export const milesAt = (c: Course, at: number): number => read(c.at, c.miles, at);
export const timeAt = (c: Course, miles: number): number => read(c.miles, c.at, miles);

/** Position comme sur une carte marine, en degrés et minutes. */
export function marine({ lat, lon }: Point): string {
  const one = (x: number, plus: string, minus: string) => { const m = Math.round(Math.abs(x) * 60); return `${Math.floor(m / 60)}°\u00a0${String(m % 60).padStart(2, '0')}′\u00a0${x < 0 ? minus : plus}`; };
  return `${one(lat, 'N', 'S')}, ${one(lon, 'E', LANG === 'fr' ? 'O' : 'W')}`;
}

/** Jour du voyage : le jour du départ est le jour 1. */
export const dayOf = (start: number, at: number): number => Math.max(1, Math.floor((at - start) / 86400) + 1);

/** L'escale où se trouve le bateau après `miles` milles, ou la dernière quittée ; `sea` une fois au large. */
export function stopAt(t: Trip, c: Course, miles: number): { stop: Stop | null; sea: boolean } {
  let stop: Stop | null = null;
  for (const s of t.stops) if (milesAt(c, s.from) <= miles + 0.5) stop = s;
  if (!stop) return { stop, sea: true };
  const next = t.stops[t.stops.indexOf(stop) + 1];
  const off = miles - milesAt(c, stop.to);
  return { stop, sea: off > LEFT_NM && (!next || milesAt(c, next.from) - miles > 1) };
}
