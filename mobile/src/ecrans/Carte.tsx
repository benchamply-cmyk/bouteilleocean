import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type MapView from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceKm, frame } from '../../../core/geo.ts';
import type { Country } from '../../../core/passeport.ts';
import { ALL, filtering, search, type Search } from '../../../core/recherche.ts';
import type { PublicBottle } from '../../../core/types.ts';
import { knownBottles, mapDate, partialMap, refreshMap } from '../carte';
import { around, Plan } from '../plan';
import { locate, type Fix } from '../position';
import { unreachable } from '../reseau';
import { countryOf, Recherche } from '../recherche';
import { Hints } from '../indices';
import { Itineraire } from '../lieu';
import { foundIds } from '../trouvailles';
import { pointsOf } from '../../../core/trace.ts';
import { knownTrace, refreshTrace } from '../trace';
import { alertsOn } from '../taches';
import { Titre } from '../affiche';
import { away, Button, C, Link, moment, S, Status, T, useSay, useStock } from '../ui';
import { LOCALE, tr } from '../../../core/langue.ts';

export const nameOf = (b: { title: string; num: number }): string => b.title || tr`Bouteille n° ${b.num}`;
export const teaser = (b: PublicBottle): string => b.body || b.preview || (b.hints ? tr`${b.hints} indice${b.hints > 1 ? 's' : ''} à découvrir en approchant` : tr('Aucun indice'));

export function Carte() {
  const { navigate } = useNavigation(), inset = useSafeAreaInsets(), map = useRef<MapView>(null);
  const stock = useStock();
  const [fresh, setFresh] = useState(0), [loading, setLoading] = useState(false), [me, setMe] = useState<Fix | null>(null);
  const [say, setSay, run] = useSay();
  const all = useMemo(knownBottles, [fresh, stock]), found = useMemo(foundIds, [fresh, stock]);
  const trace = useMemo(knownTrace, [stock]), route = useMemo(() => (trace ? pointsOf(trace) : []), [trace]);
  const [query, setQuery] = useState<Search>(ALL), [countries, setCountries] = useState<Country[]>([]), [stack, setStack] = useState<string[] | null>(null), [shown, setShown] = useState(100);
  const bottles = useMemo(() => search(all, query, (id) => found.has(id), countryOf(countries)), [all, found, query, countries]);
  const filter = (q: Search) => {
    setQuery(q); setStack(null); setShown(100);
    if (q.country === query.country && q.kind === query.kind) return;
    const list = search(all, q, (id) => found.has(id), countryOf(countries));
    if (!filtering(q) || !list.length) return;
    const f = frame(list);
    map.current?.animateToRegion(around(f.p, Math.min(f.km, 9000)));
  };

  const refresh = useCallback(async () => {
    setLoading(true);
    await run(async () => {
      try { await refreshMap(); setFresh((n) => n + 1); }
      catch (e) {
        const at = mapDate();
        if (!at || !unreachable(e)) throw e;
        setSay({ text: tr`Pas de réseau. Voici la carte du ${moment(at)}, avec ses bouteilles et leurs aperçus.` });
      }
    });
    setLoading(false);
  }, [run, setSay]);
  useFocusEffect(useCallback(() => { void refresh(); void refreshTrace().catch(() => {}); }, [refresh]));

  const near = useMemo(() => {
    const list = stack ? all.filter((b) => stack.includes(b.id)) : bottles;
    return (me ? [...list].sort((a, b) => distanceKm(me, a) - distanceKm(me, b)) : list).slice(0, shown);
  }, [all, bottles, stack, shown, me]);
  const pins = useMemo(() => bottles.map((b) => ({ id: b.id, lat: b.lat, lon: b.lon, label: nameOf(b), place: b.place, done: found.has(b.id) })), [bottles, found]);
  const find = () => run(async () => {
    const p = await locate();
    setMe(p); setSay(null);
    // Assez large pour montrer la bouteille la plus proche.
    const next = Math.min(...bottles.map((b) => distanceKm(p, b)), 2000);
    map.current?.animateToRegion(around(p, Math.min(Math.max(2, next * 2.5), 5000)));
  });

  return (
    <View style={{ flex: 1, backgroundColor: C.jaune }}>
      <Plan ref={map} pins={pins} trace={trace?.lines} onPin={(id) => navigate('bouteille', { id })} onStack={setStack} showsUserLocation={me !== null}
        mapPadding={{ top: inset.top, left: 0, right: 0, bottom: 0 }} initialRegion={{ latitude: 30, longitude: -10, latitudeDelta: 110, longitudeDelta: 110 }} />
      <FlatList style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 30 }} data={near} keyExtractor={(b) => b.id} refreshing={loading} onRefresh={refresh} onEndReached={() => setShown((n) => (n < (stack ?? bottles).length ? n + 100 : n))} keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={S.bloc}>
            {me ? <Text accessibilityRole="header" style={T.h2}>{tr('Les plus proches de toi')}</Text> : <Titre text={tr("Va les chercher")} />}
            {me ? null : <Text style={T.doux}>{tr('Des messages sont cachés dans le monde. Leur aperçu se lit ici, le reste seulement sur place.')}</Text>}
            <View style={S.actions}><Button kind="contour" label={me ? tr('Actualiser ma position') : tr('Voir les plus proches de moi')} onPress={find} /></View>
            {route.length ? <Link label={tr('Voir la trace de mon bateau')} onPress={() => { const f = frame(route); map.current?.animateToRegion(around(f.p, Math.min(f.km, 9000))); }} /> : null}
            {alertsOn() ? null : <Link label={tr("Me prévenir quand je passe près d'une bouteille")} onPress={() => navigate('reglages')} />}
            {all.length > 1 ? <Recherche all={all} value={query} onChange={filter} countries={countries} setCountries={setCountries} /> : null}
            {stack ? <><Text style={T.p}>{near.length}{tr(' bouteilles au même endroit.')}</Text><Link label={tr("Voir toutes les bouteilles")} onPress={() => setStack(null)} /></>
              : filtering(query) ? <Text accessibilityLiveRegion="polite" style={T.p}>{bottles.length > 1 ? tr`${bottles.length} bouteilles trouvées.` : bottles.length ? tr('1 bouteille trouvée.') : tr('Aucune bouteille ne correspond.')}</Text>
              : partialMap() ? <Text style={T.doux}>{tr`La carte montre les ${all.length.toLocaleString(LOCALE)} bouteilles les plus récentes.`}</Text> : null}
            <Status say={say} />
          </View>}
        ListEmptyComponent={loading || all.length ? undefined : <View style={[S.bloc, { alignItems: 'center', paddingVertical: 24 }]}><Text style={T.p}>{tr('Aucune bouteille sur la carte pour l\'instant.')}</Text><Button label={tr("Jeter la première")} onPress={() => navigate('onglets', { screen: 'ecrire' })} /></View>}
        renderItem={({ item: b }) => (
          <View style={[S.rangee, { gap: 12 }]}><Pressable accessibilityRole="button" onPress={() => navigate('bouteille', { id: b.id })} style={({ pressed }) => [S.ligne, pressed && { opacity: 0.6 }]}>
            <View style={{ flex: 1, gap: 3 }}>
              <View style={[S.ligne, { justifyContent: 'space-between' }]}>
                <Text style={[T.nom, { flex: 1 }]}>{nameOf(b)}</Text>
                {me ? <Text style={T.nom}>{away(distanceKm(me, b))}</Text> : null}
              </View>
              <Text numberOfLines={2} style={T.doux}>{teaser(b)}</Text>
              {found.has(b.id) || b.parcours ? <Text style={[T.label, { alignSelf: 'flex-start', paddingHorizontal: 8, backgroundColor: C.nuit, color: C.blanc, fontSize: 14 }]}>{found.has(b.id) ? tr('Trouvée') : tr('Parcours')}</Text> : null}
            </View>
          </Pressable>
          {b.hints && !found.has(b.id) && !(b.once && b.found) ? <Hints b={b} name={nameOf(b)} /> : null}
          <View style={S.actions}><Itineraire b={b} name={nameOf(b)} /></View></View>
        )} />
    </View>
  );
}
