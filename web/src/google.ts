import type { Point } from '../../core/geo.ts';
import { LANG, tr } from '../../core/langue.ts';

/** Le strict nécessaire de l'API de Google, chargée seulement si la personne l'a acceptée. */
export type GPoint = { lat: number; lng: number };
type Google = { maps: { importLibrary(name: 'maps3d'): Promise<unknown> } };

let loading: Promise<Google> | null = null;
export function load(key: string): Promise<Google> {
  return (loading ??= new Promise((ok, fail) => {
    const w = window as unknown as { google: Google; carteGooglePrete: () => void };
    const give = () => { clearTimeout(late); loading = null; s.remove(); fail(new Error(tr('La 3D de Google ne se charge pas.'))); };
    // Un bloqueur peut laisser passer le fichier et arrêter la suite : sans délai, l'attente ne finirait jamais.
    const late = setTimeout(give, 20_000);
    w.carteGooglePrete = () => { clearTimeout(late); ok(w.google); };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=quarterly&loading=async&language=${LANG}&callback=carteGooglePrete`;
    s.async = true;
    s.onerror = give;
    document.head.append(s);
  }));
}

export const at = (p: Point): GPoint => ({ lat: p.lat, lng: p.lon });
