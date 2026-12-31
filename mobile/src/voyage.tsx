// Les deux animations de l'écriture : la feuille qui se roule dans la bouteille, puis la bouteille lancée à l'eau.
// Tout passe par des transformations, jouées par le système sans attendre le code de l'app.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, Text, View, type ImageRequireSource, type LayoutChangeEvent } from 'react-native';
import { BOTTLE, POSE_RATIO, poseHeight, SCROLL, SCROLL_AT, SCROLL_LEAN, slide, THROW_MS, throwAt } from '../../core/affiche.ts';
import { Fond, PICTURES, Titre } from './affiche';
import { C, Curl, Paper, useLook, themed } from './ui';
import type { Paper as PaperKind } from '../../core/types.ts';
import { tr } from '../../core/langue.ts';

export type Box = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };
/** Dans la ligne « Ton message », une fois la feuille roulée. */
export const SMALL_BOTTLE = { width: 18, height: (18 * BOTTLE.height) / BOTTLE.width };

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

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const smooth = (p: number) => p * p * (3 - 2 * p);
/** Courbe quelconque, relevée en `n` points pour le système. */
const curve = (v: Animated.Value, f: (p: number) => number, n = 24) => { const at = Array.from({ length: n + 1 }, (_, i) => i / n); return v.interpolate({ inputRange: at, outputRange: at.map(f) }); };
const degrees = (v: Animated.Value, f: (p: number) => number, n = 24) => { const at = Array.from({ length: n + 1 }, (_, i) => i / n); return v.interpolate({ inputRange: at, outputRange: at.map((p) => `${f(p)}deg`) }); };

/** Image placée par son centre, en haut à gauche de la scène. */
function Piece({ source, width, height, style }: Size & { source: ImageRequireSource; style: object }) {
  return <Animated.View style={[{ position: 'absolute', left: -width / 2, top: -height / 2, width, height }, style]}><Image source={source} fadeDuration={0} style={{ width, height }} /></Animated.View>;
}

/** Scène plein écran, à la taille relevée. Un appui passe la suite. */
function Stage({ skip, children }: { skip: () => void; children: (s: Size) => ReactNode }) {
  const [size, setSize] = useState<Size | null>(null);
  const measured = (e: LayoutChangeEvent) => { const { width, height } = e.nativeEvent.layout; setSize((old) => old ?? { width, height }); };
  return <Pressable accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden onPress={skip} onLayout={measured} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>{size ? children(size) : null}</Pressable>;
}
/** Fin annoncée une seule fois, que l'animation aille au bout ou soit passée. */
function useOnce(f: () => void) { const last = useRef(f), told = useRef(false); last.current = f; return useRef(() => { if (!told.current) { told.current = true; last.current(); } }).current; }

type RollProps = { sheet: Box; title: string; body: string; name: string; paper: PaperKind; /** Centre de la petite bouteille de l'étape suivante. */ to: { x: number; y: number }; onRolled: () => void; onDone: () => void };
/** Roule la feuille, la glisse dans la bouteille, la bouche, puis la pose en tête de l'étape suivante. */
export function RollUp(p: RollProps) {
  const rolled = useOnce(p.onRolled), done = useOnce(p.onDone);
  return <Stage skip={() => { rolled(); done(); }}>{(s) => <Rolling {...p} {...s} onRolled={rolled} onDone={done} />}</Stage>;
}
function Ecrit({ title, body, name }: { title: string; body: string; name: string }) {
  const { T } = useLook(), SHEET = useSheet();
  return <>{title ? <Text style={SHEET.titre}>{title}</Text> : null}<Text style={[SHEET.corps, { flexGrow: 1 }]}>{body}</Text>{name ? <Text style={T.signature}>{name}</Text> : null}</>;
}
function Rolling({ sheet, title, body, name, paper, to, onRolled, onDone, width: w, height: h }: RollProps & Size) {
  const [flat, tube, drop, cork, away] = useRef(Array.from({ length: 5 }, () => new Animated.Value(0))).current;
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    const go = (v: Animated.Value, duration: number, easing = Easing.linear) => Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: true });
    const first = Animated.sequence([go(flat, 1250), go(tube, 600), go(drop, 520), go(cork, 540)]), last = go(away, 620);
    first.start(({ finished }) => { if (!finished) return; setStopped(true); onRolled(); last.start((e) => { if (e.finished) onDone(); }); });
    return () => { first.stop(); last.stop(); };
  }, [flat, tube, drop, cork, away, onRolled, onDone]);

  const from = Math.min(sheet.y + sheet.height, h), head = Math.max(sheet.y, 0), end = head + (from - head) * 0.25, long = from - sheet.y;
  const up = curve(flat, (q) => mix(from, end, smooth(q)) - from), back = curve(flat, (q) => from - mix(from, end, smooth(q)));
  const k = Math.min(1.25, (h * 0.62) / BOTTLE.height), bw = BOTTLE.width * k, bh = BOTTLE.height * k, cx = w / 2, cy = h - bh / 2 - h * 0.05;
  const above = cy - bh / 2 - SCROLL.height * k * 0.35, inside = cy - bh / 2 + SCROLL_AT * k;
  const rw = SCROLL.width * k, rh = SCROLL.height * k, wide = sheet.width / rh, fat = 44 / rw;
  const visible = (v: Animated.Value) => v.interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, 1, 1] }), hidden = (v: Animated.Value) => v.interpolate({ inputRange: [0, 0.001, 1], outputRange: [1, 0, 0] });
  const push = (q: number) => (q < 0.52 ? 0 : 7 * Math.sin((Math.PI * (q - 0.52)) / 0.48));
  const gone = { x: curve(away, (q) => mix(cx, to.x, smooth(q))), y: curve(away, (q) => mix(cy, to.y, smooth(q)) - 40 * Math.sin(Math.PI * smooth(q))), s: curve(away, (q) => mix(1, SMALL_BOTTLE.height / bh, smooth(q))) };
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(curve(flat, (q) => Math.min(1, q * 5)), curve(away, (q) => 1 - smooth(q))) }]}><Fond photo="houle" width={w} height={h} /></Animated.View>
      {stopped ? null : <>
        <Animated.View style={{ position: 'absolute', left: sheet.x, top: sheet.y, width: sheet.width, height: long, overflow: 'hidden', opacity: hidden(tube), transform: [{ translateY: up }] }}>
          <Animated.View style={{ height: sheet.height, transform: [{ translateY: back }] }}>
            <Paper flat paper={paper} style={{ flex: 1 }}><Ecrit title={title} body={body} name={name} /></Paper>
          </Animated.View>
        </Animated.View>
        <Animated.View style={{ position: 'absolute', left: sheet.x, top: from - 22, opacity: hidden(tube), transform: [{ translateY: up }, { scaleY: curve(flat, (q) => mix(15, 44, Math.sqrt(smooth(q))) / 44) }] }}><Curl back width={sheet.width} height={44} /></Animated.View>
        <Piece source={PICTURES.rouleau} width={rw} height={rh} style={{ opacity: visible(tube), transform: [{ translateX: Animated.add(curve(tube, (q) => mix(sheet.x + sheet.width / 2, cx, smooth(q))), curve(drop, (q) => slide(q).side * k)) },
          { translateY: Animated.add(curve(tube, (q) => mix(end, above, smooth(q))), curve(drop, (q) => (inside - above) * q * q)) },
          { rotate: degrees(tube, (q) => mix(90, 0, smooth(q)) - SCROLL_LEAN) }, { rotate: degrees(drop, (q) => slide(q).turn + SCROLL_LEAN) }, { scaleX: curve(tube, (q) => mix(fat, 1, smooth(q))) }, { scaleY: curve(tube, (q) => mix(wide, 1, smooth(q))) }] }} />
        <Piece source={PICTURES.vide} width={bw} height={bh} style={{ transform: [{ translateX: cx }, { translateY: curve(tube, (q) => mix(h + bh, cy, smooth(q))) }] }} />
      </>}
      <Piece source={PICTURES.ouverte} width={bw} height={bh} style={{ opacity: visible(cork), transform: [{ translateX: gone.x }, { translateY: Animated.add(gone.y, curve(cork, push)) }, { scale: gone.s }] }} />
      <Piece source={PICTURES.bouchon} width={bw} height={bh} style={{ opacity: visible(cork), transform: [{ translateX: gone.x }, { translateY: Animated.add(gone.y, curve(cork, (q) => (q < 0.52 ? mix(-90 * k, 0, (q / 0.52) ** 2) : push(q)))) }, { scale: gone.s }] }} />
    </>
  );
}
/** La bouteille prête, sa feuille dedans. */
export const SmallBottle = ({ hidden }: { hidden: boolean }) => <View accessible={false} style={[SMALL_BOTTLE, { opacity: hidden ? 0 : 1 }]}><Image source={PICTURES.droite} fadeDuration={0} style={SMALL_BOTTLE} /></View>;

/** Lance la bouteille devant le mot PARTIE, puis la laisse flotter. */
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
  const move = useMemo(() => {
    const at = (p: number) => throwAt(p * THROW_MS, w, h);
    return { transform: [{ translateX: curve(time, (p) => at(p).x, POINTS) }, { translateY: curve(time, (p) => at(p).y, POINTS) }, { rotate: degrees(time, (p) => at(p).turn, POINTS) }, { scale: curve(time, (p) => at(p).scale, POINTS) }],
      dry: curve(time, (p) => 1 - at(p).wet, POINTS), wet: curve(time, (p) => Math.min(1, at(p).wet * 4), POINTS) };
  }, [time, w, h]);
  const tall = poseHeight(w, h), size = { width: tall * POSE_RATIO, height: tall };
  return (
    <>
      <Fond photo="soir" width={w} height={h} />
      <View style={{ position: 'absolute', left: 16, top: h * 0.09 }}><Titre text={tr('Partie')} max={52} room={w - 32} color={C.clair} /></View>
      <Piece source={PICTURES.eau} {...size} style={{ opacity: move.wet, transform: move.transform }} />
      <Piece source={PICTURES.pose} {...size} style={{ opacity: move.dry, transform: move.transform }} />
    </>
  );
}

/** Écriture sur la feuille, la même dans les champs et dans l'animation. */
export const useSheet = themed((P, T) => StyleSheet.create({
  titre: { ...T.titreEcrit, fontSize: 26, lineHeight: 31, color: P.encre, padding: 0 },
  corps: { ...T.lettre, minHeight: 170, padding: 0, textAlignVertical: 'top' },
}));
