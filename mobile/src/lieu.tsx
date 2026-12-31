import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { formatPos, plusCode, type Point } from '../../core/geo.ts';
import type { Place, Spot } from '../../core/types.ts';
import { fileUrl } from './api';
import { S, useLook } from './ui';
import { tr } from '../../core/langue.ts';

export const placeText = (b: Pick<Spot, 'spot' | 'city'>): string => [b.spot, b.city].filter(Boolean).join(', ');

/** Sans réseau, une photo qui ne vient pas laisse la place au reste. */
export function PhotoLieu({ uri, small = false }: { uri: string; small?: boolean }) {
  const { P } = useLook();
  const [failed, setFailed] = useState('');
  return failed === uri ? null : <Image source={{ uri }} accessibilityLabel={tr("Photo du lieu")} resizeMode="cover" onError={() => setFailed(uri)} style={{ width: small ? 180 : '100%', aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: P.trait }} />;
}

/** Fiche du lieu (`before` : bouteille encore fermée, la photo reste petite) : photo, nom, ville, coordonnées et code plus. Une zone n'a ni coordonnées ni code, qui passeraient pour le vrai point. */
export function FicheLieu({ b, before = false }: { b: Spot & Point & { place?: Place }; before?: boolean }) {
  const { T } = useLook();
  const text = placeText(b), exact = (b.place ?? 'exacte') === 'exacte';
  if (!b.cover && !text && !exact) return null;
  return (
    <View style={S.bloc}>
      {b.cover ? <PhotoLieu uri={fileUrl(b.cover)} small={before} /> : null}
      {text ? <Text style={T.signature}>{text}</Text> : null}
      {exact ? <Text selectable style={T.doux}>{formatPos(b)}{'\n'}{tr`Code plus : ${plusCode(b)}`}</Text> : null}
    </View>
  );
}
