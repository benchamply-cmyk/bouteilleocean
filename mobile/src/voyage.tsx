// Les deux animations de l'écriture : la feuille qui se roule dans la bouteille, puis la bouteille lancée à l'eau.
// Tout passe par des transformations, jouées par le système sans attendre le code de l'app.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { BOTTLE, bottleSvg, corkSvg, DROPS, dropAt, foamSvg, openSeaSvg, SCROLL, SCROLL_AT, scrollSvg, skySvg, swellSvg, THROW, THROW_MS, throwAt, WAVE_SLIDE } from '../../core/bouteille.ts';
import { C, Paper, T } from './ui';

export type Box = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };
export const SMALL_BOTTLE = { width: 48, height: (48 * BOTTLE.height) / BOTTLE.width };

/** Vrai si la personne a demandé moins de mouvement : les animations sont alors sautées. */
export function useCalm() {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setCalm);
    const s = AccessibilityInfo.addEventListener('reduceMotionChanged', setCalm);
    return () => s.remove();
  }, []);
  return calm;
}

/** Mer immobile derrière la feuille. */
export function OpenSea() {
  const [size, setSize] = useState<Size | null>(null);
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>{size ? <Sea {...size} /> : null}</View>;
}
function Sea({ width, height }: Size) { const xml = useMemo(() => openSeaSvg(width, height), [width, height]); return <SvgXml xml={xml} width={width} height={height} />; }

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const smooth = (p: number) => p * p * (3 - 2 * p);
/** Courbe quelconque, relevée en `n` points pour le système. */
const curve = (v: Animated.Value, f: (p: number) => number, n = 24) => { const at = Array.from({ length: n + 1 }, (_, i) => i / n); return v.interpolate({ inputRange: at, outputRange: at.map(f) }); };
const degrees = (v: Animated.Value, f: (p: number) => number, n = 24) => { const at = Array.from({ length: n + 1 }, (_, i) => i / n); return v.interpolate({ inputRange: at, outputRange: at.map((p) => `${f(p)}deg`) }); };

/** Dessin placé par son centre, en haut à gauche de la scène. */
function Piece({ xml, width, height, style }: Size & { xml: string; style: object }) {
  return <Animated.View style={[{ position: 'absolute', left: -width / 2, top: -height / 2, width, height }, style]}><SvgXml xml={xml} width={width} height={height} /></Animated.View>;
}

/** Scène plein écran, à la taille relevée. Un appui passe la suite. */
function Stage({ skip, children }: { skip: () => void; children: (s: Size) => ReactNode }) {
  const [size, setSize] = useState<Size | null>(null);
  const measured = (e: LayoutChangeEvent) => { const { width, height } = e.nativeEvent.layout; setSize((old) => old ?? { width, height }); };
  return <Pressable accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden onPress={skip} onLayout={measured} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>{size ? children(size) : null}</Pressable>;
}
/** Fin annoncée une seule fois, que l'animation aille au bout ou soit passée. */
function useOnce(f: () => void) { const last = useRef(f), told = useRef(false); last.current = f; return useRef(() => { if (!told.current) { told.current = true; last.current(); } }).current; }

type RollProps = { sheet: Box; title: string; body: string; name: string; /** Centre de la petite bouteille de l'étape suivante. */ to: { x: number; y: number }; onRolled: () => void; onDone: () => void };
/** Roule la feuille, la glisse dans la bouteille, la bouche, puis la pose en tête de l'étape suivante. */
export function RollUp(p: RollProps) {
  const rolled = useOnce(p.onRolled), done = useOnce(p.onDone);
  return <Stage skip={() => { rolled(); done(); }}>{(s) => <Rolling {...p} {...s} onRolled={rolled} onDone={done} />}</Stage>;
}
function Rolling({ sheet, title, body, name, to, onRolled, onDone, width: w, height: h }: RollProps & Size) {
  const [paper, tube, drop, cork, away] = useRef(Array.from({ length: 5 }, () => new Animated.Value(0))).current;
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    const go = (v: Animated.Value, duration: number, easing = Easing.linear) => Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: true });
    const first = Animated.sequence([go(paper, 1250), go(tube, 600), go(drop, 520, Easing.quad), go(cork, 540)]), last = go(away, 620);
    first.start(({ finished }) => { if (!finished) return; setStopped(true); onRolled(); last.start((e) => { if (e.finished) onDone(); }); });
    return () => { first.stop(); last.stop(); };
  }, [paper, tube, drop, cork, away, onRolled, onDone]);

  const from = Math.min(sheet.y + sheet.height, h), head = Math.max(sheet.y, 0), end = head + (from - head) * 0.25, long = from - sheet.y;
  const up = curve(paper, (q) => mix(from, end, smooth(q)) - from), back = curve(paper, (q) => from - mix(from, end, smooth(q)));
  const k = Math.min(1.25, (h * 0.62) / BOTTLE.height), bw = BOTTLE.width * k, bh = BOTTLE.height * k, cx = w / 2, cy = h - bh / 2 - h * 0.05;
  const above = cy - bh / 2 - SCROLL.height * k * 0.35, inside = cy - bh / 2 + SCROLL_AT * k;
  // La feuille roulée est dessinée deux fois plus grande, pour rester nette quand elle est encore large.
  const rw = SCROLL.width * k * 2, rh = SCROLL.height * k * 2, wide = sheet.width / rh, fat = 44 / rw;
  const visible = (v: Animated.Value) => v.interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, 1, 1] }), hidden = (v: Animated.Value) => v.interpolate({ inputRange: [0, 0.001, 1], outputRange: [1, 0, 0] });
  const push = (q: number) => (q < 0.52 ? 0 : 7 * Math.sin((Math.PI * (q - 0.52)) / 0.48));
  const gone = { x: curve(away, (q) => mix(cx, to.x, smooth(q))), y: curve(away, (q) => mix(cy, to.y, smooth(q)) - 40 * Math.sin(Math.PI * smooth(q))), s: curve(away, (q) => mix(1, SMALL_BOTTLE.height / bh, smooth(q))) };
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.bleu, opacity: curve(away, (q) => 1 - smooth(q)) }]}><Sea width={w} height={h} /></Animated.View>
      {stopped ? null : <>
        <Animated.View style={{ position: 'absolute', left: sheet.x, top: sheet.y, width: sheet.width, height: long, overflow: 'hidden', opacity: hidden(tube), transform: [{ translateY: up }] }}>
          <Animated.View style={{ height: sheet.height, transform: [{ translateY: back }] }}>
            <Paper style={{ flex: 1, shadowOpacity: 0, elevation: 0 }}>
              {title ? <Text style={SHEET.titre}>{title}</Text> : null}
              <Text style={[SHEET.corps, { flexGrow: 1 }]}>{body}</Text>
              {name ? <Text style={[T.signature, { color: C.nuit }]}>{name}</Text> : null}
            </Paper>
          </Animated.View>
        </Animated.View>
        <Animated.View style={{ position: 'absolute', left: sheet.x, top: from - 22, opacity: hidden(tube), transform: [{ translateY: up }, { scaleY: curve(paper, (q) => mix(15, 44, Math.sqrt(smooth(q))) / 44) }] }}><Curl width={sheet.width} height={44} /></Animated.View>
        <Piece xml={EMPTY} width={bw} height={bh} style={{ transform: [{ translateX: cx }, { translateY: curve(tube, (q) => mix(h + bh, cy, smooth(q))) }] }} />
        <Piece xml={ROLL} width={rw} height={rh} style={{ opacity: visible(tube), transform: [{ translateX: curve(tube, (q) => mix(sheet.x + sheet.width / 2, cx, smooth(q))) },
          { translateY: Animated.add(curve(tube, (q) => mix(end, above, smooth(q))), drop.interpolate({ inputRange: [0, 1], outputRange: [0, inside - above] })) },
          { rotate: degrees(tube, (q) => mix(90, 0, smooth(q))) }, { scaleX: curve(tube, (q) => mix(fat, 0.5, smooth(q))) }, { scaleY: curve(tube, (q) => mix(wide, 0.5, smooth(q))) }] }} />
      </>}
      <Piece xml={OPEN} width={bw} height={bh} style={{ opacity: visible(cork), transform: [{ translateX: gone.x }, { translateY: Animated.add(gone.y, curve(cork, push)) }, { scale: gone.s }] }} />
      <Piece xml={CORK} width={bw} height={bh} style={{ opacity: visible(cork), transform: [{ translateX: gone.x }, { translateY: Animated.add(gone.y, curve(cork, (q) => (q < 0.52 ? mix(-90 * k, 0, (q / 0.52) ** 2) : push(q)))) }, { scale: gone.s }] }} />
    </>
  );
}
const EMPTY = bottleSvg({ cork: false, full: false }), OPEN = bottleSvg({ cork: false }), CLOSED = bottleSvg(), CORK = corkSvg(), ROLL = scrollSvg(), FOAM = foamSvg();
/** La bouteille prête, sa feuille dedans. */
export const SmallBottle = ({ hidden }: { hidden: boolean }) => <View accessible={false} style={[SMALL_BOTTLE, { opacity: hidden ? 0 : 1 }]}><SvgXml xml={CLOSED} width="100%" height="100%" /></View>;

/** Bord de la feuille qui commence à se rouler. */
export function Curl({ width, height }: { width: number | `${number}%`; height: number }) {
  return <Svg width={width} height={height}><Defs><LinearGradient id="pli" x1="0" y1="0" x2="0" y2="1"><Stop offset="0.42" stopColor="#fff" /><Stop offset="0.62" stopColor="#E3F1F4" /><Stop offset="0.92" stopColor="#A9CDD8" /><Stop offset="1" stopColor="#7FAFBD" /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#pli)" /></Svg>;
}

/** Lance la bouteille à l'eau, jusqu'à l'horizon. */
export function ThrowAway({ onDone }: { onDone: () => void }) {
  const done = useOnce(onDone);
  return <Stage skip={done}>{(s) => <Throwing {...s} onDone={done} />}</Stage>;
}
const POINTS = 150;
function Throwing({ width: w, height: h, onDone }: Size & { onDone: () => void }) {
  const time = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(time, { toValue: 1, duration: THROW_MS, easing: Easing.linear, useNativeDriver: true });
    run.start(({ finished }) => { if (finished) onDone(); });
    return () => run.stop();
  }, [time, onDone]);
  const sky = useMemo(() => skySvg(w, h), [w, h]), swell = useMemo(() => swellSvg(w, h), [w, h]);
  const parts = useMemo(() => {
    const at = (p: number) => throwAt(p * THROW_MS, w, h), water = (p: number) => at(p).water ?? h + 200;
    const wet = (p: number) => { const s = at(p); return p * THROW_MS >= THROW.fly && s.splash < 1; };
    return {
      x: curve(time, (p) => at(p).x, POINTS), y: curve(time, (p) => at(p).y, POINTS), turn: degrees(time, (p) => at(p).turn, POINTS), scale: curve(time, (p) => at(p).scale, POINTS),
      cut: curve(time, (p) => water(p) - h - 200, POINTS), uncut: curve(time, (p) => h + 200 - water(p), POINTS), water: curve(time, water, POINTS), foam: curve(time, (p) => (at(p).water === null ? 0 : 1), POINTS),
      drops: DROPS.map(({ dx, r }) => { const d = (p: number) => dropAt(dx, wet(p) ? at(p).splash : 0, w, h); return { r, x: curve(time, (p) => d(p).x, POINTS), y: curve(time, (p) => d(p).y, POINTS), k: curve(time, (p) => d(p).k, POINTS), on: curve(time, (p) => (wet(p) ? 1 : 0), POINTS) }; }),
    };
  }, [time, w, h]);
  return (
    <>
      <SvgXml xml={sky} width={w} height={h} />
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: w, height: h + 200, overflow: 'hidden', transform: [{ translateY: parts.cut }] }}>
        <Animated.View style={{ transform: [{ translateY: parts.uncut }] }}>
          <Piece xml={CLOSED} {...BOTTLE} style={{ transform: [{ translateX: parts.x }, { translateY: parts.y }, { rotate: parts.turn }, { scale: parts.scale }] }} />
        </Animated.View>
      </Animated.View>
      <Piece xml={FOAM} width={170} height={30} style={{ opacity: parts.foam, transform: [{ translateX: parts.x }, { translateY: parts.water }, { scale: parts.scale }] }} />
      {parts.drops.map((d, i) => <Animated.View key={i} style={{ position: 'absolute', left: -d.r, top: -d.r, width: 2 * d.r, height: 2 * d.r, borderRadius: d.r, backgroundColor: C.blanc, opacity: d.on, transform: [{ translateX: d.x }, { translateY: d.y }, { scale: d.k }] }} />)}
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, transform: [{ translateX: time.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5 * WAVE_SLIDE] }) }] }}><SvgXml xml={swell} width={w + 2 * WAVE_SLIDE} height={h} /></Animated.View>
    </>
  );
}

/** Écriture sur la feuille, la même dans les champs et dans l'animation. */
export const SHEET = StyleSheet.create({
  titre: { fontFamily: T.h1.fontFamily, fontSize: 28, lineHeight: 30, color: C.nuit, padding: 0 },
  corps: { ...T.lettre, color: C.nuit, minHeight: 300, padding: 0, textAlignVertical: 'top' },
});
