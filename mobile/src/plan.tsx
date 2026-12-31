import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Fragment, forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Alert, Image, Platform, Text, useWindowDimensions, View, type ImageRequireSource, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Circle, Marker, Polygon, Polyline, PROVIDER_GOOGLE, type MapPressEvent, type MapViewProps, type Region } from 'react-native-maps';
import { apart, grouper, opening, stacked } from '../../core/grappes.ts';
import { clipRing, parseCoasts, type Point, type Ring } from '../../core/geo.ts';
import { ARRIVE_KM, ARRIVE_MS, ARRIVE_WAIT } from '../../core/vol.ts';
import coastsFile from '../../web/public/cotes.txt';
import { TEINTE, thin, type Dot } from '../../core/depuis.ts';
import { ZONE_M } from '../../core/recap.ts';
import type { Place } from '../../core/types.ts';
import { brokenSize, pinSize, TOUCH } from '../../core/affiche.ts';
import { useOffline } from './reseau';
import { C, F, useLook } from './ui';
import { Atlas } from './atlas';
import { ChoixVue } from './vues';
import { Globe } from './globe';
import type { GlobeState } from '../../core/globe.ts';
import { load, save } from './stock';
import type { Vue } from '../../core/affichages.ts';
import type { TraceLine } from '../../core/trace.ts';
import { Trajet } from './tracevue';
import { tr } from '../../core/langue.ts';

/** Rayon affiché, en mètres, autour d'une position approximative. */
const zone = (p: Pin): number => (p.place ? ZONE_M[p.place] : 0);
/** `done` : déjà ouverte, un petit tas de sable et son bouchon, sans épingle ni groupe. */
export type Pin = Point & { id: string; label: string; /** Null : pas encore choisie par l'auteur. */ place: Place | null; done?: boolean };
const REPERE = require('../assets/images/repere.png') as ImageRequireSource, OUVERTE = require('../assets/images/repere-ouvert.png') as ImageRequireSource;

/** Zone de carte autour d'un point, large de `km` kilomètres. */
export const around = (p: Point, km: number) => ({ latitude: p.lat, longitude: p.lon, latitudeDelta: km / 111, longitudeDelta: km / (111 * Math.max(0.1, Math.cos((p.lat * Math.PI) / 180))) });
export const span = (place: Place | null): number => (place === 'region' ? 40 : place === 'quartier' ? 5 : 2);

/** Moteur de la carte dessinée et du plan des rues : Google Maps, ou Apple Plans dans une app iPhone compilée sans clé Google. */
const GOOGLE = Platform.OS === 'android' || !!process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS;

let coasts: Promise<Ring[]> | null = null;
const loadCoasts = () => (coasts ??= Asset.fromModule(coastsFile).downloadAsync().then((a) => new File(a.localUri!).text()).then(parseCoasts).catch(() => { coasts = null; return []; }));

/** Contour des côtes, inclus dans l'app : sans réseau, le fournisseur de cartes ne montre qu'un fond vide. */
function Coasts({ region: r }: { region: Region }) {
  const { P } = useLook();
  const [rings, setRings] = useState<Ring[]>([]);
  useEffect(() => { let live = true; void loadCoasts().then((l) => { if (live) setRings(l); }); return () => { live = false; }; }, []);
  const seen = useMemo(() => {
    const { latitude: lat, longitude: lon, latitudeDelta: h, longitudeDelta: w } = r;
    const box = { minLat: Math.max(-84, lat - 1.5 * h), maxLat: Math.min(84, lat + 1.5 * h), minLon: Math.max(-179.9, lon - 1.5 * w), maxLon: Math.min(179.9, lon + 1.5 * w) };
    // La mer d'abord, d'un bord à l'autre. Un point tous les 30° au plus : un côté plus long que la moitié du globe se replierait.
    const n = Math.ceil((box.maxLon - box.minLon) / 30), lons = Array.from({ length: n + 1 }, (_, i) => box.minLon + ((box.maxLon - box.minLon) * i) / n);
    const sea = [...lons.map((longitude) => ({ latitude: box.maxLat, longitude })), ...lons.reverse().map((longitude) => ({ latitude: box.minLat, longitude }))];
    // Au plus près, le tracé garde tous ses points ; de loin, les détails d'un pixel et les petites îles disparaissent.
    const land = rings.map((q) => clipRing(q, box, Math.max(h, w) / 150)).filter((p) => p.length).map((p) => p.map(([longitude, latitude]) => ({ latitude, longitude })));
    return { sea, land };
  }, [rings, r]);
  if (!rings.length) return null;
  return <><Polygon coordinates={seen.sea} fillColor={P.mer} strokeWidth={0} zIndex={1} />{seen.land.map((p, i) => <Polygon key={`${i} ${p.length}`} coordinates={p} fillColor={P.terre} strokeColor={P.cote} strokeWidth={2.5} zIndex={2} />)}</>;
}
/** Plus près, en degrés, ce tracé est trop grossier : mieux vaut ce que le fournisseur a gardé de l'endroit. */
const NEAR = 0.3;
/** Le tracé déborde largement de l'écran : inutile de le refaire à chaque petit mouvement. */
const moved = (a: Region, b: Region): boolean => Math.abs(a.latitude - b.latitude) > a.latitudeDelta / 2 || Math.abs(a.longitude - b.longitude) > a.longitudeDelta / 2
  || Math.abs(Math.log(b.latitudeDelta / a.latitudeDelta)) > 0.5;

/** La carte ne redessine un repère que le temps d'afficher son image ou sa nouvelle taille : le suivre toujours userait la batterie. */
function useTracking(shown: string | null): boolean {
  const [drawn, setDrawn] = useState<string | null>(null);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setDrawn(shown), 600);
    return () => clearTimeout(t);
  }, [shown]);
  return !shown || drawn !== shown;
}

/**
 * Repère d'une bouteille, sa pointe sur le lieu, dans une zone assez grande pour le doigt. L'image est une vue placée dans le repère : sa taille
 * suit le zoom, et sur iPhone react-native-maps 1.29 charge `image` et `icon` par RCTBridge.currentBridge, toujours vide avec React Native 0.88.
 */
function Repere({ p, width, height, onPress }: { p: Pin; width: number; height: number; onPress?: () => void }) {
  const [loaded, setLoaded] = useState(false), w = Math.max(TOUCH, width), h = Math.max(TOUCH, height), tracks = useTracking(loaded ? `${height}` : null);
  return (
    <Marker identifier={p.id} coordinate={{ latitude: p.lat, longitude: p.lon }} tracksViewChanges={tracks}
      anchor={{ x: 0.5, y: 1 }} centerOffset={{ x: 0, y: -h / 2 }} accessibilityLabel={p.label} onPress={onPress}>
      <View collapsable={false} style={{ width: w, height: h, alignItems: 'center', justifyContent: 'flex-end' }}>
        <Image source={REPERE} fadeDuration={0} onLoad={() => setLoaded(true)} style={{ width, height }} />
      </View>
    </Marker>
  );
}

/** Bouteille déjà ouverte : ses morceaux, centrés sur le lieu, sous les bouteilles qui restent à trouver. */
function Cassee({ p, size, onPress }: { p: Pin; size: number; onPress?: () => void }) {
  const [loaded, setLoaded] = useState(false), box = Math.max(TOUCH, size), tracks = useTracking(loaded ? `${size}` : null);
  return (
    <Marker identifier={p.id} coordinate={{ latitude: p.lat, longitude: p.lon }} tracksViewChanges={tracks} zIndex={-1} anchor={{ x: 0.5, y: 0.5 }} accessibilityLabel={p.label} onPress={onPress}>
      <View collapsable={false} style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}><Image source={OUVERTE} fadeDuration={0} onLoad={() => setLoaded(true)} style={{ width: size, height: size }} /></View>
    </Marker>
  );
}

/** Une bouteille parmi toutes celles jetées depuis le début. */
const Petit = memo(function Petit({ d }: { d: Dot }) {
  const tracks = useTracking('point');
  return <Marker coordinate={{ latitude: d.lat, longitude: d.lon }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks} tappable={false} accessible={false}>
    <View collapsable={false} style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: C.nuit, backgroundColor: d.opened ? TEINTE.ouverte : TEINTE.jetee }} />
  </Marker>;
});

/** Bouteilles trop proches pour être vues séparément : leur nombre. */
function Grappe({ at, n, size, onPress }: { at: Point; n: number; size: number; onPress: () => void }) {
  const tracks = useTracking(`${size}`), box = Math.max(TOUCH, size);
  return (
    <Marker coordinate={{ latitude: at.lat, longitude: at.lon }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks} accessibilityLabel={tr`${n} bouteilles, zoomer pour les voir`} onPress={onPress}>
      <View collapsable={false} style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: C.clair, backgroundColor: C.nuit, alignItems: 'center', justifyContent: 'center' }}>
          <Text allowFontScaling={false} style={{ fontFamily: F.gras, fontSize: Math.round(size * (n > 999 ? 0.3 : 0.4)), color: C.clair }}>{n}</Text>
        </View>
      </View>
    </Marker>
  );
}

/** Ce qu'un écran demande à la carte, dessinée ou en 3D. */
export type Carte = { animateToRegion(r: Region, ms?: number): void };

export const Plan = forwardRef<Carte, Omit<MapViewProps, 'style'> & { pins: Pin[]; onPin?: (id: string) => void; /** Bouteilles au même endroit : zoomer ne les sépare pas. */ onStack?: (ids: string[]) => void; /** Toutes les bouteilles depuis le début, en petits points. */ dots?: Dot[]; /** Trace du bateau. */ trace?: TraceLine[]; /** Itinéraire calculé par Google, dont les règles ne permettent de le montrer que sur sa carte. */ route?: Point[]; /** Itinéraire : le plan des rues de Google, sans 3D ni choix d'affichage. */ streets?: boolean; /** Position de la personne, pour le globe. */ me?: Point | null; /** Bouteille où descendre à l'ouverture, une seule fois, sur la carte dessinée. */ arrive?: Point | null; /** La carte s'est posée, ou la personne l'a prise en main. */ onLanded?: () => void; /** Affichage d'ouverture, choisi par un bouton de la page. */ start?: Vue; /** Commandes posées sur la carte, avec le choix de l'affichage. */ bar?: (views: ReactElement) => ReactNode; style?: StyleProp<ViewStyle> }>(function Plan({ pins, onPin, onStack, arrive, onLanded, dots, trace, route, streets, me, start, bar, style, ...more }, ref) {
  const off = useOffline(), { sombre } = useLook(), [region, setRegion] = useState(more.initialRegion);
  // Null : le dessin de Bouteille Ocean, jusqu'au premier mouvement. Choisi dans le menu, il reste, et s'en souvient.
  const [pick, setPick] = useState<Vue | null>(() => start ?? (load<string>('carte-vue', '') === 'ocean' ? 'ocean' : null)), [up, setUp] = useState(false), [fly, setFly] = useState<GlobeState['fly']>(null), last = useRef(more.initialRegion), first = useRef<Region | null>(null);
  const map = useRef<MapView>(null), { width, height } = useWindowDimensions();
  // Notre carte se dessine dans l'app. Celle du téléphone sert aux rues, et de secours si l'autre ne s'ouvre pas.
  const [glide, setGlide] = useState<GlobeState['fly']>(null), [lost, setLost] = useState(false), plain = !!streets || lost;
  const slide = (p: Point, km: number, ms?: number) => setGlide((old) => ({ p, km, ms, n: (old?.n ?? 0) + 1 }));
  // Arrivée à l'ouverture : un geste, ou un endroit demandé entre-temps, passe avant elle.
  const [seen, setSeen] = useState(false), taken = useRef(false), leaving = useRef(false), landed = useRef(onLanded);
  landed.current = onLanded;
  const take = () => { if (!taken.current) { taken.current = true; landed.current?.(); } };
  useEffect(() => { if (plain) take(); }, [plain]);
  useEffect(() => {
    if (!arrive || !seen || taken.current || leaving.current) return;
    leaving.current = true;
    setTimeout(() => {
      if (taken.current) return;
      last.current = around(arrive, ARRIVE_KM);
      slide({ lat: arrive.lat, lon: arrive.lon }, ARRIVE_KM, ARRIVE_MS);
      setTimeout(take, ARRIVE_MS + 300);
    }, ARRIVE_WAIT);
  }, [arrive, seen]);
  // Le globe suit les mêmes demandes que la carte dessinée, cachée dessous.
  const go = (r: Region, ms?: number) => {
    take();
    map.current?.animateToRegion(r, ms);
    if (!plain) { last.current = r; slide({ lat: r.latitude, lon: r.longitude }, r.latitudeDelta * 111); }
    setFly((old) => ({ p: { lat: r.latitude, lon: r.longitude }, km: r.latitudeDelta * 111, n: (old?.n ?? 0) + 1 }));
  };
  useImperativeHandle(ref, () => ({ animateToRegion: go }), []);
  // Largeur du monde, en points, arrondie : les groupes ne se refont qu'après un vrai changement de zoom.
  const world = (r?: Region) => 2 ** (Math.round(Math.log2((width * 360) / Math.max(1e-6, r?.longitudeDelta ?? 360)) * 2) / 2);
  const [scale, setScale] = useState(() => world(more.initialRegion)), [grouped] = useState(() => grouper<Pin>()), size = pinSize(scale, Math.min(width, height)), small = brokenSize(scale, Math.min(width, height));
  const { whole, broken } = useMemo(() => apart(pins), [pins]);
  const enter = (g: ReturnType<typeof grouped>[number]) => {
    if (stacked(g) && onStack) return onStack(g.items.map((p) => p.id));
    go(around(g, opening(g, (last.current?.latitudeDelta ?? 180) * 111)));
  };
  // Sans réseau et de près, le dessin des côtes est trop grossier : mieux vaut ce que Google a gardé de l'endroit.
  const far = !!region && Math.max(region.latitudeDelta, region.longitudeDelta) > NEAR, globe = pick === 'globe' && !streets && !off, drawn = streets ? off && far : far || !off, vue: Vue = globe ? 'globe' : 'ocean';
  const asked = useRef(false);
  useEffect(() => { if (!globe) { setUp(false); setFly(null); } }, [globe]);
  const sight = useRef<{ p: Point; km: number } | null>(null);
  const flat = () => { const s = sight.current; sight.current = null; if (!s) return; map.current?.animateToRegion(around(s.p, Math.min(s.km, 9000)), 0); if (!plain) { last.current = around(s.p, s.km); slide(s.p, s.km); } };
  const choose = (v: Vue) => { take(); save('carte-vue', v === 'ocean' ? v : ''); if (globe && v === 'ocean') flat(); asked.current = v === 'globe'; setPick(v); };
  const globePins = useMemo(() => (globe || !plain ? pins.map((p) => ({ id: p.id, label: p.label, lat: p.lat, lon: p.lon, radius: zone(p) / 1000, done: p.done })) : []), [globe, plain, pins]);
  const touched = (p: Point) => { more.onPress?.({ nativeEvent: { coordinate: { latitude: p.lat, longitude: p.lon } } } as MapPressEvent); };
  const settle = (next: Region, gesture?: boolean) => {
    last.current = next; setScale(world(next)); setRegion((old) => (!old || moved(old, next) ? next : old));
    // La première position annoncée est celle de l'ouverture, pas un mouvement.
    if (!first.current) first.current = next;
    else if (pick === null && (gesture || moved(first.current, next))) setPick('globe');
  };
  return (
    <View style={[{ flex: 1 }, style]}>
      {plain ? null : <Atlas markers={globePins} trace={trace} dots={up ? undefined : dots} user={me && { lat: me.lat, lon: me.lon }} fly={glide} pad={{ top: more.mapPadding?.top ?? 0, bottom: more.mapPadding?.bottom ?? 0 }} dark={sombre}
        sight={{ p: { lat: more.initialRegion!.latitude, lon: more.initialRegion!.longitude }, km: more.initialRegion!.latitudeDelta * 111 }} onPin={onPin} onStack={onStack} onFail={() => setLost(true)} onShown={() => setSeen(true)}
        onPoint={(p) => { take(); if (!more.onPress) return; touched(p); if (pick === null) setPick('globe'); }} onSight={(s) => { take(); last.current = around(s.p, s.km); if (pick === null) setPick('globe'); }} />}
      {plain ? <MapView ref={map} provider={GOOGLE ? PROVIDER_GOOGLE : undefined} style={{ flex: 1 }} rotateEnabled={false} pitchEnabled={false} onRegionChangeComplete={(next, how) => settle(next, how?.isGesture)} {...more} initialRegion={last.current} onPress={more.onPress && ((e) => { more.onPress!(e); if (pick === null) setPick('globe'); })}>
        {drawn && region ? <Coasts region={region} /> : null}
        {trace ? <Trajet lines={trace} /> : null}
        {dots && !up ? thin(dots, 400).map((d) => <Petit key={`${d.key} ${d.opened}`} d={d} />) : null}
        {route && GOOGLE && !off ? [[C.nuit, 9], [C.jaune, 5]].map(([color, width], i) => <Polyline key={color} coordinates={route.map((p) => ({ latitude: p.lat, longitude: p.lon }))} strokeColor={color as string} strokeWidth={width as number} zIndex={6 + i} />) : null}
        {broken.map((p) => <Cassee key={`${p.id} ouverte`} p={p} size={small} onPress={onPin && (() => onPin(p.id))} />)}
        {grouped(whole, scale).map(({ items: [p, ...others], lat, lon }) => others.length ? <Grappe key={`${p.id} ${others.length}`} at={{ lat, lon }} n={others.length + 1} size={size.group} onPress={() => enter({ lat, lon, items: [p, ...others] })} /> : (
          <Fragment key={p.id}>
            {zone(p) ? <Circle center={{ latitude: p.lat, longitude: p.lon }} radius={zone(p)} fillColor="rgba(236,197,92,0.35)" strokeColor={C.nuit} strokeWidth={1.5} zIndex={3} /> : null}
            <Repere p={p} width={size.width} height={size.height} onPress={onPin && (() => onPin(p.id))} />
          </Fragment>
        ))}
      </MapView> : null}
      {globe ? <Globe trace={trace} dots={dots} markers={globePins} user={me && { lat: me.lat, lon: me.lon }} fly={up ? fly : null} low={(more.mapPadding?.bottom ?? 0) + 14} onShown={() => { setFly(null); setUp(true); }}
        sight={() => { const r = last.current ?? more.initialRegion!; return { p: { lat: r.latitude, lon: r.longitude }, km: r.latitudeDelta * 111 }; }} onPin={onPin} onStack={onStack} onSight={(s) => { sight.current = s; }}
        onPoint={more.onPress && touched}
        onFail={() => { flat(); setPick('ocean'); if (asked.current) Alert.alert(tr('Le globe 3D ne se charge pas. Réessaie plus tard.')); }} /> : null}
      {streets ? null : bar ? bar(<ChoixVue vue={vue} onPick={choose} />) : <View style={{ position: 'absolute', top: 10, right: 10 }}><ChoixVue vue={vue} onPick={choose} /></View>}
    </View>
  );
});
