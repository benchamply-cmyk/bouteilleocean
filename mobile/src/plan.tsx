import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Fragment, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AccessibilityInfo, Alert, Image, Platform, Text, useWindowDimensions, View, type ImageRequireSource, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Circle, Marker, Polygon, Polyline, PROVIDER_GOOGLE, type MapPressEvent, type MapViewProps, type Region } from 'react-native-maps';
import { grouper, opening, stacked } from '../../core/grappes.ts';
import { clipRing, parseCoasts, type Point, type Ring } from '../../core/geo.ts';
import coastsFile from '../../web/public/cotes.txt';
import { ZONE_M } from '../../core/recap.ts';
import type { Place } from '../../core/types.ts';
import { pinSize, TOUCH } from '../../core/affiche.ts';
import { useOffline } from './reseau';
import { C, F, useLook } from './ui';
import { ChoixVue } from './vues';
import { Globe } from './globe';
import { load, save } from './stock';
import type { Vue } from '../../core/affichages.ts';
import type { TraceLine } from '../../core/trace.ts';
import { Trajet } from './tracevue';
import { ARRIVE_MS, ARRIVE_WAIT, closeUp } from '../../core/vol.ts';
import { tr } from '../../core/langue.ts';

/** Rayon affiché, en mètres, autour d'une position approximative. */
const zone = (p: Pin): number => (p.place ? ZONE_M[p.place] : 0);
/** `done` : déjà trouvée par la personne, repère aux couleurs inversées. */
export type Pin = Point & { id: string; label: string; /** Null : pas encore choisie par l'auteur. */ place: Place | null; done?: boolean };
const REPERE = require('../assets/images/repere.png') as ImageRequireSource, TROUVE = require('../assets/images/repere-trouve.png') as ImageRequireSource;

/** Zone de carte autour d'un point, large de `km` kilomètres. */
export const around = (p: Point, km: number) => ({ latitude: p.lat, longitude: p.lon, latitudeDelta: km / 111, longitudeDelta: km / (111 * Math.max(0.1, Math.cos((p.lat * Math.PI) / 180))) });
export const span = (place: Place | null): number => (place === 'region' ? 40 : place === 'quartier' ? 5 : 2);

/** Google Maps, ou Apple Plans dans une app iPhone compilée sans clé Google. */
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
        <Image source={p.done ? TROUVE : REPERE} fadeDuration={0} onLoad={() => setLoaded(true)} style={{ width, height }} />
      </View>
    </Marker>
  );
}

/** Bouteilles trop proches pour être vues séparément : leur nombre. */
function Grappe({ at, n, size, onPress }: { at: Point; n: number; size: number; onPress: () => void }) {
  const tracks = useTracking(`${size}`), box = Math.max(TOUCH, size);
  return (
    <Marker coordinate={{ latitude: at.lat, longitude: at.lon }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks} accessibilityLabel={tr`${n} bouteilles, zoomer pour les voir`} onPress={onPress}>
      <View collapsable={false} style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: C.blanc, backgroundColor: C.nuit, alignItems: 'center', justifyContent: 'center' }}>
          <Text allowFontScaling={false} style={{ fontFamily: F.gras, fontSize: Math.round(size * (n > 999 ? 0.3 : 0.4)), color: C.jaune }}>{n}</Text>
        </View>
      </View>
    </Marker>
  );
}

export const Plan = forwardRef<MapView, Omit<MapViewProps, 'style'> & { pins: Pin[]; onPin?: (id: string) => void; /** Bouteilles au même endroit : zoomer ne les sépare pas. */ onStack?: (ids: string[]) => void; /** Endroit où descendre à l'ouverture, une seule fois et si la personne n'a pas déjà touché la carte. */ arrive?: { p: Point; km: number } | null; /** Trace du bateau. */ trace?: TraceLine[]; /** Itinéraire calculé par Google, dont les règles ne permettent de le montrer que sur sa carte. */ route?: Point[]; /** Commandes posées sur la carte, avec le choix de l'affichage. */ bar?: (views: ReactElement) => ReactNode; style?: StyleProp<ViewStyle> }>(function Plan({ pins, onPin, onStack, arrive, trace, route, bar, style, ...more }, ref) {
  const off = useOffline(), [region, setRegion] = useState(more.initialRegion);
  // Null : le dessin de Bouteille Ocean, jusqu'au premier mouvement. Choisi dans le menu, il reste, et s'en souvient.
  const [pick, setPick] = useState<Vue | null>(() => (load<string>('carte-vue', '') === 'ocean' ? 'ocean' : null)), last = useRef(more.initialRegion), first = useRef<Region | null>(null);
  const map = useRef<MapView>(null), { width, height } = useWindowDimensions();
  useImperativeHandle(ref, () => map.current!, []);
  // Largeur du monde, en points, arrondie : les groupes ne se refont qu'après un vrai changement de zoom.
  const world = (r?: Region) => 2 ** (Math.round(Math.log2((width * 360) / Math.max(1e-6, r?.longitudeDelta ?? 360)) * 2) / 2);
  const [scale, setScale] = useState(() => world(more.initialRegion)), [grouped] = useState(() => grouper<Pin>()), size = pinSize(scale, Math.min(width, height));
  const enter = (g: ReturnType<typeof grouped>[number]) => {
    if (stacked(g) && onStack) return onStack(g.items.map((p) => p.id));
    map.current?.animateToRegion(around(g, opening(g, (last.current?.latitudeDelta ?? 180) * 111)));
  };
  // De près, le dessin des côtes est trop grossier : la carte de Google le remplace.
  const far = !!region && Math.max(region.latitudeDelta, region.longitudeDelta) > NEAR, vue: Vue = pick === 'earth' ? 'earth' : pick === 'maps' || !far ? 'maps' : 'ocean';
  const touched = useRef(false);
  const sight = useRef<{ p: Point; km: number } | null>(null);
  const flat = () => { const s = sight.current; sight.current = null; if (s) map.current?.animateToRegion(around(s.p, Math.min(s.km, 9000)), 0); };
  const choose = (v: Vue) => { save('carte-vue', v === 'ocean' ? v : ''); if (pick === 'earth' && v !== 'earth') flat(); setPick(v); };
  useEffect(() => { if (route) setPick('maps'); }, [route]);
  const [ready, setReady] = useState(false), taken = useRef(false);
  useEffect(() => {
    // Sans réseau, la carte de Google serait vide : le dessin des côtes reste en place.
    if (!arrive || !ready || off || taken.current) return;
    taken.current = true;
    let live = true, t: ReturnType<typeof setTimeout> | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((calm) => {
      if (!live) return;
      // Les côtes dessinées ne suivent pas un vol : la carte de Google le montre en entier, sauf si la personne a choisi le dessin.
      setPick((old) => old ?? 'maps');
      t = setTimeout(() => { if (!touched.current) map.current?.animateToRegion(around(arrive.p, arrive.km), calm ? 0 : ARRIVE_MS); }, calm ? 0 : ARRIVE_WAIT);
    });
    return () => { live = false; clearTimeout(t); };
  }, [arrive, ready, off]);
  const globePins = useMemo(() => (vue === 'earth' ? pins.map((p) => ({ id: p.id, label: p.label, lat: p.lat, lon: p.lon, radius: zone(p) / 1000, done: p.done })) : []), [vue, pins]);
  const settle = (next: Region, gesture?: boolean) => {
    last.current = next; setScale(world(next)); setRegion((old) => (!old || moved(old, next) ? next : old));
    // La première position annoncée est celle de l'ouverture, pas un mouvement.
    if (!first.current) first.current = next;
    else if (pick === null && (gesture || moved(first.current, next))) setPick('maps');
  };
  return (
    <View style={[{ flex: 1 }, style]} onTouchStart={() => { touched.current = taken.current = true; }}>
      <MapView ref={map} onMapReady={() => setReady(true)} provider={GOOGLE ? PROVIDER_GOOGLE : undefined} style={{ flex: 1 }} rotateEnabled={false} pitchEnabled={false} onRegionChangeComplete={(next, how) => settle(next, how?.isGesture)} {...more}>
        {(off || vue === 'ocean') && far ? <Coasts region={region} /> : null}
        {trace ? <Trajet lines={trace} /> : null}
        {route && GOOGLE && vue === 'maps' && !off ? [[C.nuit, 9], [C.jaune, 5]].map(([color, width], i) => <Polyline key={color} coordinates={route.map((p) => ({ latitude: p.lat, longitude: p.lon }))} strokeColor={color as string} strokeWidth={width as number} zIndex={6 + i} />) : null}
        {grouped(pins, scale).map(({ items: [p, ...others], lat, lon }) => others.length ? <Grappe key={`${p.id} ${others.length}`} at={{ lat, lon }} n={others.length + 1} size={size.group} onPress={() => enter({ lat, lon, items: [p, ...others] })} /> : (
          <Fragment key={`${p.id}${p.done ? ' vue' : ''}`}>
            {zone(p) ? <Circle center={{ latitude: p.lat, longitude: p.lon }} radius={zone(p)} fillColor="rgba(255,212,71,0.35)" strokeColor={C.nuit} strokeWidth={3} zIndex={3} /> : null}
            <Repere p={p} width={size.width} height={size.height} onPress={onPin && (() => onPin(p.id))} />
          </Fragment>
        ))}
      </MapView>
      {vue === 'earth' && last.current ? <Globe markers={globePins} sight={closeUp({ p: { lat: last.current.latitude, lon: last.current.longitude }, km: last.current.latitudeDelta * 111 }, globePins)} onPin={onPin} onStack={onStack} onSight={(s) => { sight.current = s; }}
        onPoint={more.onPress && ((p) => more.onPress!({ nativeEvent: { coordinate: { latitude: p.lat, longitude: p.lon } } } as MapPressEvent))}
        onFail={() => { setPick('maps'); Alert.alert(tr('La vue 3D ne se charge pas. Réessaie plus tard.')); }} /> : null}
      {bar ? bar(<ChoixVue vue={vue} onPick={choose} />) : <View style={{ position: 'absolute', top: 10, right: 10 }}><ChoixVue vue={vue} onPick={choose} /></View>}
    </View>
  );
});
