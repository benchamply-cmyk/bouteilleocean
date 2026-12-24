import { useMemo } from 'react';
import { StyleSheet, View, type ImageRequireSource, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { motifOf, postmarkSvg, sceneSvg, STAMP_RATIO, stampSvg, type Motif } from '../../core/timbres.ts';
import { F } from './ui';

type Shown = { id: string; title?: string };

/** Timbre d'une bouteille. Une fois jetée, elle flotte dedans. */
export function Timbre({ b, width = 104, thrown = true, tilt = 0, style }: { b: Shown; width?: number; thrown?: boolean; tilt?: number; style?: StyleProp<ViewStyle> }) {
  const motif = motifOf(b.id, b.title), xml = useMemo(() => stampSvg(motif, thrown), [motif, thrown]);
  return <View accessible={false} style={[{ width, height: width / STAMP_RATIO, transform: [{ rotate: `${tilt}deg` }] }, style]}><SvgXml xml={xml} width="100%" height="100%" /></View>;
}

/** Le décor du timbre, sur toute la largeur, sans les marges de la page. */
export function Decor({ b }: { b: Shown }) {
  const motif = motifOf(b.id, b.title), xml = useMemo(() => sceneSvg(motif, true), [motif]);
  return <View accessible={false} style={E.decor}><SvgXml xml={xml} width="100%" height={470} /></View>;
}
const E = StyleSheet.create({ decor: { height: 330, marginHorizontal: -20, marginTop: -20, marginBottom: -110, overflow: 'hidden' } });

export function Cachet({ word, iso }: { word: string; iso: string }) {
  const xml = useMemo(() => postmarkSvg(word, iso, F.titre), [word, iso]);
  return <View accessible={false}><SvgXml xml={xml} width={84} height={84} /></View>;
}

/** Repères de la carte, dessinés d'avance par scripts/images.mjs : une image coûte moins cher qu'un dessin sur chaque repère. */
const PINS: Record<Motif, ImageRequireSource> = {
  phare: require('../assets/reperes/phare.png'), pont: require('../assets/reperes/pont.png'), baleine: require('../assets/reperes/baleine.png'),
  ile: require('../assets/reperes/ile.png'), voilier: require('../assets/reperes/voilier.png'), cabines: require('../assets/reperes/cabines.png'),
};
/** Bouteille qu'on est en train de poser sur la carte. */
export const BOTTLE: ImageRequireSource = require('../assets/reperes/bouteille.png');
export const pinOf = (b: Shown): ImageRequireSource => PINS[motifOf(b.id, b.title)];
