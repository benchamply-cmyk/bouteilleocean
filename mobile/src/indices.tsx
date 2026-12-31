import { Text, View } from 'react-native';
import { distanceKm } from '../../core/geo.ts';
import { ZONE_M } from '../../core/recap.ts';
import type { PublicBottle } from '../../core/types.ts';
import type { Marche } from './marche';
import { away, metres, useLook } from './ui';
import { tr } from '../../core/langue.ts';

const Ligne = ({ m, text, strong = false }: { m: number; text: string; strong?: boolean }) => {
  const { P, T } = useLook();
  return (
  <View style={{ flexDirection: 'row', gap: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: P.trait }}>
    <Text style={[T.label, { width: 68 }]}>{metres(m)}</Text><Text style={[strong ? T.signature : T.doux, { flex: 1 }]}>{text}</Text>
  </View>
  );
};

/** Indices d'une bouteille : ceux déjà dévoilés, puis ce qui reste à parcourir avant le prochain. Ils suivent la marche, sans autre bouton. */
export function Indices({ b, marche: { hints, next, me } }: { b: PublicBottle; marche: Marche }) {
  const { T } = useLook();
  // Les distances des indices se comptent depuis le bord de la zone, quand la carte n'en montre qu'une.
  const from = me ? Math.max(0, distanceKm(me, b) * 1000 - ZONE_M[b.place]) : null, left = b.hints - hints.length - (next ? 1 : 0);
  return (
    <View accessibilityLiveRegion="polite">
      <Text accessibilityRole="header" style={[T.h2, { paddingBottom: 8 }]}>{tr('Indices')}</Text>
      {hints.map((x) => <Ligne key={x.m} m={x.m} text={x.text} strong />)}
      {next ? <Ligne m={next} text={from !== null && from > next ? tr`Encore ${away((from - next) / 1000)} avant cet indice.` : tr('Tu y es presque.')} /> : null}
      {left > 0 ? <Text style={T.doux}>{hints.length || next ? (left > 1 ? tr`${left} autres se dévoilent plus près.` : tr('Un autre se dévoile plus près.')) : left > 1 ? tr`${left} indices se dévoilent quand tu approches.` : tr('Un indice se dévoile quand tu approches.')}</Text> : null}
    </View>
  );
}
