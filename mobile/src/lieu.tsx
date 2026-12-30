import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Image, Share, Text, View } from 'react-native';
import { formatPos, plusCode, type Point } from '../../core/geo.ts';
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

/** Itinéraire tracé dans l'app. `name` : dans une liste, VoiceOver dit de quelle bouteille il s'agit. */
export function Itineraire({ b, name }: { b: { id: string; place: Place }; name?: string }) {
  const { navigate } = useNavigation(), label = b.place === 'exacte' ? tr('Itinéraire') : tr('Itinéraire vers la zone');
  return <Button small kind="contour" label={label} spoken={name && `${label} : ${name}`} onPress={() => navigate('itineraire', { id: b.id })} />;
}

export function ActionsLieu({ b }: { b: { id: string; place: Place } }) {
  return (
    <View style={S.actions}>
      <Itineraire b={b} />
      <Button small kind="contour" label={tr("Partager")} onPress={() => Share.share({ message: `${SITE}/carte/${b.id}` }).catch(() => {})} />
    </View>
  );
}
