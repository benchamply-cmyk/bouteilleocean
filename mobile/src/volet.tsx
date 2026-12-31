// Volet posé sur la carte : il se tire du doigt et s'arrête à trois hauteurs. Fait avec ce que React Native contient, sans module natif de plus.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { COINS, useLook } from './ui';
import { useCalm } from './voyage';
import { tr } from '../../core/langue.ts';

/** Hauteurs du volet : une poignée et le titre, les premières bouteilles, ou presque tout l'écran. */
export type Cran = 'bas' | 'milieu' | 'haut';
export const heights = (room: number, top: number): Record<Cran, number> => ({ bas: 96, milieu: Math.round(room * 0.46), haut: Math.max(200, room - top) });

/** `head` : partie qui se tire, et qui reste visible au plus bas. */
export function Volet({ size, at, onAt, head, children }: { size: Record<Cran, number>; at: Cran; onAt: (c: Cran) => void; head: ReactNode; children: ReactNode }) {
  const { P } = useLook();
  const calm = useCalm(), down = useRef(new Animated.Value(size.haut - size[at])).current, now = useRef({ size, at, onAt, calm });
  now.current = { size, at, onAt, calm };
  const [held, setHeld] = useState(false);
  const rest = (c: Cran) => {
    const to = now.current.size.haut - now.current.size[c];
    if (now.current.calm) down.setValue(to); else Animated.spring(down, { toValue: to, useNativeDriver: true, bounciness: 2, speed: 16 }).start();
  };
  useEffect(() => { rest(at); }, [at, size.haut, size.milieu]);
  const pan = useMemo(() => {
    const stop = (dy: number, vy: number) => {
      const { size: s, at: from, onAt: tell } = now.current, seen = s[from] - dy - vy * 160;
      const next = (['bas', 'milieu', 'haut'] as const).reduce((a, b) => (Math.abs(s[b] - seen) < Math.abs(s[a] - seen) ? b : a));
      setHeld(false); rest(next);
      if (next !== from) tell(next);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => setHeld(true),
      onPanResponderMove: (_, g) => { const { size: s, at: from } = now.current; down.setValue(Math.max(0, Math.min(s.haut - s.bas, s.haut - s[from] + g.dy))); },
      onPanResponderRelease: (_, g) => stop(g.dy, g.vy),
      onPanResponderTerminate: (_, g) => stop(g.dy, 0),
    });
  }, []);
  return (
    <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: size.haut, ...COINS, backgroundColor: P.fond, transform: [{ translateY: down }] }}>
      <View {...pan.panHandlers}>
        <Pressable accessibilityRole="button" accessibilityLabel={at === 'haut' ? tr('Réduire la liste') : tr('Agrandir la liste')} onPress={() => onAt(at === 'haut' ? 'milieu' : 'haut')} style={{ height: 26, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: P.trait }} />
        </Pressable>
        {head}
      </View>
      {/* La fin de la liste reste au-dessus du bord de l'écran, quelle que soit la hauteur du volet. */}
      <View style={{ flex: 1, marginBottom: held ? 0 : size.haut - size[at] }}>{children}</View>
    </Animated.View>
  );
}
