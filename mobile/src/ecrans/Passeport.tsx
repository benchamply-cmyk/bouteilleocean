import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { passport, type Country } from '../../../core/passeport.ts';
import { api } from '../api';
import { Recueil } from '../garder';
import { load, save, session } from '../stock';
import { claimFinds, localFinds, SEEN, type Found } from '../trouvailles';
import { Affichette, big } from '../affiche';
import { keepPrivate } from '../privees';
import { countryName, loadCountries } from '../pays';
import { Button, day, Link, Page, S, Status, useLook, themed } from '../ui';
import { LOCALE, tr } from '../../../core/langue.ts';

type Line = Omit<Found, 'receipt' | 'signed'>;

export function Passeport({ head, plus }: { head: ReactNode; /** Océan ajouté pendant la bulle de guidage. */ plus: number }) {
  const { P, T } = useLook();
  const A = useA();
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
  if (!data) return <Page top plus={plus} ocean="pacifique">{head}<Text style={T.doux}>{tr('Chargement…')}</Text></Page>;
  const finds = [...data.finds].sort((a, b) => a.found_at.localeCompare(b.found_at)), known = data.list.length > 0;
  const { km, codes, badges } = passport(finds, data.list);
  const n = (v: number, one: string, many: string) => (
    <View key={many}><Text style={[big(30), { color: P.titre }]}>{Math.round(v).toLocaleString(LOCALE)}</Text><Text style={T.doux}>{v < 2 ? one : many}</Text></View>
  );
  return (
    <Page top plus={plus} ocean="pacifique">{head}
      <Status say={data.note ? { text: data.note, bad: true } : null} />
      <View style={[S.actions, { columnGap: 32 }]}>{n(finds.length, tr('bouteille trouvée'), tr('bouteilles trouvées'))}{known ? n(codes.length, 'pays', 'pays') : null}{n(km, tr('km entre elles'), tr('km entre elles'))}</View>
      {codes.length ? <Text style={T.p}>{codes.map(countryName).join(', ')}</Text> : null}
      <View style={[S.bloc, { gap: 16 }]}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Mes trouvailles')}</Text>
        <View style={A.album}>
          {finds.reverse().map((f) => {
            const name = f.title || (f.num ? tr`Bouteille n° ${f.num}` : tr('Bouteille disparue')), found = tr`Trouvée le ${day(f.found_at)}`;
            return <Pressable key={`${f.bottle_id}${f.found_at}`} accessibilityRole="button" accessibilityLabel={`${name}, ${found}`} onPress={() => { if (f.secret) keepPrivate(f.bottle_id, f.secret); navigate('bouteille', { id: f.bottle_id }); }} style={{ width: side, gap: 5 }}>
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
          <View key={b.name} style={{ flexBasis: '46%', flexGrow: 1, padding: 14, borderWidth: 1, borderRadius: 14, borderColor: b.done ? P.plein : P.trait, backgroundColor: b.done ? P.plein : undefined }}>
            <Text style={[T.nom, { fontSize: 18, lineHeight: 22 }, b.done && { color: P.surPlein }]}>{b.name}</Text><Text style={[T.doux, b.done && { color: P.surPlein }]}>{b.done ? tr`Obtenu : ${b.detail}` : b.detail}</Text>
          </View>))}</View>
      </View>
      <Recueil />
      {session.get() ? null : <Link label={tr("Ce carnet de bord est gardé sur cet appareil. Connecte-toi pour ne pas le perdre.")} onPress={() => navigate('connexion')} />}
    </Page>
  );
}
const useA = themed((P) => StyleSheet.create({
  album: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 },
  vide: { borderWidth: 1, borderRadius: 14, borderStyle: 'dashed', borderColor: P.bord, alignItems: 'center', justifyContent: 'center', padding: 10 },
}));
