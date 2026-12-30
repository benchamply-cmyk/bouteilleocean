import { useNavigation } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Pressable, Text, View } from 'react-native';
import { myKnown } from '../carte';
import { waiting } from '../envoi';
import type { Part, Tabs } from '../nav';
import { freshNews } from '../nouvelles';
import { passages, words } from '../passages';
import { session } from '../stock';
import { foundIds } from '../trouvailles';
import { Titre } from '../affiche';
import { Button, Rond, S, useStock, useLook } from '../ui';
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
    return <Pressable key={p} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={fresh ? tr`${label}, ${fresh} avec du nouveau` : undefined} onPress={() => pick(p)} style={{ flex: 1, minHeight: 50, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? P.plein : 'transparent' }}>
      <Text maxFontSizeMultiplier={1.5} style={[T.label, on && { color: P.surPlein }]}>{n ? `${label}, ${n}` : label}</Text>
      {fresh ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: on ? P.surPlein : P.plein }} /> : null}
    </Pressable>;
  };
  return <>
    <View style={[S.ligne, { alignItems: 'flex-start', justifyContent: 'space-between' }]}>
      <View style={{ flex: 1 }}><Titre text={tr('Carnet de\u00a0bord')} max={56} room={260} /></View>
      <Rond name="reglages" kind="nu" label={tr('Réglages')} onPress={() => navigate('reglages')} />
    </View>
    {token ? null : <Button label={tr('Connexion')} onPress={() => navigate('connexion')} />}
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderWidth: 3, borderColor: P.bord }}>
      {tab('trouvees', tr('Trouvées'), foundIds().size)}{tab('jetees', tr('Jetées'), token ? myKnown().length : 0, news)}
    </View>
  </>;
}

/** Le carnet de bord : ce que j'ai trouvé, et ce que j'ai jeté. */
export function Carnet({ route, navigation }: BottomTabScreenProps<Tabs, 'carnet'>) {
  const part: Part = route.params?.part === 'jetees' ? 'jetees' : 'trouvees', head = <Haut part={part} pick={(p) => navigation.setParams({ part: p })} />;
  return part === 'jetees' ? <Miennes head={head} /> : <Passeport head={head} />;
}
