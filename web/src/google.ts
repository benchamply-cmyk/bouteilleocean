import type { Point } from '../../core/geo.ts';
import { PIN } from '../../core/affiche.ts';
import { grouper } from '../../core/grappes.ts';
import { controls, GROUP, groupName, openGroup, pinUrl, type MapEvents, type MapView, type Marker, type Sight } from './map.ts';

/** Le strict nécessaire de l'API Google Maps, chargée seulement si la personne l'a acceptée. */
type GMap = { setCenter(p: GPoint): void; getCenter(): { lat(): number; lng(): number }; setZoom(z: number): void; getZoom(): number; setMapTypeId(t: Flat): void; addListener(e: 'click' | 'zoom_changed', f: (e: { latLng: { lat(): number; lng(): number } }) => void): void };
export type GPoint = { lat: number; lng: number };
type GLayer = { setMap(m: GMap | null): void; addListener(e: string, f: () => void): void };
type Google = { maps: {
  importLibrary(name: 'maps3d'): Promise<unknown>;
  Map: new (el: HTMLElement, o: object) => GMap;
  Marker: new (o: object) => GLayer; Circle: new (o: object) => GLayer;
  Size: new (w: number, h: number) => object; Point: new (x: number, y: number) => object;
  SymbolPath: { CIRCLE: number };
} };

/** Affichages à plat de Google Maps. */
export type Flat = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';
export type FlatView = MapView & { setType(t: Flat): void };

let loading: Promise<Google> | null = null;
export function load(key: string): Promise<Google> {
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

export const at = (p: Point): GPoint => ({ lat: p.lat, lng: p.lon });

/** Largeur au sol, en km, d'un pixel au niveau de zoom 0. */
const kmPerPixel = (lat: number) => 156.543 * Math.cos((lat * Math.PI) / 180);

export async function googleMap(key: string, ev: MapEvents, type: Flat): Promise<FlatView> {
  const g = (await load(key)).maps;
  const el = document.createElement('div');
  el.className = 'carte';
  const box = document.createElement('div');
  box.className = 'google-carte';
  el.append(box, controls([['+', 'Zoomer', () => map.setZoom(map.getZoom() + 1)], ['−', 'Dézoomer', () => map.setZoom(map.getZoom() - 1)]]));
  const map = new g.Map(box, { center: { lat: 30, lng: 10 }, zoom: 3, minZoom: 2, mapTypeId: type, disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy' });
  map.addListener('click', (e) => ev.onPick?.({ lat: e.latLng.lat(), lon: e.latLng.lng() }));
  let layers: GLayer[] = [], me: GLayer | null = null;
  let markers: Marker[] = [], selected: string | undefined, drawn: unknown = null;
  const grouped = grouper<Marker>();
  const draw = () => {
    const list = grouped(markers, 256 * 2 ** map.getZoom(), selected);
    if (list === drawn) return;
    drawn = list;
    layers.forEach((l) => l.setMap(null));
    layers = list.flatMap((q) => {
      const m = q.items[0], n = q.items.length;
      if (n > 1) {
        const ring = new g.Marker({ map, position: at(q), title: groupName(n), zIndex: 1, label: { text: String(n), color: '#FFD447', fontWeight: '700', fontSize: n > 999 ? '14px' : '18px' },
          icon: { path: g.SymbolPath.CIRCLE, scale: GROUP / 2, fillColor: '#063A4F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } });
        ring.addListener('click', () => openGroup(q, view, ev));
        return [ring];
      }
      const k = m.id === selected ? 1.4 : 1, width = PIN.width * k, height = PIN.height * k;
      const pin = new g.Marker({ map, position: at(m), title: m.label, zIndex: m.id === selected ? 2 : 1,
        icon: { url: pinUrl(m), scaledSize: new g.Size(width, height), anchor: new g.Point(width / 2, height) } });
      pin.addListener('click', () => ev.onSelect?.(m.id));
      if (!m.radius) return [pin];
      return [pin, new g.Circle({ map, center: at(m), radius: m.radius * 1000, clickable: false, fillColor: '#FFD447', fillOpacity: 0.3, strokeColor: '#063A4F', strokeWeight: 3 })];
    });
  };
  map.addListener('zoom_changed', draw);
  const view: FlatView = {
    el,
    setMarkers(m, s) { markers = m; selected = s; draw(); },
    setUser(p) {
      me?.setMap(null);
      me = p ? new g.Marker({ map, position: at(p), title: 'Toi', icon: { path: g.SymbolPath.CIRCLE, scale: 7, fillColor: '#063A4F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } }) : null;
    },
    setType(t) { map.setMapTypeId(t); },
    sight() { const c = map.getCenter(), lat = c.lat(); return { p: { lat, lon: c.lng() }, km: (Math.max(el.clientHeight, 1) * kmPerPixel(lat)) / 2 ** map.getZoom() }; },
    look({ p, km }: Sight) { map.setCenter(at(p)); map.setZoom(Math.max(2, Math.min(20, Math.round(Math.log2((Math.max(el.clientHeight, 1) * kmPerPixel(p.lat)) / km))))); },
    center(p, zoom = 40) { map.setCenter(at(p)); map.setZoom(Math.max(map.getZoom(), zoom >= 1000 ? 17 : zoom >= 40 ? 9 : 5)); },
  };
  return view;
}
