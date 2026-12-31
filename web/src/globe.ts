import { circlePoints, type Point } from '../../core/geo.ts';
import { brokenSize, pinSize, TOUCH } from '../../core/affiche.ts';
import { TEINTE, thin } from '../../core/depuis.ts';
import { spotOf } from '../../core/globe.ts';
import { h } from './dom.ts';
import { at, load, type GPoint } from './google.ts';
import { apart, grouper, step } from '../../core/grappes.ts';
import { controls, DONE_URL, groupFont, groupName, openGroup, PIN_URL, sideOf, type MapEvents, type MapView, type Marker, type Sight } from './map.ts';
import { LANG, tr } from '../../core/langue.ts';

type Camera = { center: GPoint & { altitude: number }; range: number; tilt: number; heading: number };
type Map3D = HTMLElement & Camera & { flyCameraTo(o: { endCamera: Camera; durationMillis: number }): void; flyCameraAround(o: { camera: Camera; durationMillis: number; repeatCount: number }): void; stopCameraAnimation(): void };
type Maps3D = {
  Map3DElement: new (o: object) => Map3D;
  MarkerElement: new (o: object) => HTMLElement; MarkerInteractiveElement: new (o: object) => HTMLElement;
  Polygon3DElement: new (o: object) => HTMLElement; Polyline3DElement: new (o: object) => HTMLElement;
};

/** La caméra voit 35° de haut en bas : hauteur visible au sol pour une distance de 1. */
const SEEN = 2 * Math.tan((17.5 * Math.PI) / 180);
/** Inclinaisons du bouton, de l'aplomb à l'horizon. */
const TILTS = [45, 67, 82];
/** Le globe, et le moment où il est prêt à être montré. */
export type Globe = MapView & { ready: Promise<void>; /** Y aller en volant. */ fly(s: Sight): void };
/** Distance d'où l'on voit le globe entier, en mètres. */
const FAR = 25_000_000;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Vue de biais de près, pour le relief et les bâtiments ; d'aplomb de loin, pour le globe. */
const camera = ({ p, km }: Sight): Camera => ({ center: { ...at(p), altitude: 0 }, range: Math.min(FAR, (km * 1000) / SEEN), tilt: km < 200 ? 60 : 0, heading: 0 });

/**
 * Globe 3D de Google. Google le facture à chaque création (« Immersive Maps ») : une seule fois par page, après l'accord de la personne.
 * Aucune limite d'inclinaison, de zoom ni de zone. `failed` est appelé si l'appareil ne sait pas le dessiner, ou avec `true` si Google refuse la clé ou l'adresse du site ; `ready` se tient dès la première image complète.
 */
export async function globe(key: string, ev: MapEvents, start: Sight, failed: (refused?: boolean) => void): Promise<Globe> {
  const lib = (await (await load(key)).maps.importLibrary('maps3d')) as Maps3D;
  const map = new lib.Map3DElement({ ...camera(start), mode: 'HYBRID', language: LANG, description: tr('Globe 3D des bouteilles'), defaultUIHidden: true });
  const move = (c: Partial<Camera>) => map.flyCameraTo({ endCamera: { center: spotOf(map.center), range: map.range, tilt: map.tilt, heading: map.heading, ...c }, durationMillis: calm() ? 0 : 500 });
  const el = h('div.carte', {}, map, controls([['+', tr('Zoomer'), () => move({ range: map.range / 1.8 })], ['−', tr('Dézoomer'), () => move({ range: Math.min(FAR, map.range * 1.8) })],
    ['◢', tr('Incliner, jusqu\'à l\'horizon, puis remettre à plat'), () => move({ tilt: TILTS.find((t) => t > map.tilt + 5) ?? 0 })], ['⟳', tr('Tourner autour de ce lieu, ou s\'arrêter'), () => orbit()], ['N', tr('Remettre le nord en haut'), () => move({ heading: 0 })]]));
  let turning = false;
  const orbit = () => {
    if (turning) { turning = false; return map.stopCameraAnimation(); }
    turning = true;
    map.flyCameraAround({ camera: { center: spotOf(map.center), range: map.range, tilt: Math.max(map.tilt, map.range < 500_000 ? 60 : 0), heading: map.heading }, durationMillis: 60_000, repeatCount: 1 });
  };
  map.addEventListener('gmp-animationend', () => { turning = false; });
  const ready = new Promise<void>((ok, no) => {
    // Pour la 3D, Google écrit un refus dans la console sans appeler `gm_authFailure` ni aucun événement. Le seul signe : ses éléments ne se créent plus.
    const refused = () => { try { new lib.MarkerElement({ position: { lat: 0, lng: 0 } }); return false; } catch { return true; } };
    const watch = setInterval(() => { if (refused()) { clearInterval(watch); failed(true); no(new Error('refus de Google')); } }, 300);
    setTimeout(() => clearInterval(watch), 60_000);
    map.addEventListener('gmp-steadychange', (e) => { if ((e as Event & { isSteady?: boolean }).isSteady) { clearInterval(watch); ok(); } });
    // Réseau lent : mieux vaut un globe qui se précise sous les yeux qu'une carte figée.
    setTimeout(ok, 6000);
  });
  ready.catch(() => {});
  map.addEventListener('gmp-error', () => failed());
  map.addEventListener('gmp-click', (e) => {
    const p = (e as Event & { position?: GPoint | null }).position;
    if (p) ev.onPick?.({ lat: p.lat, lon: p.lng });
  });
  const dots = new Map<string, HTMLElement>();
  let trace: HTMLElement[] = [], layers: HTMLElement[] = [], me: HTMLElement | null = null;
  const fly = (s: Sight) => map.flyCameraTo({ endCamera: camera(s), durationMillis: calm() ? 0 : 1800 });
  let markers: Marker[] = [], broken: Marker[] = [], selected: string | undefined, drawn: unknown = null, tall = 0, wait = 0;
  const grouped = grouper<Marker>();
  const draw = () => {
    const s = view.sight(), world = ((el.clientHeight || 600) / s.km) * 40075 * Math.max(0.1, Math.cos((s.p.lat * Math.PI) / 180));
    const list = grouped(markers, world, selected), size = pinSize(step(world), sideOf(el));
    if (list === drawn && size.height === tall) return;
    drawn = list; tall = size.height;
    layers.forEach((l) => l.remove());
    const side = brokenSize(step(world), sideOf(el));
    const glass = broken.map((m) => {
      const d = m.id === selected ? Math.max(28, Math.round(side * 1.4)) : side, pin = new lib.MarkerInteractiveElement({ position: at(m), title: m.label, anchorTop: '-50%' });
      pin.append(h('img.repere', { src: DONE_URL, alt: m.label, width: d, height: d, style: `padding:${Math.max(0, (TOUCH - d) / 2)}px` }));
      pin.addEventListener('gmp-click', (e) => { e.stopPropagation(); ev.onSelect?.(m.id); });
      return pin;
    });
    layers = [...glass, ...list.flatMap((q) => {
      const m = q.items[0], n = q.items.length;
      if (n > 1) {
        const ring = new lib.MarkerInteractiveElement({ position: at(q), title: groupName(n) });
        ring.append(h('div.grappe', { style: `width:${size.group}px;height:${size.group}px;margin:${Math.max(0, (TOUCH - size.group) / 2)}px;font-size:${groupFont(n, size.group)}px` }, String(n)));
        ring.addEventListener('gmp-click', (e) => { e.stopPropagation(); openGroup(q, { sight: view.sight, look: fly }, ev); });
        return [ring];
      }
      const k = m.id === selected ? 1.4 : 1, width = Math.round(size.width * k), height = Math.round(size.height * k);
      const pin = new lib.MarkerInteractiveElement({ position: at(m), title: m.label });
      pin.append(h('img.repere', { src: PIN_URL, alt: m.label, width, height, style: `padding:${Math.max(0, TOUCH - height)}px ${Math.max(0, (TOUCH - width) / 2)}px 0` }));
      pin.addEventListener('gmp-click', (e) => { e.stopPropagation(); ev.onSelect?.(m.id); });
      if (!m.radius) return [pin];
      return [new lib.Polygon3DElement({ path: circlePoints(m, m.radius).map(at), altitudeMode: 'CLAMP_TO_GROUND', fillColor: 'rgba(255, 212, 71, 0.3)', strokeColor: '#063A4F', strokeWidth: 3 }), pin];
    })];
    map.append(...layers);
  };
  // Le zoom change sans arrêt pendant un vol : les groupes se refont une fois la caméra posée.
  const settled = () => { clearTimeout(wait); wait = window.setTimeout(() => { draw(); ev.onMove?.(); }, 250); };
  map.addEventListener('gmp-rangechange', settled);
  map.addEventListener('gmp-centerchange', settled);
  const view: Globe = {
    el, ready, fly,
    setMarkers(m, s) { ({ whole: markers, broken } = apart(m)); selected = s; draw(); },
    setUser(p: Point | null) {
      me?.remove();
      me = p && new lib.MarkerElement({ position: at(p), title: tr('Toi'), anchorTop: '-50%' });
      if (me) { me.append(h('div.moi')); map.append(me); }
    },
    setDots(list) {
      const next = new Map(thin(list, 1500).map((d) => [`${d.key} ${d.opened}`, d]));
      for (const [k, e] of dots) if (!next.has(k)) { e.remove(); dots.delete(k); }
      const more = [...next].filter(([k]) => !dots.has(k)).map(([k, d]) => {
        const e = new lib.MarkerElement({ position: at(d), anchorTop: '-50%' });
        e.append(h('div.point', { style: `background:${d.opened ? TEINTE.ouverte : TEINTE.jetee}` }));
        dots.set(k, e);
        return e;
      });
      map.append(...more);
    },
    setTrace(lines) {
      trace.forEach((l) => l.remove());
      trace = lines.filter((l) => l.points.length > 1).map((l) => new lib.Polyline3DElement({ path: l.points.map(([lat, lng]) => ({ lat, lng })), altitudeMode: 'CLAMP_TO_GROUND', strokeColor: '#FFD447', strokeWidth: 9, outerColor: '#063A4F', outerWidth: 0.4 }));
      map.append(...trace);
    },
    center(p, zoom = 40) { fly({ p, km: zoom >= 1000 ? 1 : zoom >= 40 ? 30 : 1500 }); },
    sight: () => ({ p: { lat: map.center.lat, lon: map.center.lng }, km: (map.range * SEEN) / 1000 }),
    look(s) { Object.assign(map, camera(s)); },
  };
  return view;
}
