import { circlePoints, type Point } from '../../core/geo.ts';
import { pinSize, TOUCH } from '../../core/affiche.ts';
import { h } from './dom.ts';
import { at, load, type GPoint } from './google.ts';
import { grouper, step } from '../../core/grappes.ts';
import { calm, controls, groupFont, groupName, openGroup, pinUrl, sideOf, type MapEvents, type MapView, type Marker, type Sight } from './map.ts';
import { LANG, tr } from '../../core/langue.ts';

type Camera = { center: GPoint & { altitude: number }; range: number; tilt: number; heading: number };
type Map3D = HTMLElement & Camera & { flyCameraTo(o: { endCamera: Camera; durationMillis: number }): void; stopCameraAnimation?(): void };
type Maps3D = {
  Map3DElement: new (o: object) => Map3D;
  MarkerElement: new (o: object) => HTMLElement; MarkerInteractiveElement: new (o: object) => HTMLElement;
  Polygon3DElement: new (o: object) => HTMLElement;
};

/** La caméra voit 35° de haut en bas : hauteur visible au sol pour une distance de 1. */
const SEEN = 2 * Math.tan((17.5 * Math.PI) / 180);
/** Distance d'où l'on voit le globe entier, en mètres. */
const FAR = 25_000_000;
/** Descente du globe jusqu'à la bouteille, en ms. */
const DIVE_MS = 4500;
/** Vue de biais de près, pour le relief et les bâtiments ; d'aplomb de loin, pour le globe. */
const camera = ({ p, km }: Sight): Camera => ({ center: { ...at(p), altitude: 0 }, range: Math.min(FAR, (km * 1000) / SEEN), tilt: km < 200 ? 60 : 0, heading: 0 });

/**
 * Vue 3D de Google Maps, l'équivalent de Google Earth pour un site. Google la facture à part (« Immersive Maps ») :
 * elle ne se crée que si la personne la choisit, et une seule fois par page. `failed` est appelé si l'appareil ou Google la refuse.
 */
export async function globe(key: string, ev: MapEvents, start: Sight, failed: () => void): Promise<MapView> {
  const lib = (await (await load(key)).maps.importLibrary('maps3d')) as Maps3D;
  const map = new lib.Map3DElement({ ...camera({ p: start.p, km: calm() ? start.km : 20_000 }), mode: 'HYBRID', language: LANG, description: tr('Vue 3D des bouteilles'), defaultUIHidden: true });
  const move = (c: Partial<Camera>) => map.flyCameraTo({ endCamera: { center: { ...map.center }, range: map.range, tilt: map.tilt, heading: map.heading, ...c }, durationMillis: calm() ? 0 : 500 });
  // La première vue descend du globe vers l'endroit, une fois le globe dessiné. Un geste l'arrête.
  let landed = false, stop = () => {};
  const el = h('div.carte', {}, map, controls([['+', tr('Zoomer'), () => move({ range: map.range / 1.8 })], ['−', tr('Dézoomer'), () => move({ range: Math.min(FAR, map.range * 1.8) })],
    ['◢', tr('Incliner ou remettre à plat'), () => move({ tilt: map.tilt > 20 ? 0 : 60 })], ['N', tr('Remettre le nord en haut'), () => move({ heading: 0 })]]));
  map.addEventListener('gmp-error', failed);
  map.addEventListener('gmp-click', (e) => {
    const p = (e as Event & { position?: GPoint | null }).position;
    if (p) ev.onPick?.({ lat: p.lat, lon: p.lng });
  });
  for (const type of ['pointerdown', 'wheel']) map.addEventListener(type, () => { stop(); map.stopCameraAnimation?.(); }, { passive: true });
  let layers: HTMLElement[] = [], me: HTMLElement | null = null;
  const fly = (s: Sight) => { stop(); landed = true; map.flyCameraTo({ endCamera: camera(s), durationMillis: calm() ? 0 : 1800 }); };
  let markers: Marker[] = [], selected: string | undefined, drawn: unknown = null, tall = 0, wait = 0;
  const grouped = grouper<Marker>();
  const draw = () => {
    const s = view.sight(), world = ((el.clientHeight || 600) / s.km) * 40075 * Math.max(0.1, Math.cos((s.p.lat * Math.PI) / 180));
    const list = grouped(markers, world, selected), size = pinSize(step(world), sideOf(el));
    if (list === drawn && size.height === tall) return;
    drawn = list; tall = size.height;
    layers.forEach((l) => l.remove());
    layers = list.flatMap((q) => {
      const m = q.items[0], n = q.items.length;
      if (n > 1) {
        const ring = new lib.MarkerInteractiveElement({ position: at(q), title: groupName(n) });
        ring.append(h('div.grappe', { style: `width:${size.group}px;height:${size.group}px;margin:${Math.max(0, (TOUCH - size.group) / 2)}px;font-size:${groupFont(n, size.group)}px` }, String(n)));
        ring.addEventListener('gmp-click', (e) => { e.stopPropagation(); openGroup(q, { sight: view.sight, look: fly }, ev); });
        return [ring];
      }
      const k = m.id === selected ? 1.4 : 1, width = Math.round(size.width * k), height = Math.round(size.height * k);
      const pin = new lib.MarkerInteractiveElement({ position: at(m), title: m.label });
      pin.append(h('img.repere', { src: pinUrl(m), alt: m.label, width, height, style: `padding:${Math.max(0, TOUCH - height)}px ${Math.max(0, (TOUCH - width) / 2)}px 0` }));
      pin.addEventListener('gmp-click', (e) => { e.stopPropagation(); ev.onSelect?.(m.id); });
      if (!m.radius) return [pin];
      return [new lib.Polygon3DElement({ path: circlePoints(m, m.radius).map(at), altitudeMode: 'CLAMP_TO_GROUND', fillColor: 'rgba(255, 212, 71, 0.3)', strokeColor: '#063A4F', strokeWidth: 3 }), pin];
    });
    map.append(...layers);
  };
  // Le zoom change sans arrêt pendant un vol : les groupes se refont une fois la caméra posée.
  const settled = () => { clearTimeout(wait); wait = window.setTimeout(() => { draw(); ev.onMove?.(); }, 250); };
  map.addEventListener('gmp-rangechange', settled);
  map.addEventListener('gmp-centerchange', settled);
  const view: MapView = {
    el,
    setMarkers(m, s) { markers = m; selected = s; draw(); },
    setUser(p: Point | null) {
      me?.remove();
      me = p && new lib.MarkerElement({ position: at(p), title: tr('Toi'), anchorTop: '-50%' });
      if (me) { me.append(h('div.moi')); map.append(me); }
    },
    center(p, zoom = 40) { fly({ p, km: zoom >= 1000 ? 1 : zoom >= 40 ? 30 : 1500 }); },
    sight: () => ({ p: { lat: map.center.lat, lon: map.center.lng }, km: (map.range * SEEN) / 1000 }),
    look(s) {
      if (landed || calm()) { stop(); landed = true; Object.assign(map, camera(s)); return; }
      landed = true;
      // Sans signal de Google, le vol part quand même.
      let gone = false;
      const go = () => { if (gone) return; stop(); if (el.isConnected) map.flyCameraTo({ endCamera: camera(s), durationMillis: DIVE_MS }); };
      const steady = (e: Event) => { if ((e as Event & { isSteady?: boolean }).isSteady) go(); };
      const late = setTimeout(go, 3000);
      stop = () => { gone = true; clearTimeout(late); map.removeEventListener('gmp-steadychange', steady); };
      map.addEventListener('gmp-steadychange', steady);
    },
  };
  return view;
}
