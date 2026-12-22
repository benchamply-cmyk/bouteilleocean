import { Fragment, forwardRef } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE, type MapViewProps } from 'react-native-maps';
import type { Point } from '../../core/geo.ts';
import type { Place } from '../../core/types.ts';
import { PIN } from '../../core/timbres.ts';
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

export const Plan = forwardRef<MapView, Omit<MapViewProps, 'style'> & { pins: Pin[]; onPin?: (id: string) => void; style?: StyleProp<ViewStyle> }>(function Plan({ pins, onPin, style, ...more }, ref) {
  return (
    <MapView ref={ref} provider={GOOGLE ? PROVIDER_GOOGLE : undefined} style={[{ flex: 1 }, style]} rotateEnabled={false} pitchEnabled={false} {...more}>
      {pins.map((p) => (
        <Fragment key={p.id}>
          {RADIUS[p.place] ? <Circle center={{ latitude: p.lat, longitude: p.lon }} radius={RADIUS[p.place]} fillColor="rgba(255,212,71,0.3)" strokeColor={C.jaune} strokeWidth={3} /> : null}
          <Marker identifier={p.id} coordinate={{ latitude: p.lat, longitude: p.lon }} image={pinOf({ id: p.id, title: p.label })} anchor={{ x: 0.5, y: 1 }} centerOffset={{ x: 0, y: -PIN.height / 2 }} accessibilityLabel={p.label} onPress={onPin && (() => onPin(p.id))} />
        </Fragment>
      ))}
    </MapView>
  );
});
