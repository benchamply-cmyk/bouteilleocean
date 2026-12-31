import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { frame } from '../../../core/geo.ts';
import { reached, trails } from '../../../core/parcours.ts';
import type { MyBottle } from '../../../core/types.ts';
import { Titre } from '../affiche';
import { myKnown, refreshMine } from '../carte';
import type { Props } from '../nav';
import { around, Plan } from '../plan';
import { Button, F, Link, Page, S, Status, useSay, useLook, Nom } from '../ui';
import { continueAfter } from './Ecrire';
import { tr } from '../../../core/langue.ts';

export const titleOf = (b: MyBottle): string => b.title || (b.num ? tr`Bouteille n° ${b.num}` : tr('Sans titre'));

/** Un parcours vu par son auteur : ses étapes sur la carte et dans l'ordre. */
export function Parcours({ route, navigation }: Props<'parcours'>) {
  const { P, T, L } = useLook();
  const { id } = route.params, [all, setAll] = useState(myKnown), [say, , run] = useSay();
  useEffect(() => { void run(async () => setAll(await refreshMine())); }, [id, run]);
  const steps = trails(all).find((t) => t.some((s) => s.b.id === id));
  if (!steps) return <Page><Status say={say ?? { text: tr('Parcours introuvable.') }} /></Page>;
  const add = (after: string) => { continueAfter(after); navigation.navigate('onglets', { screen: 'ecrire' }); };
  const open = (b: MyBottle) => navigation.navigate(b.status === 'brouillon' ? 'brouillon' : 'mienne', { id: b.id });
  const placed = steps.filter(({ b }) => b.lat !== null), live = (b: MyBottle) => !!b.thrown_at && b.status !== 'finie', last = [...steps].reverse().find(({ b }) => live(b));
  const view = placed.length ? frame(placed.map(({ b }) => ({ lat: b.lat!, lon: b.lon! }))) : null;
  return (
    <Page>
      <Titre text={titleOf(steps[0].b)} />
      <Text style={T.doux}>{tr('Chaque étape se dévoile à qui a ouvert la précédente. Toi seul vois cette page.')}</Text>
      <Status say={say} />
      {view ? <View style={{ height: 280, borderRadius: 14, overflow: 'hidden' }}><Plan pins={placed.map(({ b, rank }) => ({ id: b.id, lat: b.lat!, lon: b.lon!, label: tr`Étape ${rank} : ${titleOf(b)}`, place: b.place }))} initialRegion={around(view.p, view.km)}
        onPin={(p) => { const s = placed.find(({ b }) => b.id === p); if (s) open(s.b); }} /></View> : null}
      <View>{steps.map((s) => (
        <View key={s.b.id} style={L.rangee}>
          <Pressable accessibilityRole="button" onPress={() => open(s.b)} style={S.ligne}>
            <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: P.plein }}><Text style={{ fontFamily: F.titre, fontSize: 17, color: P.surPlein }}>{s.rank}</Text></View>
            <View style={{ flex: 1 }}><Nom said={s.b.title} or={titleOf(s.b)} /><Text style={T.doux}>{reached(s)}</Text></View>
          </Pressable>
          {live(s.b) ? <Link label={tr("Ajouter une étape après")} onPress={() => add(s.b.id)} /> : null}
        </View>))}</View>
      {last ? <Button big label={tr("Ajouter une étape à la fin")} onPress={() => add(last.b.id)} /> : null}
    </Page>
  );
}
