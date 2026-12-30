import type { Point } from '../../core/geo.ts';
import { brokenSize, pinSize, TOUCH } from '../../core/affiche.ts';
import { apart, grouper, step } from '../../core/grappes.ts';
import { controls, DONE_URL, groupFont, groupName, openGroup, PIN_URL, sideOf, type MapEvents, type MapView, type Marker, type Sight } from './map.ts';
import { LANG, tr } from '../../core/langue.ts';

/** Le strict nécessaire de l'API Google Maps, chargée seulement si la personne l'a acceptée. */
type GMap = { setCenter(p: GPoint): void; getCenter(): { lat(): number; lng(): number }; setZoom(z: number): void; getZoom(): number; addListener(e: 'click' | 'zoom_changed', f: (e: { latLng: { lat(): number; lng(): number } }) => void): void };
export type GPoint = { lat: number; lng: number };
type GLayer = { setMap(m: GMap | null): void; addListener(e: string, f: () => void): void };
type Google = { maps: {
  importLibrary(name: 'maps3d'): Promise<unknown>;
  Map: new (el: HTMLElement, o: object) => GMap;
  Marker: new (o: object) => GLayer; Polyline: new (o: object) => GLayer; Circle: new (o: object) => GLayer;
  Size: new (w: number, h: number) => object; Point: new (x: number, y: number) => object;
  SymbolPath: { CIRCLE: number };
} };

let loading: Promise<Google> | null = null;
export function load(key: string): Promise<Google> {
  return (loading ??= new Promise((ok, fail) => {
    const w = window as unknown as { google: Google; carteGooglePrete: () => void };
    const give = () => { clearTimeout(late); loading = null; s.remove(); fail(new Error(tr('Google Maps ne se charge pas.'))); };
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

/** Largeur au sol, en km, d'un pixel au niveau de zoom 0. */
const kmPerPixel = (lat: number) => 156.543 * Math.cos((lat * Math.PI) / 180);

/** Image chargée, ou null : le repère prend alors l'image telle quelle. */
const loaded = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => ok(null); img.src = src; });
/** Google ne laisse toucher que l'image : on ajoute autour du repère une marge transparente, sur les côtés et en haut, ou tout autour d'un dessin centré. */
function padded(img: HTMLImageElement, width: number, height: number, w: number, h: number, middle = false): string {
  const c = document.createElement('canvas'), dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), g = c.getContext('2d')!;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, ((w - width) / 2) * dpr, ((h - height) / (middle ? 2 : 1)) * dpr, width * dpr, height * dpr);
  return c.toDataURL();
}
/** Rond d'un groupe, dans un carré assez grand pour le doigt. */
const disc = (size: number, box: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}"><circle cx="${box / 2}" cy="${box / 2}" r="${size / 2 - 1.5}" fill="#063A4F" stroke="#fff" stroke-width="3"/></svg>`)}`;

export async function googleMap(key: string, ev: MapEvents): Promise<MapView> {
  const [google, normal, done] = await Promise.all([load(key), loaded(PIN_URL), loaded(DONE_URL)]), g = google.maps;
  const el = document.createElement('div');
  el.className = 'carte';
  const box = document.createElement('div');
  box.className = 'google-carte';
  el.append(box, controls([['+', tr('Zoomer'), () => map.setZoom(map.getZoom() + 1)], ['−', tr('Dézoomer'), () => map.setZoom(map.getZoom() - 1)]]));
  const map = new g.Map(box, { center: { lat: 30, lng: 10 }, zoom: 3, minZoom: 2, mapTypeId: 'roadmap', disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy' });
  map.addListener('click', (e) => ev.onPick?.({ lat: e.latLng.lat(), lon: e.latLng.lng() }));
  let layers: GLayer[] = [], me: GLayer | null = null, trace: GLayer[] = [];
  let markers: Marker[] = [], broken: Marker[] = [], selected: string | undefined, drawn: unknown = null, tall = 0;
  const grouped = grouper<Marker>(), images = new Map<string, string>();
  /** L'épingle a sa pointe sur le lieu, la bouteille cassée son milieu. */
  const icon = (broken: boolean, width: number, height: number) => {
    const img = broken ? done : normal, w = Math.max(TOUCH, width), h = Math.max(TOUCH, height), key = `${broken ? 1 : 0} ${height}`;
    if (!img) return { url: broken ? DONE_URL : PIN_URL, scaledSize: new g.Size(width, height), anchor: new g.Point(width / 2, broken ? height / 2 : height) };
    if (!images.has(key)) images.set(key, padded(img, width, height, w, h, broken));
    return { url: images.get(key)!, scaledSize: new g.Size(w, h), anchor: new g.Point(w / 2, broken ? h / 2 : h) };
  };
  const draw = () => {
    const world = 256 * 2 ** map.getZoom(), list = grouped(markers, world, selected), size = pinSize(step(world), sideOf(el));
    if (list === drawn && size.height === tall) return;
    drawn = list; tall = size.height;
    layers.forEach((l) => l.setMap(null));
    const side = brokenSize(step(world), sideOf(el));
    const glass = broken.map((m) => {
      const d = m.id === selected ? Math.max(28, Math.round(side * 1.4)) : side, pin = new g.Marker({ map, position: at(m), title: m.label, zIndex: 0, icon: icon(true, d, d) });
      pin.addListener('click', () => ev.onSelect?.(m.id));
      return pin;
    });
    layers = [...glass, ...list.flatMap((q) => {
      const m = q.items[0], n = q.items.length;
      if (n > 1) {
        const box = Math.max(TOUCH, size.group);
        const ring = new g.Marker({ map, position: at(q), title: groupName(n), zIndex: 1, label: { text: String(n), color: '#FFD447', fontWeight: '700', fontSize: `${groupFont(n, size.group)}px` },
          icon: { url: disc(size.group, box), scaledSize: new g.Size(box, box), anchor: new g.Point(box / 2, box / 2) } });
        ring.addListener('click', () => openGroup(q, view, ev));
        return [ring];
      }
      const k = m.id === selected ? 1.4 : 1, width = Math.round(size.width * k), height = Math.round(size.height * k);
      const pin = new g.Marker({ map, position: at(m), title: m.label, zIndex: m.id === selected ? 2 : 1,
        icon: icon(false, width, height) });
      pin.addListener('click', () => ev.onSelect?.(m.id));
      if (!m.radius) return [pin];
      return [pin, new g.Circle({ map, center: at(m), radius: m.radius * 1000, clickable: false, fillColor: '#FFD447', fillOpacity: 0.3, strokeColor: '#063A4F', strokeWeight: 3 })];
    })];
  };
  map.addListener('zoom_changed', draw);
  // Un écran tourné ou une fenêtre agrandie change aussi la taille des repères.
  new ResizeObserver(() => { if (el.clientWidth) draw(); }).observe(el);
  const view: MapView = {
    el,
    setMarkers(m, s) { ({ whole: markers, broken } = apart(m)); selected = s; draw(); },
    setUser(p) {
      me?.setMap(null);
      me = p ? new g.Marker({ map, position: at(p), title: tr('Toi'), icon: { path: g.SymbolPath.CIRCLE, scale: 7, fillColor: '#063A4F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } }) : null;
    },
    setTrace(lines) {
      trace.forEach((l) => l.setMap(null));
      trace = lines.flatMap((l) => ([['#063A4F', 6], ['#fff', 3]] as const).map(([color, width], z) => new g.Polyline({ map, clickable: false, zIndex: z, path: l.points.map(([lat, lng]) => ({ lat, lng })), strokeColor: color, strokeWeight: width,
        // Google n'a pas de pointillé : le trait disparaît, un petit tiret se répète à sa place.
        ...(l.estimated ? { strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-5 0,5', strokeColor: color, strokeOpacity: 1, strokeWeight: width, scale: 1 }, offset: '0', repeat: '18px' }] } : {}) })));
    },
    sight() { const c = map.getCenter(), lat = c.lat(); return { p: { lat, lon: c.lng() }, km: (Math.max(el.clientHeight, 1) * kmPerPixel(lat)) / 2 ** map.getZoom() }; },
    look({ p, km }: Sight) { map.setCenter(at(p)); map.setZoom(Math.max(2, Math.min(20, Math.round(Math.log2((Math.max(el.clientHeight, 1) * kmPerPixel(p.lat)) / km))))); },
    center(p, zoom = 40) { map.setCenter(at(p)); map.setZoom(Math.max(map.getZoom(), zoom >= 1000 ? 17 : zoom >= 40 ? 9 : 5)); },
  };
  return view;
}
