// Le style « Affiche » : grands titres, photos de l'océan et bouteille.
import { useMemo, useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View, type ImageRequireSource, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { BOTTLE, POSE_RATIO, POSTERS, posterOf, TIGHT, titleSize, type Photo } from '../../core/affiche.ts';
import { C, ECRIT, F, SurNuit, useLook } from './ui';

export const PHOTOS: Record<Photo, ImageRequireSource> = { houle: require('../assets/images/houle.jpg'), soir: require('../assets/images/soir.jpg'), plage: require('../assets/images/plage.jpg') };
export const PICTURES = {
  droite: require('../assets/images/droite.png'), pose: require('../assets/images/pose.png'), /** La même, son pied déjà sous l'eau. */ eau: require('../assets/images/eau.png'),
  vide: require('../assets/images/vide.png'),
  ouverte: require('../assets/images/ouverte.png'), bouchon: require('../assets/images/bouchon.png'), rouleau: require('../assets/images/rouleau.png'),
} satisfies Record<string, ImageRequireSource>;
/** Largeur divisée par hauteur des photos, et endroit montré en premier. */
const RATIO = 1.5, FOCUS: Record<Photo, [number, number]> = { houle: [0.5, 0.7], soir: [0.32, 0.5], plage: [0.7, 0.5] };

/** Titre géant, en capitales : son corps suit la place et ses mots restent entiers. */
export function Titre({ text, max = 62, min, room, color, label = text, header = true, ecrit = false, style }: { text: string; max?: number; min?: number; /** Largeur disponible, celle de la page par défaut. */ room?: number; color?: string; label?: string; header?: boolean; /** Écrit par un membre : dans son écriture, sans capitales. */ ecrit?: boolean; style?: StyleProp<TextStyle> }) {
  const { P } = useLook();
  const { width } = useWindowDimensions(), shown = text.replace(/ ([?!:»])/g, '\u00a0$1'), size = titleSize(shown, room ?? width - 40, max, min);
  return <Text accessibilityRole={header ? 'header' : undefined} accessibilityLabel={label} maxFontSizeMultiplier={1} style={[ecrit ? said(size) : big(size), { color: color ?? P.titre }, style]}>{shown}</Text>;
}
/** Lettres d'affiche. La marge du haut garde les accents des capitales. */
export const big = (size: number): TextStyle => ({ fontFamily: F.titre, fontSize: size, lineHeight: Math.round(size * 0.94), letterSpacing: -TIGHT * size, textTransform: 'uppercase', paddingTop: Math.round(size * 0.1) });

/** Grand titre écrit par un membre. Son écriture est plus étroite que l'affiche : elle peut être un peu plus grande. */
export const said = (size: number): TextStyle => ({ fontFamily: ECRIT.gras, fontSize: Math.round(size * 1.12), lineHeight: Math.round(size * 1.2), letterSpacing: -0.01 * size });

/** Photo qui remplit une place de taille connue, cadrée sur son sujet. */
export function Fond({ photo, width, height, at }: { photo: Photo; width: number; height: number; at?: number }) {
  const w = Math.max(width, height * RATIO), h = w / RATIO, [x, y] = FOCUS[photo];
  return <Image accessible={false} source={PHOTOS[photo]} fadeDuration={0} style={{ position: 'absolute', left: (width - w) * (at ?? x), top: (height - h) * y, width: w, height: h }} />;
}

/** Bandeau photo en tête de page, d'un bord à l'autre. `under` : hauteur prise sous la barre d'état. `covered` : hauteur du bas cachée par la feuille posée dessus ; un long titre agrandit la photo au lieu de passer dessous. */
export function Bandeau({ photo, height, under = 0, covered = 0, children }: { photo: Photo; height: number; under?: number; covered?: number; children?: ReactNode }) {
  const { width } = useWindowDimensions(), [text, setText] = useState(0), h = Math.max(height + under, text + covered);
  return <SurNuit.Provider value><View style={{ height: h, marginHorizontal: -20, marginTop: -20 - (under ? under - 4 : 0), overflow: 'hidden', backgroundColor: C.profond }}>
    <Fond photo={photo} width={width} height={h} /><View onLayout={(e) => setText(Math.ceil(e.nativeEvent.layout.height))} style={{ padding: 20, paddingTop: under + 16, gap: 6 }}>{children}</View></View></SurNuit.Provider>;
}

/** La mer au soir, un titre, et la bouteille qui flotte devant. */
export function Depart({ text, label, max = 128, height = 430, under = 0, ecrit }: { text: string; ecrit?: boolean; label?: string; max?: number; height?: number; under?: number }) {
  const { width } = useWindowDimensions(), h = height * 0.8, w = h * POSE_RATIO;
  return <Bandeau photo="soir" height={height} under={under}><Titre text={text} ecrit={ecrit} label={label} max={max} color={C.jaune} />
    <Image accessible={false} source={PICTURES.eau} fadeDuration={0} style={{ position: 'absolute', width: w, height: h, left: width * 0.54 - w / 2, top: under + height * 0.22 }} /></Bandeau>;
}

/** Affichette d'une bouteille, avec son nom en grand si on le donne. */
export function Affichette({ id, width, name, ecrit, style }: { id: string; width: number; name?: string; ecrit?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = useMemo(() => POSTERS[posterOf(id)], [id]), height = width * 1.25, h = height * 0.78, w = (h * BOTTLE.width) / BOTTLE.height;
  return <View accessible={false} style={[{ width, height, overflow: 'hidden', backgroundColor: p.color }, style]}>
    {p.photo ? <Fond photo={p.photo} width={width} height={height} at={p.at} /> : null}
    {name ? <View style={E.nom}><Titre text={name} ecrit={ecrit} max={width * 0.23} min={10} room={width * 0.88} color={p.ink} header={false} /></View> : null}
    <Image accessible={false} source={PICTURES.droite} fadeDuration={0} style={{ position: 'absolute', width: w, height: h, left: (width - w) / 2, top: height * (name ? 0.6 : 0.53) - h / 2, transform: [{ rotate: `${p.tilt}deg` }] }} />
  </View>;
}
const E = StyleSheet.create({ nom: { paddingHorizontal: '6%', paddingTop: '4%' } });
