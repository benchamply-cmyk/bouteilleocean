import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Fragment, forwardRef, useEffect, useMemo, useState } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Circle, Marker, Polygon, PROVIDER_GOOGLE, type MapViewProps, type Region } from 'react-native-maps';
import { parseCoasts, type Point, type Ring } from '../../core/geo.ts';
import coastsFile from '../../web/public/cotes.txt';
import type { Place } from '../../core/types.ts';
import { PIN } from '../../core/timbres.ts';
import { useOffline } from './reseau';
import { pinOf } from './timbres';
import { C } from './ui';

/** Rayon affiché, en mètres, autour d'une position approximative. */
const RADIUS: Record<Place, number> = { exacte: 0, quartier: 800, region: 8000 };
export type Pin = Point & { id: string; label: string; place: Place };

/** Zone de carte autour d'un point, large de `km` kilomètres. */
export const around = (p: Point, km: number) => ({ latitude: p.lat, longitude: p.lon, latitudeDelta: km / 111, longitudeDelta: km / (111 * Math.max(0.1, Math.cos((p.lat * Math.PI) / 180))) });
export const span = (place: Place): number => (place === 'exacte' ? 2 : place === 'quartier' ? 5 : 40);

/** Google Maps, ou Apple Plans dans une app iPhone compilée sans clé Google. */
const GOOGLE = Platform.OS === 'android' || !!process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS;

let coasts: Promise<Ring[]> | null = null;
const loadCoasts = () => (coasts ??= Asset.fromModule(coastsFile).downloadAsync().then((a) => new File(a.localUri!).text()).then(parseCoasts).catch(() => { coasts = null; return []; }));

/** Contour des côtes, inclus dans l'app : sans réseau, le fournisseur de cartes ne montre qu'un fond vide. */
function Coasts({ region: r }: { region: Region }) {
  const [rings, setRings] = useState<Ring[]>([]);
  useEffect(() => { let live = true; void loadCoasts().then((l) => { if (live) setRings(l); }); return () => { live = false; }; }, []);
  // Seulement ce qui se voit : de loin, les petites îles ne sont pas dessinées.
  const seen = useMemo(() => {
    const { latitude: lat, longitude: lon, latitudeDelta: h, longitudeDelta: w } = r, least = Math.max(h, w) / 100;
    return rings.filter((q) => q.maxLat > lat - h && q.minLat < lat + h && q.maxLon > lon - w && q.minLon < lon + w && Math.max(q.maxLat - q.minLat, q.maxLon - q.minLon) > least);
  }, [rings, r]);
  return <>{seen.map((q) => <Polygon key={`${q.pts.length} ${q.pts[0].join()}`} coordinates={q.pts.map(([longitude, latitude]) => ({ latitude, longitude }))} fillColor="rgba(234,246,248,0.55)" strokeColor={C.nuit} strokeWidth={1.5} />)}</>;
}

export const Plan = forwardRef<MapView, Omit<MapViewProps, 'style'> & { pins: Pin[]; onPin?: (id: string) => void; style?: StyleProp<ViewStyle> }>(function Plan({ pins, onPin, style, ...more }, ref) {
  const off = useOffline(), [region, setRegion] = useState(more.initialRegion);
  return (
    <MapView ref={ref} provider={GOOGLE ? PROVIDER_GOOGLE : undefined} style={[{ flex: 1 }, style]} rotateEnabled={false} pitchEnabled={false} onRegionChangeComplete={setRegion} {...more}>
      {off && region ? <Coasts region={region} /> : null}
      {pins.map((p) => (
        <Fragment key={p.id}>
          {RADIUS[p.place] ? <Circle center={{ latitude: p.lat, longitude: p.lon }} radius={RADIUS[p.place]} fillColor="rgba(255,212,71,0.3)" strokeColor={C.jaune} strokeWidth={3} /> : null}
          <Marker identifier={p.id} coordinate={{ latitude: p.lat, longitude: p.lon }} image={pinOf({ id: p.id, title: p.label })} anchor={{ x: 0.5, y: 1 }} centerOffset={{ x: 0, y: -PIN.height / 2 }} accessibilityLabel={p.label} onPress={onPin && (() => onPin(p.id))} />
        </Fragment>
      ))}
    </MapView>
  );
});
