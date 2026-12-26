import { useState } from 'react';
import { Image, Linking, Share, Text, View } from 'react-native';
import { EARTH_KM, formatPos, googleDirectionsUrl, googleEarthUrl, googleMapsUrl, plusCode, type Point } from '../../core/geo.ts';
import type { Place, Spot } from '../../core/types.ts';
import { fileUrl, SITE } from './api';
import { Button, C, S, T } from './ui';
import { tr } from '../../core/langue.ts';

export const placeText = (b: Pick<Spot, 'spot' | 'city'>): string => [b.spot, b.city].filter(Boolean).join(', ');

/** Sans réseau, une photo qui ne vient pas laisse la place au reste. */
export function PhotoLieu({ uri }: { uri: string }) {
  const [failed, setFailed] = useState('');
  return failed === uri ? null : <Image source={{ uri }} accessibilityLabel={tr("Photo du lieu")} resizeMode="cover" onError={() => setFailed(uri)} style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: C.trait }} />;
}

/** Fiche du lieu : photo, nom, ville, coordonnées et code plus. Une zone n'a ni coordonnées ni code, qui passeraient pour le vrai point. */
export function FicheLieu({ b }: { b: Spot & Point & { place?: Place } }) {
  const text = placeText(b), exact = (b.place ?? 'exacte') === 'exacte';
  if (!b.cover && !text && !exact) return null;
  return (
    <View style={S.bloc}>
      {b.cover ? <PhotoLieu uri={fileUrl(b.cover)} /> : null}
      {text ? <Text style={T.fort}>{text}</Text> : null}
      {exact ? <Text selectable style={T.doux}>{formatPos(b)}{'\n'}{tr`Code plus : ${plusCode(b)}`}</Text> : null}
    </View>
  );
}

/** Liens vers Google, sur la position publique. `name` : dans une liste, VoiceOver dit de quelle bouteille il s'agit. */
export function LiensGoogle({ b, name }: { b: Point & { place: Place }; name?: string }) {
  const links = [[tr('Voir dans Google Maps'), googleMapsUrl(b)], [tr('Voir dans Google Earth'), googleEarthUrl(b, EARTH_KM[b.place])]] as const;
  return <View style={S.actions}>{links.map(([label, url]) => <Button key={label} small kind="contour" label={label} spoken={name && `${label} : ${name}`} onPress={() => Linking.openURL(url)} />)}</View>;
}

export function ActionsLieu({ b }: { b: Point & { id: string; place: Place } }) {
  return (
    <View style={{ gap: 10 }}><View style={S.actions}>
      <Button small kind="contour" label={b.place === 'exacte' ? tr('Itinéraire') : tr('Itinéraire vers la zone')} onPress={() => Linking.openURL(googleDirectionsUrl(b))} />
      <Button small kind="contour" label={tr("Partager")} onPress={() => Share.share({ message: `${SITE}/carte/${b.id}` }).catch(() => {})} />
    </View><LiensGoogle b={b} /></View>
  );
}
