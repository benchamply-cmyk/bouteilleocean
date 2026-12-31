import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceKm, frame, googleMapsUrl, OUT } from '../../../core/geo.ts';
import { decodeLine, duration, guidanceUrl, onFoot, type Route } from '../../../core/itineraire.ts';
import { api, getConfig } from '../api';
import { knownBottles } from '../carte';
import type { Props } from '../nav';
import { around, Plan, span, type Carte as PlanCarte } from '../plan';
import { locate, type Fix } from '../position';
import { proof } from '../trouvailles';
import { away, Button, Link, S, Status, useSay, useLook, Nom, COINS } from '../ui';
import { nameOf } from './Carte';
import { tr } from '../../../core/langue.ts';

/** Chemin jusqu'à une bouteille, tracé sur la carte de l'app. Sans itinéraire (réseau, mer, service absent), la carte montre quand même la bouteille et la personne. */
export function Itineraire({ route }: Props<'itineraire'>) {
  const { P, T } = useLook();
  const { id } = route.params, inset = useSafeAreaInsets(), map = useRef<PlanCarte>(null);
  const [b] = useState(() => knownBottles().find((q) => q.id === id)), [me, setMe] = useState<Fix | null>(null);
  const [walk, setWalk] = useState(true), [way, setWay] = useState<Route | null>(null), [say, setSay, run] = useSay();
  const last = useRef(0);
  const line = useMemo(() => (way ? decodeLine(way.line) : undefined), [way]);
  const ask = (from: Fix, foot: boolean) => run(async () => {
    const mine = ++last.current;
    setWalk(foot); setWay(null);
    if (!(await getConfig()).route) return setSay(null);
    setSay({ text: tr('Calcul de l\'itinéraire…') });
    const r = await api<Route>('POST', `/carte/${id}/route`, { lat: from.lat, lon: from.lon, walk: foot, ...proof(id) });
    if (mine !== last.current) return;
    setWay(r); setSay(null);
  });
  useEffect(() => {
    if (b) void run(async () => {
      setSay({ text: tr('Recherche de ta position…') });
      const p = await locate();
      setMe(p); setSay(null);
      await ask(p, onFoot(p, b));
    });
  }, []);
  // Le chemin entier à l'écran, ou à défaut la personne et la bouteille.
  useEffect(() => {
    if (!b || !me) return;
    const f = frame([me, b, ...(line ?? [])]);
    map.current?.animateToRegion(around(f.p, Math.min(f.km, 9000)));
  }, [me, line]);
  if (!b) return <View style={S.page}><Text style={T.p}>{tr('Cette bouteille n\'est plus sur la carte.')}</Text></View>;
  return (
    <View style={{ flex: 1, backgroundColor: P.fond }}>
      <Plan ref={map} pins={[{ id, lat: b.lat, lon: b.lon, label: nameOf(b), place: b.place }]} streets route={line} initialRegion={around(b, span(b.place))} showsUserLocation={me !== null} />
      <View style={[S.page, COINS, { marginTop: -24, backgroundColor: P.fond, gap: 12, paddingBottom: inset.bottom + 20 }]}>
        <Nom accessibilityRole="header" numberOfLines={2} said={b.title} or={nameOf(b)} />
        {way ? <Text style={T.chiffre}>{away(way.m / 1000)}, {duration(way.s)}</Text>
          : me ? <Text style={T.p}>{tr`À ${away(distanceKm(me, b))} à vol d'oiseau.`}</Text> : null}
        <Status say={say} />
        {me ? <View style={S.actions}>{([[true, tr('À pied')], [false, tr('En voiture')]] as const).map(([foot, label]) =>
          <Button key={label} small kind={foot === walk ? 'plein' : 'contour'} label={label} onPress={() => (foot === walk && way ? undefined : ask(me, foot))} />)}</View> : null}
        {way && walk ? <Text style={T.doux}>{tr('À pied, des trottoirs ou des chemins peuvent manquer. Reste prudent.')}</Text> : null}
        {b.place === 'exacte' ? null : <Text style={T.doux}>{tr('Il mène au centre de la zone, pas au point exact.')}</Text>}
        <Button kind="contour" label={`${tr('Guidage vocal dans Google Maps')} ${OUT}`} onPress={() => Linking.openURL(guidanceUrl(b, walk))} />
        <Link label={`${tr('Voir le repère dans Google Maps')} ${OUT}`} onPress={() => Linking.openURL(googleMapsUrl(b))} />
      </View>
    </View>
  );
}
