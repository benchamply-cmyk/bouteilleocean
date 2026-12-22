import type { Point } from '../../core/geo.ts';
import { motifOf, PIN, pinSvg } from '../../core/timbres.ts';
import type { MapEvents, MapView, Marker } from './map.ts';

/** Le strict nécessaire de l'API Google Maps, chargée seulement si la personne l'a acceptée. */
type GMap = { setCenter(p: GPoint): void; setZoom(z: number): void; getZoom(): number; addListener(e: string, f: (e: { latLng: { lat(): number; lng(): number } }) => void): void };
type GPoint = { lat: number; lng: number };
type GLayer = { setMap(m: GMap | null): void; addListener(e: string, f: () => void): void };
type Google = { maps: {
  Map: new (el: HTMLElement, o: object) => GMap;
  Marker: new (o: object) => GLayer; Circle: new (o: object) => GLayer;
  Size: new (w: number, h: number) => object; Point: new (x: number, y: number) => object;
  SymbolPath: { CIRCLE: number };
} };

let loading: Promise<Google> | null = null;
function load(key: string): Promise<Google> {
  return (loading ??= new Promise((ok, fail) => {
    const w = window as unknown as { google: Google; carteGooglePrete: () => void };
    w.carteGooglePrete = () => ok(w.google);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=quarterly&loading=async&language=fr&callback=carteGooglePrete`;
    s.async = true;
    s.onerror = () => { loading = null; s.remove(); fail(new Error('Google Maps ne se charge pas.')); };
    document.head.append(s);
  }));
}

const at = (p: Point): GPoint => ({ lat: p.lat, lng: p.lon });

/** `refused` est appelé si Google rejette la clé, ce qu'il n'annonce qu'après avoir affiché la carte. */
export async function googleMap(key: string, ev: MapEvents, refused: () => void): Promise<MapView> {
  (window as unknown as { gm_authFailure: () => void }).gm_authFailure = refused;
  const g = (await load(key)).maps;
  const el = document.createElement('div');
  el.className = 'carte';
  const map = new g.Map(el, { center: { lat: 30, lng: 10 }, zoom: 3, minZoom: 2, mapTypeId: 'hybrid', streetViewControl: false, clickableIcons: false, gestureHandling: 'greedy' });
  map.addListener('click', (e) => ev.onPick?.({ lat: e.latLng.lat(), lon: e.latLng.lng() }));
  let layers: GLayer[] = [], me: GLayer | null = null;
  return {
    el,
    setMarkers(markers: Marker[], selected?: string) {
      layers.forEach((l) => l.setMap(null));
      layers = markers.flatMap((m) => {
        const k = m.id === selected ? 1.4 : 1, width = PIN.width * k, height = PIN.height * k;
        const pin = new g.Marker({ map, position: at(m), title: m.label, zIndex: m.id === selected ? 2 : 1,
          icon: { url: `data:image/svg+xml,${encodeURIComponent(pinSvg(motifOf(m.id, m.label)))}`, scaledSize: new g.Size(width, height), anchor: new g.Point(width / 2, height) } });
        pin.addListener('click', () => ev.onSelect?.(m.id));
        if (!m.radius) return [pin];
        return [pin, new g.Circle({ map, center: at(m), radius: m.radius * 1000, clickable: false, fillColor: '#FFD447', fillOpacity: 0.3, strokeColor: '#FFD447', strokeWeight: 3 })];
      });
    },
    setUser(p) {
      me?.setMap(null);
      me = p ? new g.Marker({ map, position: at(p), title: 'Toi', icon: { path: g.SymbolPath.CIRCLE, scale: 7, fillColor: '#063A4F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } }) : null;
    },
    center(p, zoom = 40) { map.setCenter(at(p)); map.setZoom(Math.max(map.getZoom(), zoom >= 1000 ? 17 : zoom >= 40 ? 9 : 5)); },
  };
}
