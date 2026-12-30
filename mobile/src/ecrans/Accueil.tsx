import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';
import { Image, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { POSE_RATIO } from '../../../core/affiche.ts';
import { Fond, PICTURES, Titre } from '../affiche';
import { nav, type Tabs } from '../nav';
import { load, save, session } from '../stock';
import { Button, C, S, SurNuit, T_NUIT } from '../ui';
import { tr } from '../../../core/langue.ts';

const SEEN = 'accueil-vu';
export const welcomed = (): boolean => load(SEEN, false);

/** Page d'accueil du site, montrée une seule fois, à la première ouverture. Un lien reçu s'ouvre par-dessus. */
export function Accueil({ done }: { done: (tab: keyof Tabs) => void }) {
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), focused = useIsFocused(), tall = height * 0.56;
  const leave = (tab: keyof Tabs) => { save(SEEN, true); done(tab); };
  return (
    <SurNuit.Provider value>
      <View style={{ flex: 1, backgroundColor: C.profond }}>
        {focused ? <StatusBar style="light" /> : null}
        <Fond photo="soir" width={width} height={height} />
        <Image accessible={false} source={PICTURES.eau} fadeDuration={0} style={{ position: 'absolute', height: tall, width: tall * POSE_RATIO, left: width * 0.52 - (tall * POSE_RATIO) / 2, top: height * 0.25 }} />
        {/* Le bas de la photo s'assombrit : le texte reste lisible devant la bouteille. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <Svg width={width} height={height * 0.55}><Defs><LinearGradient id="ombre" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.profond} stopOpacity={0} /><Stop offset="0.45" stopColor={C.profond} stopOpacity={0.8} /><Stop offset="1" stopColor={C.profond} stopOpacity={0.9} /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#ombre)" /></Svg>
        </View>
        <ScrollView alwaysBounceVertical={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: 40, paddingHorizontal: 20, paddingTop: inset.top + 20, paddingBottom: inset.bottom + 20 }}>
          <Titre text={tr('Écris\u00a0ici. On\u00a0te\u00a0lira là-bas.')} max={100} color={C.jaune} />
          <View style={S.bloc}>
            <Text style={T_NUIT.fort}>{tr('Des messages en bouteille, partout dans le monde. Va les chercher et laisse le tien.')}</Text>
            <Text style={T_NUIT.p}>{tr('Pose une bouteille où tu veux sur la carte. Tout le monde voit l\'aperçu. Pour lire la suite, il faut y aller.')}</Text>
            <Button big label={tr('Jeter une bouteille')} onPress={() => leave('ecrire')} />
            <Button big kind="contour" label={tr('Explorer la carte')} onPress={() => leave('carte')} />
            {session.get() ? null : <Button big kind="contour" label={tr('Connexion')} onPress={() => { leave('miennes'); nav.navigate('connexion'); }} />}
          </View>
        </ScrollView>
      </View>
    </SurNuit.Provider>
  );
}
