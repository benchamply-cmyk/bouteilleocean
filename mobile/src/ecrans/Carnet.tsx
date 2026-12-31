import { useNavigation } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useRef, type ComponentRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { myKnown } from '../carte';
import { waiting } from '../envoi';
import type { Part, Tabs } from '../nav';
import { freshNews } from '../nouvelles';
import { passages, words } from '../passages';
import { session } from '../stock';
import { foundIds } from '../trouvailles';
import { Titre } from '../affiche';
import { Bulle, PLUS, usePending } from '../bulles';
import { Button, HAUT, Rond, S, useStock, useLook } from '../ui';
import { Miennes } from './Miennes';
import { Passeport } from './Passeport';
import { tr } from '../../../core/langue.ts';

/** Haut du carnet, commun à ses deux parties : le compte et les réglages, puis le choix entre ce qui a été trouvé et jeté. */
function Haut({ part, pick }: { part: Part; pick: (p: Part) => void }) {
  const { P, T } = useLook();
  const { navigate } = useNavigation(), token = session.get();
  useStock();
  const news = waiting().length + passages().length + words().length + Object.keys(freshNews()).length;
  const tab = (p: Part, label: string, n: number, fresh = 0) => {
    const on = p === part;
    return <Pressable key={p} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={fresh ? tr`${label}, ${fresh} avec du nouveau` : undefined} onPress={() => pick(p)} style={{ flex: 1, minHeight: 46, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: on ? P.plein : 'transparent' }}>
      <Text maxFontSizeMultiplier={1.5} style={[T.label, on && { color: P.surPlein }]}>{n ? `${label}, ${n}` : label}</Text>
      {fresh ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: on ? P.surPlein : P.choisi }} /> : null}
    </Pressable>;
  };
  return <>
    <View style={[S.ligne, { justifyContent: 'space-between' }]}>
      <View style={{ flex: 1 }}><Titre text={tr('Carnet de\u00a0bord')} room={280} /></View>
      <Rond name="reglages" kind="nu" label={tr('Réglages')} onPress={() => navigate('reglages')} />
    </View>
    {token ? null : <Button label={tr('Connexion')} onPress={() => navigate('connexion')} />}
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 1, borderWidth: 1, borderRadius: 25, borderColor: P.encre }}>
      {tab('trouvees', tr('Trouvées'), foundIds().size)}{tab('jetees', tr('Jetées'), token ? myKnown().length : 0, news)}
    </View>
  </>;
}

/** Le carnet de bord : ce que j'ai trouvé, et ce que j'ai jeté. */
export function Carnet({ route, navigation }: BottomTabScreenProps<Tabs, 'carnet'>) {
  const inset = useSafeAreaInsets(), plus = usePending('carnet') ? PLUS : 0, feuille = useRef<ComponentRef<typeof View>>(null);
  const part: Part = route.params?.part === 'jetees' ? 'jetees' : 'trouvees', head = <Haut part={part} pick={(p) => navigation.setParams({ part: p })} />;
  return <><View style={{ flex: 1 }}>{part === 'jetees' ? <Miennes head={head} plus={plus} /> : <Passeport head={head} plus={plus} />}</View><View ref={feuille} collapsable={false} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: inset.top + HAUT.onglet + plus }} /><Bulle name="carnet" targets={[feuille]} /></>;
}
