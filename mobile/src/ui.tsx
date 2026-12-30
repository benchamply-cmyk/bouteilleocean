import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ICONS } from '../../core/affiche.ts';
import { LOCALE } from '../../core/langue.ts';
import { onChange } from './stock';

/** Mêmes couleurs que le site. */
export const C = {
  jaune: '#FFD447', nuit: '#063A4F', profond: '#042230', blanc: '#FFFFFF', doux: '#17485B', gris: '#335E6E', trait: 'rgba(6,58,79,0.3)', alerte: '#8E1B0C',
} as const;
/** Polices embarquées dans l'app (assets/polices), nommées comme leur fichier. */
export const F = { titre: 'ArchivoExpanded-Black', texte: 'Archivo-Medium', gras: 'Archivo-Bold' } as const;

const styles = (encre: string, doux: string, accent: string, alerte: string) => StyleSheet.create({
  h2: { fontFamily: F.titre, fontSize: 26, lineHeight: 27, letterSpacing: -1.1, textTransform: 'uppercase', paddingTop: 2, color: accent },
  nom: { fontFamily: F.titre, fontSize: 21, lineHeight: 22, letterSpacing: -0.9, textTransform: 'uppercase', paddingTop: 2, color: accent },
  chiffre: { fontFamily: F.titre, fontSize: 30, lineHeight: 34, letterSpacing: -1.2, color: accent },
  p: { fontFamily: F.texte, fontSize: 17, lineHeight: 24, color: encre },
  doux: { fontFamily: F.texte, fontSize: 16, lineHeight: 22, color: doux },
  label: { fontFamily: F.gras, fontSize: 16, lineHeight: 21, color: encre },
  erreur: { fontFamily: F.gras, fontSize: 16, lineHeight: 23, color: alerte },
  fort: { fontFamily: F.gras, fontSize: 20, lineHeight: 27, color: encre },
  lettre: { fontFamily: F.texte, fontSize: 20, lineHeight: 30, color: encre },
  signature: { fontFamily: F.gras, fontSize: 19, lineHeight: 26, color: encre },
});
export const T = styles(C.nuit, C.doux, C.nuit, C.alerte);
/** Mêmes textes sur une photo ou sur le bleu nuit. */
export const T_NUIT = styles(C.blanc, '#DDEBF0', C.jaune, '#FFE58A');
/** Vrai sur une photo ou un bloc bleu nuit : les boutons, champs et liens s'y adaptent. */
export const SurNuit = createContext(false);
export const useT = () => (useContext(SurNuit) ? T_NUIT : T);

export const S = StyleSheet.create({
  page: { padding: 20, gap: 18 },
  bloc: { gap: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rangee: { paddingVertical: 14, borderBottomWidth: 3, borderBottomColor: C.nuit, gap: 4 },
  papier: { backgroundColor: C.blanc, padding: 22, gap: 12 },
  champ: { minHeight: 52, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 3, borderColor: C.nuit, backgroundColor: C.blanc, fontFamily: F.texte, fontSize: 17, color: C.nuit },
});

/** Page défilante, dégagée de l'encoche et du clavier. `head` : haut de page en jaune, la suite se lit alors sur du blanc. */
export function Page({ children, top = false, head }: { children: ReactNode; top?: boolean; head?: ReactNode }) {
  const inset = useSafeAreaInsets();
  if (head) return (
    <ScrollView style={{ flex: 1, backgroundColor: C.jaune }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ flexGrow: 1 }}>
      <View style={[S.page, { paddingTop: top ? inset.top + 16 : 20 }]}>{head}</View>
      <View style={[S.page, { flexGrow: 1, backgroundColor: C.blanc, paddingBottom: 40 }]}>{children}</View>
    </ScrollView>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.jaune }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
      contentContainerStyle={[S.page, { paddingTop: top ? inset.top + 16 : 20, paddingBottom: inset.bottom + 40 }]}>
      {children}
    </ScrollView>
  );
}

export function Button({ label, onPress, kind = 'plein', disabled = false, big = false, small = false }: { label: string; onPress: () => unknown; kind?: 'plein' | 'contour'; disabled?: boolean; big?: boolean; /** Pour une rangée de deux boutons. */ small?: boolean; }) {
  const [busy, setBusy] = useState(false);
  const nuit = useContext(SurNuit), full = kind === 'plein', off = disabled || busy;
  const fill = nuit ? C.jaune : C.nuit, ink = full ? (nuit ? C.nuit : C.jaune) : nuit ? C.blanc : C.nuit;
  // Un seul appui à la fois : le bouton attend la fin de son action.
  const press = async () => { Keyboard.dismiss(); setBusy(true); try { await onPress(); } finally { setBusy(false); } };
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off} onPress={() => void press()}
      style={({ pressed }) => [B.base, big && B.grand, small && B.petit, { borderColor: full ? fill : ink, backgroundColor: full ? fill : 'transparent' }, pressed && { opacity: 0.75 }, off && { opacity: 0.6 }]}>
      <Text style={[B.texte, small && { fontSize: 16 }, { color: ink }]}>{label}</Text>
      {busy ? <ActivityIndicator size="small" color={ink} /> : null}
    </Pressable>
  );
}
const B = StyleSheet.create({
  base: { minHeight: 52, paddingHorizontal: 18, paddingVertical: 10, borderWidth: 3, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  grand: { minHeight: 62, paddingHorizontal: 26 },
  petit: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: 8 },
  texte: { fontFamily: F.gras, fontSize: 18, textAlign: 'center', flexShrink: 1 },
});

/** Icône tracée d'un trait, la même que sur le site. */
export function Icone({ name, color = C.nuit, size = 24 }: { name: keyof typeof ICONS; color?: string; size?: number }) {
  const { path, ring } = ICONS[name];
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><Path d={path} />{ring ? <Circle cx={12} cy={ring[0]} r={ring[1]} /> : null}</Svg>;
}
/** Bouton carré, sans autre texte que celui lu à voix haute. */
export function Rond({ name, label, onPress, kind = 'nuit' }: { name: keyof typeof ICONS; label: string; onPress: () => unknown; kind?: 'nuit' | 'contour' | 'nu' | 'nu-clair' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void onPress()} hitSlop={4}
      style={({ pressed }) => ({ width: 50, height: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'nuit' ? C.nuit : 'transparent', borderWidth: kind === 'contour' ? 3 : 0, borderColor: C.nuit, opacity: pressed ? 0.7 : 1 })}>
      <Icone name={name} color={kind === 'nuit' ? C.jaune : kind === 'nu-clair' ? C.blanc : C.nuit} />
    </Pressable>
  );
}

export function Link({ label, onPress, danger = false }: { label: string; onPress: () => unknown; danger?: boolean }) {
  const T = useT();
  return (
    <Pressable accessibilityRole="button" onPress={() => void onPress()} hitSlop={8} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}>
      <Text style={[T.doux, { fontFamily: F.gras, textDecorationLine: 'underline' }, danger && T.erreur]}>{label}</Text>
    </Pressable>
  );
}

/** Demande une confirmation sur place, au second appui. */
export function Confirm({ label, sure, act }: { label: string; sure: string; act: () => unknown }) {
  const [asked, setAsked] = useState(false);
  return <Link label={asked ? sure : label} danger={asked} onPress={() => { if (asked) return act(); setAsked(true); }} />;
}

export function Field({ label, style, ...more }: TextInputProps & { label: string; style?: StyleProp<TextStyle> }) {
  const T = useT();
  return (
    <View style={{ gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#4C6B77" style={[S.champ, more.multiline ? { minHeight: 84, textAlignVertical: 'top' } : null, style]} {...more} />
    </View>
  );
}

/** Choix unique : une carte par possibilité. */
export function Options<V extends string>({ value, onPick, list }: { value: V | null; onPick: (v: V) => void; list: [V, string, string?][] }) {
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {list.map(([v, label, hint]) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { Keyboard.dismiss(); onPick(v); }}
            style={[S.ligne, { padding: 14, borderWidth: 4, borderColor: on ? C.nuit : C.blanc, backgroundColor: C.blanc }]}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: C.nuit }} />
            <View style={{ flex: 1 }}><Text style={T.label}>{label}</Text>{hint ? <Text style={T.doux}>{hint}</Text> : null}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Check({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={[S.ligne, { minHeight: 44 }]}>
      <View style={{ width: 24, height: 24, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center', borderColor: C.nuit, backgroundColor: on ? C.nuit : C.blanc }}>
        {on ? <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M2 7.5l3.5 3.5L12 3.5" stroke={C.jaune} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg> : null}
      </View>
      <Text style={[T.p, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

/** Message d'état ou d'erreur, lu à voix haute par VoiceOver quand il change. */
export type Say = { text: string; bad?: boolean };
export function Status({ say }: { say: Say | null }) {
  const T = useT();
  return say?.text ? <Text accessibilityLiveRegion="polite" accessibilityRole={say.bad ? 'alert' : undefined} style={say.bad ? T.erreur : T.doux}>{say.text}</Text> : null;
}

/** Feuille blanche, un peu enroulée en bas. `flat` : sans ce bord. */
export function Paper({ children, style, flat = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; flat?: boolean }) {
  return <SurNuit.Provider value={false}><View style={[S.papier, !flat && { marginBottom: 8 }, style]}>{children}{flat ? null : <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: -8 }}><Curl width="100%" height={17} /></View>}</View></SurNuit.Provider>;
}
/** Bord de la feuille qui commence à se rouler. */
export function Curl({ width, height, back = false }: { width: number | `${number}%`; height: number; /** Dos de la lettre, jaune comme la feuille roulée dans la bouteille. */ back?: boolean }) {
  const [light, mid, low, dark] = back ? ['#FFD76A', '#FFC93C', '#DB9A17', '#9C6B10'] : ['#fff', '#EDEFEE', '#B9C4C6', '#8B999D'], id = back ? 'dos' : 'pli';
  return <Svg width={width} height={height}><Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0.3" stopColor={light} /><Stop offset="0.55" stopColor={mid} /><Stop offset="0.88" stopColor={low} /><Stop offset="1" stopColor={dark} /></LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${id})`} /></Svg>;
}

export const day = (iso: string): string => new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
export const moment = (iso: string): string => new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export { metres } from '../../core/recap.ts';
export const away = (km: number): string => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString(LOCALE, { maximumFractionDigits: km < 10 ? 1 : 0 })} km`);

/** Redessine l'écran quand une donnée de l'appareil change. */
export function useStock(): number {
  const [n, set] = useState(0);
  useEffect(() => onChange(() => set((x) => x + 1)), []);
  return n;
}
/** Lance une action et montre son erreur éventuelle. */
export function useSay(): [Say | null, (s: Say | null) => void, (act: () => Promise<unknown>) => Promise<void>] {
  const [say, set] = useState<Say | null>(null);
  const run = useCallback(async (act: () => Promise<unknown>) => {
    set(null);
    try { await act(); } catch (e) { set({ text: (e as Error).message, bad: true }); }
  }, []);
  return [say, set, run];
}
