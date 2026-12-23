import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type MapView from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceKm } from '../../../core/geo.ts';
import type { PublicBottle } from '../../../core/types.ts';
import { knownBottles, mapDate, refreshMap } from '../carte';
import { around, Plan } from '../plan';
import { locate, type Fix } from '../position';
import { unreachable } from '../reseau';
import { alertsOn } from '../taches';
import { Timbre } from '../timbres';
import { away, Button, C, Link, moment, S, Status, SurBleu, T_BLEU as T, useSay, useStock } from '../ui';

export const nameOf = (b: { title: string; num: number }): string => b.title || `Bouteille n° ${b.num}`;
export const teaser = (b: PublicBottle): string => b.body || b.preview || (b.hints ? `${b.hints} indice${b.hints > 1 ? 's' : ''} à découvrir en approchant` : 'Aucun indice');

export function Carte() {
  const { navigate } = useNavigation(), inset = useSafeAreaInsets(), map = useRef<MapView>(null);
  const stock = useStock();
  const [fresh, setFresh] = useState(0), [loading, setLoading] = useState(false), [me, setMe] = useState<Fix | null>(null);
  const [say, setSay, run] = useSay();
  const bottles = useMemo(knownBottles, [fresh, stock]);

  const refresh = useCallback(async () => {
    setLoading(true);
    await run(async () => {
      try { await refreshMap(); setFresh((n) => n + 1); }
      catch (e) {
        const at = mapDate();
        if (!at || !unreachable(e)) throw e;
        setSay({ text: `Pas de réseau. Voici la carte du ${moment(at)}, avec ses bouteilles et leurs aperçus.` });
      }
    });
    setLoading(false);
  }, [run, setSay]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const near = useMemo(() => (me ? [...bottles].sort((a, b) => distanceKm(me, a) - distanceKm(me, b)) : bottles).slice(0, 100), [bottles, me]);
  const pins = useMemo(() => bottles.map((b) => ({ id: b.id, lat: b.lat, lon: b.lon, label: nameOf(b), place: b.place })), [bottles]);
  const find = () => run(async () => {
    const p = await locate();
    setMe(p); setSay(null);
    // Assez large pour montrer la bouteille la plus proche.
    const next = Math.min(...bottles.map((b) => distanceKm(p, b)), 2000);
    map.current?.animateToRegion(around(p, Math.min(Math.max(2, next * 2.5), 5000)));
  });

  return (
    <SurBleu.Provider value><View style={{ flex: 1, backgroundColor: C.bleu }}>
      <Plan ref={map} pins={pins} onPin={(id) => navigate('bouteille', { id })} showsUserLocation={me !== null}
        mapPadding={{ top: inset.top, left: 0, right: 0, bottom: 0 }} initialRegion={{ latitude: 30, longitude: -10, latitudeDelta: 110, longitudeDelta: 110 }} />
      <FlatList style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 30 }} data={near} keyExtractor={(b) => b.id} refreshing={loading} onRefresh={refresh}
        ListHeaderComponent={
          <View style={S.bloc}>
            <Text accessibilityRole="header" style={me ? T.h2 : T.h1}>{me ? 'Les plus proches de toi' : 'Des messages cachés dans le monde'}</Text>
            {me ? null : <Text style={T.doux}>Chaque timbre est une bouteille. Son aperçu se lit ici, le reste seulement sur place.</Text>}
            <View style={S.actions}><Button kind="contour" label={me ? 'Actualiser ma position' : 'Près de moi'} onPress={find} /></View>
            {alertsOn() ? null : <Link label="Me prévenir quand je passe près d'une bouteille" onPress={() => navigate('reglages')} />}
            <Status say={say} />
          </View>}
        ListEmptyComponent={loading ? undefined : <View style={[S.bloc, { alignItems: 'center', paddingVertical: 24 }]}><Text style={T.p}>Aucune bouteille sur la carte pour l'instant.</Text><Button label="Cacher la première" onPress={() => navigate('onglets', { screen: 'ecrire' })} /></View>}
        renderItem={({ item: b }) => (
          <Pressable accessibilityRole="button" onPress={() => navigate('bouteille', { id: b.id })} style={({ pressed }) => [S.rangee, S.ligne, { alignItems: 'flex-start', borderBottomColor: '#3C86A0' }, pressed && { opacity: 0.6 }]}>
            <Timbre b={b} width={56} />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={[S.ligne, { justifyContent: 'space-between' }]}>
                <Text style={[T.nom, { flex: 1 }]}>{nameOf(b)}</Text>
                {me ? <Text style={[T.nom, { color: C.jaune }]}>{away(distanceKm(me, b))}</Text> : null}
              </View>
              <Text numberOfLines={2} style={T.doux}>{teaser(b)}</Text>
            </View>
          </Pressable>
        )} />
    </View></SurBleu.Provider>
  );
}
