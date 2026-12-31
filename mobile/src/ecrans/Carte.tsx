import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceKm, frame } from '../../../core/geo.ts';
import { isBroken } from '../../../core/ouverture.ts';
import type { Country } from '../../../core/passeport.ts';
import { ALL, filtering, search, type Search } from '../../../core/recherche.ts';
import { teaser } from '../../../core/papier.ts';
import { knownBottles, mapDate, partialMap, refreshMap } from '../carte';
import { around, Plan, type Carte as PlanCarte, type Pin } from '../plan';
import { lastFix, locate, type Fix } from '../position';
import { unreachable, useOffline } from '../reseau';
import { countryOf, Recherche } from '../recherche';
import { foundIds } from '../trouvailles';
import { pointsOf } from '../../../core/trace.ts';
import { knownTrace, refreshTrace } from '../trace';
import { alertsOn } from '../taches';
import { session } from '../stock';
import { away, Button, C, F, Link, moment, Nom, Rond, S, Status, useSay, useStock, useLook } from '../ui';
import { Bulle } from '../bulles';
import { DepuisLeDebut } from '../depuis';
import type { Dot } from '../../../core/depuis.ts';
import { heights, Volet, type Cran } from '../volet';
import { landing } from '../../../core/vol.ts';
import { LOCALE, tr } from '../../../core/langue.ts';

const NONE: Pin[] = [];
export const nameOf = (b: { title: string; num: number }): string => b.title || tr`Bouteille n° ${b.num}`;

export function Carte() {
  const { P, T } = useLook();
  const { navigate } = useNavigation(), inset = useSafeAreaInsets(), map = useRef<PlanCarte>(null);
  const mapped = useRef<ComponentRef<typeof View>>(null), stock = useStock();
  const [fresh, setFresh] = useState(0), [loading, setLoading] = useState(false), [me, setMe] = useState<Fix | null>(lastFix);
  const [room, setRoom] = useState(0), [at, setAt] = useState<Cran>('milieu'), [looking, setLooking] = useState(false);
  const [say, setSay, run] = useSay();
  /** Carte gardée d'avant, à mettre à jour dès que possible. L'icône, elle, ne se montre que sans connexion. */
  const [stale, setStale] = useState(false), off = useOffline();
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
      try { await refreshMap(); setStale(false); setFresh((n) => n + 1); }
      catch (e) {
        if (!mapDate() || !unreachable(e)) throw e;
        setStale(true);
      }
    });
    setLoading(false);
  }, [run, setSay]);
  // Au retour du réseau, ou du serveur, la carte se met à jour seule.
  useFocusEffect(useCallback(() => {
    if (!stale) return;
    const again = () => void refreshMap().then(() => { setStale(false); setSay(null); setFresh((n) => n + 1); }).catch(() => {});
    if (!off) again();
    const timer = setInterval(again, 30_000);
    return () => clearInterval(timer);
  }, [stale, off, setSay]));
  useEffect(() => { if (!off) setSay(null); }, [off, setSay]);
  useFocusEffect(useCallback(() => { void refresh(); void refreshTrace().catch(() => {}); }, [refresh]));

  const near = useMemo(() => {
    const list = stack ? all.filter((b) => stack.includes(b.id)) : bottles;
    return (me ? [...list].sort((a, b) => distanceKm(me, a) - distanceKm(me, b)) : list).slice(0, shown);
  }, [all, bottles, stack, shown, me]);
  const pins = useMemo(() => bottles.map((b) => ({ id: b.id, lat: b.lat, lon: b.lon, label: nameOf(b), place: b.place, done: isBroken(b, found) })), [bottles, found]);
  // La carte descend du monde vers une bouteille encore à ouvrir : la plus proche si la position est déjà connue, sinon la dernière jetée.
  const [landed, setLanded] = useState(false);
  const arrive = useMemo(() => { const closed = all.filter((b) => !isBroken(b, found)); return landing(closed.length ? closed : all, me); }, [all, found, me]);
  const find = () => run(async () => {
    const p = await locate();
    setMe(p); setSay(null); setAt((c) => (c === 'bas' ? c : 'milieu'));
    // Assez large pour montrer la bouteille la plus proche.
    const next = Math.min(...bottles.map((b) => distanceKm(p, b)), 2000);
    map.current?.animateToRegion(around(p, Math.min(Math.max(2, next * 2.5), 5000)));
  });

  const [since, setSince] = useState(false), [dots, setDots] = useState<Dot[]>([]);
  const size = heights(room, inset.top + 74), signedOut = !session.get();
  return (
    <View style={{ flex: 1, backgroundColor: P.fond }} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
      <Plan ref={map} arrive={arrive} onLanded={() => setLanded(true)} pins={since ? NONE : pins} dots={since ? dots : undefined} trace={trace?.lines} me={me} onPin={(id) => navigate('bouteille', { id })} onStack={(ids) => { setStack(ids); setAt((c) => (c === 'bas' ? 'milieu' : c)); }} showsUserLocation={me !== null}
        mapPadding={{ top: inset.top + 64, left: 0, right: 0, bottom: at === 'bas' ? size.bas : size.milieu }} initialRegion={{ latitude: 30, longitude: -10, latitudeDelta: 110, longitudeDelta: 110 }}
        bar={(views) => <>
          <View style={{ position: 'absolute', top: inset.top + 10, left: 14, right: 14, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
            {views}
            {signedOut ? <Pressable accessibilityRole="button" onPress={() => { navigate('onglets', { screen: 'carnet', params: { part: 'jetees' } }); navigate('connexion'); }} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 24, backgroundColor: C.jaune, opacity: pressed ? 0.8 : 1 })}>
              <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.texte, fontSize: 17, color: C.nuit }}>{tr('Connexion')}</Text>
            </Pressable> : null}
          </View>
          {off && mapDate() ? <View style={{ position: 'absolute', left: 14, top: inset.top + 70 }}><Rond name="coupe" label={tr('Sans réseau. Appuie pour savoir de quand date la carte.')} onPress={() => { setSay(say ? null : { text: tr`Pas de réseau. Voici la carte du ${moment(mapDate()!)}, avec ses bouteilles et leurs aperçus.` }); setAt((c) => (c === 'bas' ? 'milieu' : c)); }} /></View> : null}
          <View style={{ position: 'absolute', right: 14, bottom: (at === 'bas' ? size.bas : size.milieu) + 14, gap: 8 }}><Rond name="chercher" label={tr('Chercher')} onPress={() => { setLooking(true); setAt('haut'); }} /><Rond name="viser" label={me ? tr('Actualiser ma position') : tr('Autour de moi')} onPress={find} /></View>
        </>} />
      {/* La partie de la carte que le volet laisse voir. */}
      <View ref={mapped} collapsable={false} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: size.milieu }} />
      <Bulle name="carte" targets={[mapped]} on={room > 0 && at === 'milieu' && !loading && (landed || !arrive)} inside />
      {room ? <Volet size={size} at={at} onAt={setAt} head={
        <View style={[S.ligne, { justifyContent: 'space-between', minHeight: 56, paddingHorizontal: 20, paddingBottom: 8 }]}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[T.h2, { flexShrink: 1 }]}>{since ? tr('Depuis le début') : stack ? tr`${near.length} au même endroit` : me ? tr('Près de toi') : tr('Va les chercher')}</Text>
          {since ? <Link label={tr('Celles à ouvrir')} onPress={() => setSince(false)} /> : stack ? <Link label={tr('Tout voir')} onPress={() => setStack(null)} /> : me ? null : <Button kind="contour" label={tr('Autour de moi')} onPress={find} />}
        </View>}>
        {since ? <DepuisLeDebut onDots={setDots} /> : <FlatList style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }} data={near} keyExtractor={(b) => b.id} refreshing={loading} onRefresh={refresh} onEndReached={() => setShown((n) => (n < (stack ?? bottles).length ? n + 100 : n))} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
          ListHeaderComponent={
            <View style={{ gap: 8 }}>
              <Status say={say} />
              {looking ? <Recherche all={all} value={query} onChange={filter} countries={countries} setCountries={setCountries} close={() => { setLooking(false); setAt('milieu'); }} /> : null}
              {stack ? null : filtering(query) ? <Text accessibilityLiveRegion="polite" style={T.p}>{bottles.length > 1 ? tr`${bottles.length} bouteilles trouvées.` : bottles.length ? tr('1 bouteille trouvée.') : tr('Aucune bouteille ne correspond.')}</Text>
                : partialMap() ? <Text style={T.doux}>{tr`La carte montre les ${all.length.toLocaleString(LOCALE)} bouteilles les plus récentes.`}</Text> : null}
            </View>}
          ListFooterComponent={
            <View style={{ paddingTop: 10 }}>
              {route.length ? <Link label={tr('Voir la trace de mon bateau')} onPress={() => { setAt('milieu'); const f = frame(route); map.current?.animateToRegion(around(f.p, Math.min(f.km, 9000))); }} /> : null}
              <Link label={tr('Toutes les bouteilles depuis le début')} onPress={() => { setStack(null); setSince(true); setAt('milieu'); map.current?.animateToRegion({ latitude: 25, longitude: -15, latitudeDelta: 110, longitudeDelta: 110 }); }} />
              {alertsOn() ? null : <Link label={tr("Me prévenir quand je passe près d'une bouteille")} onPress={() => navigate('reglages')} />}
            </View>}
          ListEmptyComponent={loading || all.length ? undefined : <View style={[S.bloc, { paddingVertical: 16 }]}><Text style={T.p}>{tr('Pas encore de bouteille ici.')}</Text><Button label={tr("Jeter la première")} onPress={() => navigate('onglets', { screen: 'ecrire' })} /></View>}
          renderItem={({ item: b }) => (
            <Pressable accessibilityRole="button" onPress={() => navigate('bouteille', { id: b.id })} style={({ pressed }) => [{ gap: 3, paddingVertical: 13, borderTopWidth: 1, borderTopColor: P.trait }, pressed && { opacity: 0.6 }]}>
              <View style={[S.ligne, { justifyContent: 'space-between' }]}>
                <Nom said={b.title} or={nameOf(b)} style={{ flex: 1 }} />
                {me ? <Text style={T.label}>{away(distanceKm(me, b))}</Text> : null}
              </View>
              <Text numberOfLines={2} style={teaser(b).said ? T.extrait : T.doux}>{teaser(b).text}</Text>
              {found.has(b.id) || b.parcours ? <Text style={[T.label, { alignSelf: 'flex-start', paddingHorizontal: 8, borderRadius: 11, overflow: 'hidden', backgroundColor: P.plein, color: P.surPlein, fontSize: 14 }]}>{found.has(b.id) ? tr('Trouvée') : tr('Parcours')}</Text> : null}
            </Pressable>
          )} />}
      </Volet> : null}
    </View>
  );
}
