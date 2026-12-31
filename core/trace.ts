/** Trace d'un bateau : des tronçons mesurés, en trait plein, et estimés, en pointillé. */
import { wrapLon, type Point } from './geo.ts';

/** Points en [latitude, longitude], pour un envoi léger. */
export type TraceLine = { estimated: boolean; points: [number, number][]; /** Heure Unix de chaque point. */ times?: number[] };
export type TraceView = { lines: TraceLine[]; from: string | null; to: string | null; /** Dernière position montrée, avec son heure Unix. */ last?: (Point & { at: number }) | null };
/** Trace du compte connecté. `secret` : lien de partage, absent tant que la personne ne l'a pas créé. */
export type MyTrace = TraceView & { updated_at: string; secret: string | null; delay: number };
/** Ce que montre un lien de partage. */
export type SharedTrace = TraceView & { name: string; delay: number };

/** Jours récents qu'un lien ne montre pas, sauf demande contraire. */
export const DELAY = 3;

/** Points d'un tronçon, longitudes suivies : elles dépassent 180° plutôt que de sauter d'un bord à l'autre de la carte. */
export function unrolled(line: TraceLine): Point[] {
  let lon = line.points[0]?.[1] ?? 0;
  return line.points.map(([lat, l]) => ({ lat, lon: (lon += wrapLon(l - lon)) }));
}
export const pointsOf = (t: TraceView): Point[] => t.lines.length || !t.last ? t.lines.flatMap((l) => l.points.map(([lat, lon]) => ({ lat, lon }))) : [t.last];
