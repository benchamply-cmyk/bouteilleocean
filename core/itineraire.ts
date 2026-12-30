/** Itinéraire tracé dans l'app : le serveur le demande à Google, l'app le dessine. */
import { distanceKm, type Point } from './geo.ts';
import { tr } from './langue.ts';

export type Route = { /** Tracé compressé par Google. */ line: string; m: number; s: number };

/** Lit un tracé « encoded polyline » de Google : des écarts en cent-millièmes de degré, par groupes de 5 bits. */
export function decodeLine(line: string): Point[] {
  const out: Point[] = [];
  let i = 0, lat = 0, lon = 0;
  const step = () => {
    let bits = 0, shift = 0, c;
    do { c = line.charCodeAt(i++) - 63; bits |= (c & 31) << shift; shift += 5; } while (c >= 32 && i < line.length);
    return bits & 1 ? ~(bits >> 1) : bits >> 1;
  };
  while (i < line.length) { lat += step(); lon += step(); out.push({ lat: lat / 1e5, lon: lon / 1e5 }); }
  return out;
}

export function duration(s: number): string {
  const min = Math.max(1, Math.round(s / 60)), h = Math.floor(min / 60);
  return h ? tr`${h} h ${String(min % 60).padStart(2, '0')}` : tr`${min} min`;
}

/** À pied quand c'est assez près, en voiture sinon. */
export const onFoot = (from: Point, to: Point): boolean => distanceKm(from, to) < 3;

/** Guidage vocal de Google Maps, avec le même moyen de transport. */
export const guidanceUrl = ({ lat, lon }: Point, walk: boolean): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(4)},${lon.toFixed(4)}&travelmode=${walk ? 'walking' : 'driving'}&dir_action=navigate`;
