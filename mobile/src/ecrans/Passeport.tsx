import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { passport, type Country } from '../../../core/passeport.ts';
import { api } from '../api';
import { load, save, session } from '../stock';
import { claimFinds, localFinds, SEEN, type Found } from '../trouvailles';
import { Affichette, big, Titre } from '../affiche';
import { countryName, loadCountries } from '../pays';
import { Button, C, day, Link, Page, S, Status, T } from '../ui';
import { LOCALE, tr } from '../../../core/langue.ts';

type Line = Omit<Found, 'receipt' | 'signed'>;

export function Passeport() {
  const { navigate } = useNavigation(), { width } = useWindowDimensions(), side = (width - 52) / 2;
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
          // Dernier carnet de bord reçu, complété par ce qui a été trouvé depuis.
          const seen = load<Line[]>(SEEN, []), has = new Set(seen.map((f) => f.bottle_id));
          finds = [...seen, ...localFinds().filter((f) => !has.has(f.bottle_id))];
          note = tr`${(e as Error).message} Voici les découvertes gardées sur cet appareil.`;
        }
      }
      if (live) setData({ finds, list, note });
    })();
    return () => { live = false; };
  }, []));
  if (!data) return <Page top><Titre text={tr("Mon carnet de bord")} /><Text style={T.doux}>{tr('Chargement…')}</Text></Page>;
  const finds = [...data.finds].sort((a, b) => a.found_at.localeCompare(b.found_at)), known = data.list.length > 0;
  const { km, codes, badges } = passport(finds, data.list);
  const n = (v: number, one: string, many: string) => (
    <View key={many}><Text style={[big(60), { color: C.nuit }]}>{Math.round(v).toLocaleString(LOCALE)}</Text><Text style={T.doux}>{v < 2 ? one : many}</Text></View>
  );
  return (
    <Page top>
      <Titre text={tr("Mon carnet de bord")} />
      <Status say={data.note ? { text: data.note, bad: true } : null} />
      <View style={[S.actions, { columnGap: 32 }]}>{n(finds.length, tr('bouteille trouvée'), tr('bouteilles trouvées'))}{known ? n(codes.length, 'pays', 'pays') : null}{n(km, tr('km entre elles'), tr('km entre elles'))}</View>
      {codes.length ? <Text style={T.p}>{codes.map(countryName).join(', ')}</Text> : null}
      <View style={[S.bloc, { gap: 16 }]}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Mes trouvailles')}</Text>
        <View style={A.album}>
          {finds.reverse().map((f) => {
            const name = f.title || (f.num ? tr`Bouteille n° ${f.num}` : tr('Bouteille disparue')), found = tr`Trouvée le ${day(f.found_at)}`;
            return <Pressable key={`${f.bottle_id}${f.found_at}`} accessibilityRole="button" accessibilityLabel={`${name}, ${found}`} onPress={() => navigate('bouteille', { id: f.bottle_id })} style={{ width: side, gap: 5 }}>
              <Affichette id={f.bottle_id} name={name} width={side} /><Text style={T.doux}>{found}</Text>
            </Pressable>;
          })}
          <View style={[A.vide, { width: side, height: side * 1.25 }]}><Text style={[T.doux, { textAlign: 'center' }]}>{finds.length ? tr('La place de la prochaine') : tr('La place de la première')}</Text></View>
        </View>
        <Button label={finds.length ? tr('Chercher la prochaine') : tr('Partir chercher la première')} onPress={() => navigate('onglets', { screen: 'carte' })} />
      </View>
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Badges')}</Text>
        <View style={S.actions}>{badges.filter((b) => known || b.done).map((b) => (
          <View key={b.name} style={{ flexBasis: '46%', flexGrow: 1, padding: 14, borderWidth: 3, borderStyle: b.done ? 'solid' : 'dashed', borderColor: C.nuit, backgroundColor: b.done ? C.nuit : undefined }}>
            <Text style={[T.nom, { fontSize: 18, lineHeight: 19 }, b.done && { color: C.jaune }]}>{b.name}</Text><Text style={[T.doux, b.done && { color: C.blanc }]}>{b.done ? tr`Obtenu : ${b.detail}` : b.detail}</Text>
          </View>))}</View>
      </View>
      {session.get() ? null : <Link label={tr("Ce carnet de bord est gardé sur cet appareil. Connecte-toi pour ne pas le perdre.")} onPress={() => navigate('connexion')} />}
    </Page>
  );
}
const A = StyleSheet.create({
  album: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 },
  vide: { borderWidth: 4, borderStyle: 'dashed', borderColor: C.nuit, alignItems: 'center', justifyContent: 'center', padding: 10 },
});
