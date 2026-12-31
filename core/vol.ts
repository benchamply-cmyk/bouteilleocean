/** Mouvements de caméra : l'arrivée sur une bouteille à l'ouverture, et le trajet de la carte dessinée d'un endroit à l'autre. Sans dépendance, pour le site et l'app. */
import { distanceKm, type Point } from './geo.ts';

/** Durée de l'arrivée à l'ouverture, en ms, et temps laissé pour voir le monde avant de partir. */
export const ARRIVE_MS = 2600, ARRIVE_WAIT = 450;
/** Hauteur montrée à l'arrivée, en km : la bouteille se voit, et le pays se reconnaît. */
export const ARRIVE_KM = 900;

/** Bouteille où mener la personne à l'ouverture : la plus proche si sa position est déjà connue, sinon la dernière jetée. */
export function landing<B extends Point & { thrown_at: string }>(bottles: B[], me: Point | null): B | null {
  if (!bottles.length) return null;
  return bottles.reduce((a, b) => ((me ? distanceKm(me, b) < distanceKm(me, a) : b.thrown_at > a.thrown_at) ? b : a));
}

/** Vue à plat : centre et hauteur visible, dans la même unité. */
export type Flat = { x: number; y: number; w: number };
/**
 * Chemin entre deux vues, qui prend de la hauteur si elles sont loin l'une de l'autre et garde une vitesse constante à l'œil
 * (van Wijk et Nuij, 2003). `length` mesure ce que l'œil parcourt.
 */
export function flight(a: Flat, b: Flat): { length: number; at: (p: number) => Flat } {
  const rho = Math.SQRT2, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
  if (d < 1e-9 * a.w || d2 === 0) {
    const length = Math.log(b.w / a.w) / rho;
    return { length: Math.abs(length), at: (p) => (p >= 1 ? b : { x: a.x + dx * p, y: a.y + dy * p, w: a.w * Math.exp(rho * p * length) }) };
  }
  // rho² = 2 et rho⁴ = 4 dans la formule d'origine.
  const turn = (w: number, sign: number) => -Math.asinh((b.w * b.w - a.w * a.w + sign * 4 * d2) / (4 * w * d));
  const r0 = turn(a.w, 1), r1 = turn(b.w, -1), length = (r1 - r0) / rho;
  return { length, at: (p) => {
    if (p >= 1) return b;
    const r = rho * p * length + r0, u = (a.w / (2 * d)) * (Math.cosh(r0) * Math.tanh(r) - Math.sinh(r0));
    return { x: a.x + u * dx, y: a.y + u * dy, w: (a.w * Math.cosh(r0)) / Math.cosh(r) };
  } };
}
/** Départ et arrivée en douceur. */
export const ease = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
