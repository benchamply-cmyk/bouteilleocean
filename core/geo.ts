/** Calculs de position, sans dépendance : partagés par le site et la future app mobile. */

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

/** Distance à vol d'oiseau. */
export function distanceKm(a: Point, b: Point): number {
  const r = Math.PI / 180;
  const s = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function formatPos({ lat, lon }: Point): string {
  const f = (v: number, plus: string, minus: string) => `${Math.abs(v).toFixed(4).replace('.', ',')}° ${v < 0 ? minus : plus}`;
  return `${f(lat, 'N', 'S')}, ${f(lon, 'E', 'O')}`;
}

/** Lit « 48.3846, -4.4952 », le format copié depuis Google Maps. */
export function parsePos(text: string): Point | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!m) return null;
  const p = { lat: Number(m[1]), lon: Number(m[2]) };
  return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
}

export const googleMapsUrl = ({ lat, lon }: Point): string =>
  `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(4)},${lon.toFixed(4)}`;
