/** Bulles de guidage de l'app : jaune vif, une seule à la fois. L'écran derrière est flou, sauf la section expliquée. Mêmes textes que sur le site. */
import { useIsFocused } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ALL_TIPS, ENCRE, tipRank, TIPS, VIF, type Tip } from '../../core/bulles.ts';
import { tr } from '../../core/langue.ts';
import { load, save } from './stock';
import { F } from './ui';

const KEY = 'bulles';
const seen = (): string[] => load<string[]>(KEY, []);
const told = new Set<() => void>();
const keep = (list: string[]): void => { save(KEY, [...new Set(list)]); told.forEach((f) => f()); };
/** « Comment ça marche » les remontre toutes. */
export const resetTips = (): void => keep([]);
/** Vrai tant que cette bulle n'a pas été vue : l'océan se fait plus haut, pour qu'elle tienne au-dessus de la feuille. */
export function usePending(name: Tip): boolean {
  const [, again] = useState(0);
  useEffect(() => { const f = () => again((n) => n + 1); told.add(f); return () => { told.delete(f); }; }, []);
  return !seen().includes(name);
}
/** Océan ajouté pendant une bulle. */
export const PLUS = 72;

type Zone = ComponentRef<typeof View>;
type Box = { x: number; y: number; w: number; h: number };
const measure = (v: Zone): Promise<Box> => new Promise((ok) => v.measureInWindow((x, y, w, h) => ok({ x, y, w, h })));
const SIDE = 300, GAP = 22, EDGE = 12;

/**
 * Montre la bulle `name` la première fois que sa section est à l'écran. `targets` : la section, en un ou plusieurs morceaux qui se suivent de haut en bas.
 * `within` : ce que la section ne dépasse pas, comme la barre d'onglets. `pad` : place laissée autour d'une section sans marge.
 * `on` : faux tant que la section n'est pas prête. `inside` : la bulle se pose dans le premier morceau, la section étant trop grande pour lui laisser de la place autour.
 */
export function Bulle({ name, targets, on = true, inside = false, within, pad = 0 }: { within?: RefObject<Zone | null>; pad?: number; name: Tip; targets: RefObject<Zone | null>[]; on?: boolean; inside?: boolean }) {
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), focused = useIsFocused();
  const [box, setBox] = useState<Box & { first: Box } | null>(null), [tall, setTall] = useState(170), latest = useRef(targets);
  latest.current = targets;
  useEffect(() => {
    setBox(null);
    if (!on || !focused || seen().includes(name)) return;
    // Les sections finissent d'abord de glisser.
    const t = setTimeout(async () => {
      const all = (await Promise.all(latest.current.flatMap((r) => (r.current ? [measure(r.current)] : [])))).filter((b) => b.h > 0);
      if (!all.length) return;
      const room = within?.current ? await measure(within.current) : { y: 0, h: height };
      const top = Math.max(0, Math.min(...all.map((b) => b.y)) - pad), bottom = Math.min(room.y + room.h, Math.max(...all.map((b) => b.y + b.h)) + pad), x = Math.max(0, all[0].x - pad);
      if (bottom - top > 40) setBox({ x, y: top, w: Math.min(width - x, all[0].w + 2 * pad), h: bottom - top, first: all[0] });
    }, 750);
    return () => clearTimeout(t);
  }, [name, on, focused, width, height]);
  if (!box) return null;
  const [title, text] = TIPS[name], w = Math.min(SIDE, width - 2 * EDGE), low = height - inset.bottom - EDGE, high = inset.top + 4;
  const done = () => { keep([...seen(), name]); setBox(null); }, skip = () => { keep(ALL_TIPS); setBox(null); };
  // Au-dessus de la section si elle tient, sinon dessous, sinon dedans.
  const over = !inside && box.y - tall - GAP >= high, under = !inside && !over && box.y + box.h + GAP + tall <= low;
  const y = over ? box.y - tall - GAP : under ? box.y + box.h + GAP : inside ? box.first.y + Math.max(inset.top, (box.first.h - tall) / 2) : low - tall, x = Math.max(EDGE, Math.min(width - w - EDGE, box.x + box.w / 2 - w / 2));
  const veil = (key: string, style: object) => <View key={key} style={[{ position: 'absolute', overflow: 'hidden' }, style]}><BlurView intensity={28} tint="dark" style={{ flex: 1, backgroundColor: 'rgba(8,40,58,0.35)' }} /></View>;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={done}>
      {/* Toucher la section ou le flou ferme la bulle : elle a fait son travail. */}
      <Pressable accessible={false} onPress={done} style={{ flex: 1 }}>
        {veil('haut', { left: 0, right: 0, top: 0, height: box.y })}{veil('bas', { left: 0, right: 0, top: box.y + box.h, bottom: 0 })}
        {veil('gauche', { left: 0, width: box.x, top: box.y, height: box.h })}{veil('droite', { left: box.x + box.w, right: 0, top: box.y, height: box.h })}
        <View pointerEvents="none" style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, borderWidth: 4, borderColor: VIF, borderRadius: 24 }} />
        <View accessibilityViewIsModal onLayout={(e) => setTall(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: x, top: y, width: w, padding: 16, gap: 4, borderRadius: 18, backgroundColor: VIF, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
          <Pressable accessible={false} style={{ gap: 4 }}>
            <Text accessibilityRole="header" style={{ fontFamily: F.gras, fontSize: 22, lineHeight: 27, color: ENCRE }}>{title}</Text>
            <Text style={{ fontFamily: F.texte, fontSize: 18, lineHeight: 24, color: ENCRE }}>{text}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
              <Pressable accessibilityRole="button" onPress={skip} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontFamily: F.texte, fontSize: 17, color: ENCRE, textDecorationLine: 'underline' }}>{tr('Passer')}</Text></Pressable>
              <Text style={{ fontFamily: F.texte, fontSize: 16, color: ENCRE }}>{tr`${tipRank(name, seen())} sur ${ALL_TIPS.length}`}</Text>
              <Pressable accessibilityRole="button" onPress={done} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 22, backgroundColor: ENCRE }}><Text style={{ fontFamily: F.gras, fontSize: 18, color: VIF }}>{tr('Compris')}</Text></Pressable>
            </View>
          </Pressable>
          {over || under ? <View pointerEvents="none" style={{ position: 'absolute', left: w / 2 - 14, [over ? 'bottom' : 'top']: -14, borderLeftWidth: 14, borderRightWidth: 14, borderLeftColor: 'transparent', borderRightColor: 'transparent', ...(over ? { borderTopWidth: 15, borderTopColor: VIF } : { borderBottomWidth: 15, borderBottomColor: VIF }) }} /> : null}
        </View>
      </Pressable>
    </Modal>
  );
}
