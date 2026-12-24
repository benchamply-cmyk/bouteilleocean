import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { bearing, distanceKm, windOf } from '../../core/geo.ts';
import type { PublicBottle } from '../../core/types.ts';
import { locate, toFix, type Fix } from './position';
import { away, Button, C, S, Status, T, useSay } from './ui';
import { tr } from '../../core/langue.ts';

/** Flèche et distance jusqu'à la bouteille. Le GPS et la boussole du téléphone suffisent : aucun réseau. S'arrête quand on quitte la page. */
export function Guide({ b, me, moved }: { b: PublicBottle; me: Fix | null; moved: (p: Fix) => void }) {
  const [on, setOn] = useState(false), [north, setNorth] = useState<number | null>(null), [say, , run] = useSay();
  const subs = useRef<Location.LocationSubscription[]>([]), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; subs.current.forEach((s) => s.remove()); subs.current = []; }; }, []);
  const keep = (s: Location.LocationSubscription) => { if (alive.current) subs.current.push(s); else s.remove(); };
  const start = () => run(async () => {
    moved(await locate());
    if (!alive.current) return;
    setOn(true);
    keep(await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 5 }, (p) => moved(toFix(p))));
    // Le nord géographique manque parfois : le nord magnétique suffit à marcher dans la bonne direction.
    keep(await Location.watchHeadingAsync((h) => setNorth(Math.round((h.trueHeading >= 0 ? h.trueHeading : h.magHeading) / 3) * 3)));
  });
  if (!on || !me) return <View style={S.bloc}><Status say={say} /><Button kind="contour" label={tr("Me guider jusqu'à elle")} onPress={start} /></View>;
  const to = bearing(me, b);
  return (
    <View style={S.bloc}>
      <View style={[S.ligne, { gap: 18 }]}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.nuit, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${to - (north ?? 0)}deg` }] }}>
          <Svg width={48} height={48} viewBox="0 0 24 24"><Path d="M12 2l7 19-7-4.5L5 21z" fill={C.jaune} /></Svg>
        </View>
        <View style={{ flex: 1 }}><Text style={T.chiffre}>{away(distanceKm(me, b))}</Text><Text style={T.p}>{tr`Vers ${windOf(to)}`}</Text></View>
      </View>
      <Text style={T.doux}>{north === null ? tr('La flèche est donnée par rapport au nord, en haut de l\'écran.') : tr('Tiens le téléphone à plat. La flèche marche sans réseau.')}{b.place === 'exacte' ? '' : tr(' Elle mène au centre de la zone, pas au point exact.')}</Text>
      <Status say={say} />
    </View>
  );
}
