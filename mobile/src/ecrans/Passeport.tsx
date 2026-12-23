import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { parseCountries, passport, type Country } from '../../../core/passeport.ts';
import countriesFile from '../../../web/public/pays.txt';
import { api } from '../api';
import { load, save, session } from '../stock';
import { claimFinds, localFinds, type Found } from '../trouvailles';
import { Timbre } from '../timbres';
import { countryName } from '../pays';
import { Button, C, day, Link, Page, S, Status, T } from '../ui';

const SEEN = 'passeport';
type Line = Omit<Found, 'receipt' | 'signed'>;
let countries: Promise<Country[]> | null = null;
const loadCountries = () => (countries ??= Asset.fromModule(countriesFile).downloadAsync().then((a) => new File(a.localUri!).text()).then(parseCountries).catch(() => { countries = null; return []; }));

export function Passeport() {
  const { navigate } = useNavigation();
  const [data, setData] = useState<{ finds: Line[]; list: Country[]; note: string } | null>(null);
  useFocusEffect(useCallback(() => {
    let live = true;
    void (async () => {
      const list = await loadCountries();
      let finds: Line[] = localFinds(), note = '';
      if (live) setData((d) => d ?? { finds, list, note });
      if (session.get()) {
        try { await claimFinds(); finds = (await api<{ finds: Line[] }>('GET', '/me/finds')).finds; save(SEEN, finds); }
        catch (e) {
          // Dernier passeport reçu, complété par ce qui a été trouvé depuis.
          const seen = load<Line[]>(SEEN, []), has = new Set(seen.map((f) => f.bottle_id));
          finds = [...seen, ...localFinds().filter((f) => !has.has(f.bottle_id))];
          note = `${(e as Error).message} Voici les découvertes gardées sur cet appareil.`;
        }
      }
      if (live) setData({ finds, list, note });
    })();
    return () => { live = false; };
  }, []));
  if (!data) return <Page top><Text style={T.h1}>Mon passeport</Text><Text style={T.doux}>Chargement…</Text></Page>;
  const finds = [...data.finds].sort((a, b) => a.found_at.localeCompare(b.found_at)), known = data.list.length > 0;
  const { km, codes, badges } = passport(finds, data.list);
  const n = (v: number, one: string, many: string) => (
    <View key={many}><Text style={[T.h1, { fontSize: 50, lineHeight: 50, color: C.bleu }]}>{Math.round(v).toLocaleString('fr-FR')}</Text><Text style={T.doux}>{v < 2 ? one : many}</Text></View>
  );
  return (
    <Page top>
      <Text accessibilityRole="header" style={T.h1}>Mon passeport</Text>
      <Status say={data.note ? { text: data.note, bad: true } : null} />
      <View style={[S.actions, { columnGap: 32 }]}>{n(finds.length, 'bouteille trouvée', 'bouteilles trouvées')}{known ? n(codes.length, 'pays', 'pays') : null}{n(km, 'km entre elles', 'km entre elles')}</View>
      {codes.length ? <Text style={T.p}>{codes.map(countryName).join(', ')}</Text> : null}
      <View style={[S.bloc, { gap: 16 }]}>
        <Text accessibilityRole="header" style={T.h2}>Mes timbres</Text>
        <View style={A.album}>
          {finds.reverse().map((f, i) => (
            <Pressable key={`${f.bottle_id}${f.found_at}`} accessibilityRole="button" onPress={() => navigate('bouteille', { id: f.bottle_id })} style={A.case}>
              <Timbre b={{ id: f.bottle_id, title: f.title }} width={128} tilt={i % 2 ? 2 : -2} />
              <Text style={T.nom}>{f.title || (f.num ? `Bouteille n° ${f.num}` : 'Bouteille disparue')}</Text><Text style={T.doux}>Trouvée le {day(f.found_at)}</Text>
            </Pressable>))}
          <View style={A.case}><View style={A.vide}><Text style={[T.doux, { textAlign: 'center' }]}>{finds.length ? 'La place du prochain' : 'La place du premier'}</Text></View></View>
        </View>
        <Button label={finds.length ? 'Chercher le prochain' : 'Partir chercher le premier'} onPress={() => navigate('onglets', { screen: 'carte' })} />
      </View>
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>Badges</Text>
        <View style={S.actions}>{badges.filter((b) => known || b.done).map((b) => (
          <View key={b.name} style={{ flexBasis: '46%', flexGrow: 1, padding: 14, borderRadius: 6, borderWidth: 2.5, borderStyle: b.done ? 'solid' : 'dashed', borderColor: b.done ? C.jaune : C.champ, backgroundColor: b.done ? C.jaune : undefined }}>
            <Text style={[T.nom, !b.done && { color: C.doux }]}>{b.name}</Text><Text style={[T.doux, b.done && { color: C.nuit }]}>{b.done ? `Obtenu : ${b.detail}` : b.detail}</Text>
          </View>))}</View>
      </View>
      {session.get() ? null : <Link label="Ce passeport est gardé sur cet appareil. Connecte-toi pour ne pas le perdre." onPress={() => navigate('connexion')} />}
    </Page>
  );
}
const A = StyleSheet.create({
  album: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 22, padding: 16, backgroundColor: C.blanc },
  case: { width: '50%', gap: 5, paddingRight: 8 },
  vide: { width: 126, height: 150, borderWidth: 2.5, borderStyle: 'dashed', borderColor: C.champ, alignItems: 'center', justifyContent: 'center', padding: 10 },
});
