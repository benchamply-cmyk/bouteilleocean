import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { big, Fond, Titre } from '../affiche';
import { nav, type Tabs } from '../nav';
import { load, save, session } from '../stock';
import { Button, C, Link, S, SurNuit, T_NUIT } from '../ui';
import { tr } from '../../../core/langue.ts';

const SEEN = 'accueil-vu';
export const welcomed = (): boolean => load(SEEN, false);

/** Les trois étapes de la page d'accueil du site. */
const steps = () => [
  [tr('Choisis'), tr('Chaque repère de la carte est une bouteille. Lis son aperçu.')],
  [tr('Vas-y'), tr('Suis l\'itinéraire. Parfois, des indices se dévoilent en approchant.')],
  [tr('Ouvre'), tr('Assez près, le message s\'ouvre sur ton téléphone. Laisse un mot à son auteur.')]];

/** Page d'accueil, montrée une seule fois, à la première ouverture, puis à la demande depuis les réglages. Un lien reçu s'ouvre par-dessus. */
export function Accueil({ done }: { done: (tab: keyof Tabs) => void }) {
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), focused = useIsFocused();
  const leave = (tab: keyof Tabs) => { save(SEEN, true); done(tab); };
  return (
    <SurNuit.Provider value>
      <View style={{ flex: 1, backgroundColor: C.profond }}>
        {focused ? <StatusBar style="light" /> : null}
        <Fond photo="soir" width={width} height={height} />
        {/* Le bas de la photo s'assombrit : le texte reste lisible. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <Svg width={width} height={height * 0.75}><Defs><LinearGradient id="ombre" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.profond} stopOpacity={0} /><Stop offset="0.35" stopColor={C.profond} stopOpacity={0.8} /><Stop offset="1" stopColor={C.profond} stopOpacity={0.9} /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#ombre)" /></Svg>
        </View>
        <ScrollView alwaysBounceVertical={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: 40, paddingHorizontal: 20, paddingTop: inset.top + 20, paddingBottom: inset.bottom + 20 }}>
          <Titre text={tr('Écris\u00a0ici. On\u00a0te\u00a0lira là-bas.')} max={100} color={C.jaune} />
          <View style={S.bloc}>
            <Text style={T_NUIT.fort}>{tr('La chasse au trésor des messages en bouteille.')}</Text>
            {steps().map(([title, text]) => <View key={title} accessible style={{ gap: 2 }}><Text style={[big(23), { color: C.jaune }]}>{title}</Text><Text style={T_NUIT.p}>{text}</Text></View>)}
            <Button big label={tr('Explorer la carte')} onPress={() => leave('carte')} />
            <Button big kind="contour" label={tr('Jeter une bouteille')} onPress={() => leave('ecrire')} />
            {session.get() ? null : <Link label={tr('J\'ai déjà un compte')} onPress={() => { leave('miennes'); nav.navigate('connexion'); }} />}
          </View>
        </ScrollView>
      </View>
    </SurNuit.Provider>
  );
}
