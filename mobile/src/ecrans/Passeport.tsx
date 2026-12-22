import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { parseCountries, passport, type Country } from '../../../core/passeport.ts';
import countriesFile from '../../../web/public/pays.txt';
import { api } from '../api';
import { session } from '../stock';
import { claimFinds, localFinds, type Found } from '../trouvailles';
import { Button, C, day, Link, Page, S, Status, T } from '../ui';

type Line = Omit<Found, 'receipt' | 'signed'>;
let countries: Promise<Country[]> | null = null;
const loadCountries = () => (countries ??= Asset.fromModule(countriesFile).downloadAsync().then((a) => new File(a.localUri!).text()).then(parseCountries).catch(() => { countries = null; return []; }));

/** Nom du pays en français, ou son code si le téléphone ne le connaît pas. */
function countryName(code: string): string {
  try { return new Intl.DisplayNames('fr', { type: 'region' }).of(code) ?? code; } catch { return code; }
}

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
        try { await claimFinds(); finds = (await api<{ finds: Line[] }>('GET', '/me/finds')).finds; }
        catch (e) { note = `${(e as Error).message} Voici les découvertes gardées sur cet appareil.`; }
      }
      if (live) setData({ finds, list, note });
    })();
    return () => { live = false; };
  }, []));
  if (!data) return <Page top><Text style={T.h1}>Mon passeport</Text><Text style={T.doux}>Chargement…</Text></Page>;
  const finds = [...data.finds].sort((a, b) => a.found_at.localeCompare(b.found_at)), known = data.list.length > 0;
  const { km, codes, badges } = passport(finds, data.list);
  const n = (v: number, one: string, many: string) => (
    <View key={many}><Text style={[T.h1, { fontSize: 36, lineHeight: 42, color: C.rouge }]}>{Math.round(v).toLocaleString('fr-FR')}</Text><Text style={T.doux}>{v < 2 ? one : many}</Text></View>
  );
  return (
    <Page top>
      <Text accessibilityRole="header" style={T.h1}>Mon passeport</Text>
      <Status say={data.note ? { text: data.note, bad: true } : null} />
      <View style={[S.actions, { columnGap: 32 }]}>{n(finds.length, 'bouteille trouvée', 'bouteilles trouvées')}{known ? n(codes.length, 'pays', 'pays') : null}{n(km, 'km entre elles', 'km entre elles')}</View>
      {codes.length ? <Text style={T.p}>{codes.map(countryName).join(', ')}</Text> : null}
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>Badges</Text>
        <View style={S.actions}>{badges.filter((b) => known || b.done).map((b) => (
          <View key={b.name} style={{ flexBasis: '46%', flexGrow: 1, padding: 14, borderRadius: 12, borderWidth: 1.5, borderStyle: b.done ? 'solid' : 'dashed', borderColor: b.done ? C.rouge : C.champ, backgroundColor: b.done ? C.blanc : undefined }}>
            <Text style={[T.label, { fontSize: 16, color: b.done ? C.rouge : C.doux }]}>{b.name}</Text><Text style={T.doux}>{b.done ? `Obtenu : ${b.detail}` : b.detail}</Text>
          </View>))}</View>
      </View>
      <View>
        <Text accessibilityRole="header" style={T.h2}>Mes trouvailles</Text>
        {finds.length ? finds.reverse().map((f) => (
          <Pressable key={`${f.bottle_id}${f.found_at}`} accessibilityRole="button" onPress={() => navigate('bouteille', { id: f.bottle_id })} style={S.rangee}>
            <Text style={T.nom}>{f.title || (f.num ? `Bouteille n° ${f.num}` : 'Bouteille disparue')}</Text><Text style={T.doux}>Trouvée le {day(f.found_at)}</Text>
          </Pressable>))
          : <View style={[S.bloc, { paddingVertical: 14, alignItems: 'flex-start' }]}><Text style={T.p}>Aucune pour l'instant.</Text><Button label="Partir en chercher une" onPress={() => navigate('onglets', { screen: 'carte' })} /></View>}
      </View>
      {session.get() ? null : <Link label="Ce passeport est gardé sur cet appareil. Connecte-toi pour ne pas le perdre." onPress={() => navigate('connexion')} />}
    </Page>
  );
}
