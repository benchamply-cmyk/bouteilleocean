// Titres, photos de l'océan et bouteille.
import { useMemo } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View, type ImageRequireSource, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { BOTTLE, POSE_RATIO, POSTERS, posterOf, titleSize, type Photo } from '../../core/affiche.ts';
import { C, F, useLook } from './ui';

export const PHOTOS: Record<Photo, ImageRequireSource> = { houle: require('../assets/images/houle.jpg'), soir: require('../assets/images/soir.jpg'), plage: require('../assets/images/plage.jpg') };
export const PICTURES = {
  droite: require('../assets/images/droite.png'), pose: require('../assets/images/pose.png'), /** La même, son pied déjà sous l'eau. */ eau: require('../assets/images/eau.png'),
  vide: require('../assets/images/vide.png'),
  ouverte: require('../assets/images/ouverte.png'), bouchon: require('../assets/images/bouchon.png'), rouleau: require('../assets/images/rouleau.png'),
} satisfies Record<string, ImageRequireSource>;
/** Largeur divisée par hauteur des photos, et endroit montré en premier. */
const RATIO = 1.5, FOCUS: Record<Photo, [number, number]> = { houle: [0.5, 0.7], soir: [0.32, 0.5], plage: [0.7, 0.5] };

/** Titre d'une page : son corps suit la place et ses mots restent entiers. */
export function Titre({ text, max = 34, min, room, color, label = text, header = true, lines, style }: { text: string; max?: number; min?: number; /** Largeur disponible, celle de la page par défaut. */ room?: number; color?: string; label?: string; header?: boolean; /** Lignes montrées au plus. */ lines?: number; style?: StyleProp<TextStyle> }) {
  const { P } = useLook();
  const { width } = useWindowDimensions(), shown = text.replace(/ ([?!:»])/g, '\u00a0$1'), size = titleSize(shown, room ?? width - 40, max, min);
  return <Text accessibilityRole={header ? 'header' : undefined} accessibilityLabel={label} maxFontSizeMultiplier={1.2} numberOfLines={lines} style={[big(size), { color: color ?? P.titre }, style]}>{shown}</Text>;
}
export const big = (size: number): TextStyle => ({ fontFamily: F.titre, fontSize: size, lineHeight: Math.round(size * 1.1) });

/** Photo qui remplit une place de taille connue, cadrée sur son sujet. */
export function Fond({ photo, width, height, at }: { photo: Photo; width: number; height: number; at?: number }) {
  const w = Math.max(width, height * RATIO), h = w / RATIO, [x, y] = FOCUS[photo];
  return <Image accessible={false} source={PHOTOS[photo]} fadeDuration={0} style={{ position: 'absolute', left: (width - w) * (at ?? x), top: (height - h) * y, width: w, height: h }} />;
}

/** Une bouteille qui part ou qui arrive : son nom, puis elle, sur l'océan. À donner en `head` d'une page ; un long titre agrandit l'océan au lieu de passer devant elle. */
export function Depart({ text, label, max = 40, height = 230 }: { text: string; label?: string; max?: number; height?: number }) {
  return <><Titre text={text} label={label} max={max} /><Image accessible={false} source={PICTURES.eau} fadeDuration={0} style={{ alignSelf: 'center', width: height * POSE_RATIO, height }} /></>;
}

/** Affichette d'une bouteille, avec son nom en grand si on le donne. */
export function Affichette({ id, width, name, style }: { id: string; width: number; name?: string; style?: StyleProp<ViewStyle> }) {
  const p = useMemo(() => POSTERS[posterOf(id)], [id]), height = width * 1.25, h = height * (name ? 0.5 : 0.78), w = (h * BOTTLE.width) / BOTTLE.height;
  return <View accessible={false} style={[{ width, height, borderRadius: Math.min(14, width / 8), overflow: 'hidden', backgroundColor: p.color, borderWidth: p.color === C.blanc ? 1 : 0, borderColor: C.trait }, style]}>
    {p.photo ? <Fond photo={p.photo} width={width} height={height} at={p.at} /> : null}
    {name ? <View style={E.nom}><Titre text={name} max={width * 0.15} min={10} room={width * 0.88} color={p.ink} header={false} lines={5} /></View> : null}
    <Image accessible={false} source={PICTURES.droite} fadeDuration={0} style={{ position: 'absolute', width: w, height: h, left: (width - w) / 2, top: height * (name ? 0.72 : 0.53) - h / 2, transform: [{ rotate: `${p.tilt}deg` }] }} />
  </View>;
}
const E = StyleSheet.create({ nom: { paddingHorizontal: '6%', paddingTop: '4%' } });
