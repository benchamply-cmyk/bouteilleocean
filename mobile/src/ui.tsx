import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { onChange } from './stock';

/** Mêmes couleurs que le site. */
export const C = {
  rouge: '#B50D12', rougeFonce: '#8E090D', encre: '#1E2D33', doux: '#55666C', mer: '#2F5D62', ecume: '#EEF4F4', blanc: '#FFFFFF',
  papier: '#FCF5E6', bord: '#E2D2B0', trait: '#D3DEDF', champ: '#9DB0B3', cachet: '#6E5B36', moi: '#1B5FAA',
} as const;
export const SERIF = Platform.select({ ios: 'Iowan Old Style', default: 'serif' });

export const T = StyleSheet.create({
  h1: { fontFamily: SERIF, fontWeight: '600', fontSize: 28, lineHeight: 34, color: C.encre },
  h2: { fontFamily: SERIF, fontWeight: '600', fontSize: 21, lineHeight: 27, color: C.encre },
  nom: { fontFamily: SERIF, fontWeight: '600', fontSize: 18, lineHeight: 24, color: C.encre },
  p: { fontSize: 16, lineHeight: 24, color: C.encre },
  doux: { fontSize: 15, lineHeight: 22, color: C.doux },
  label: { fontSize: 14, fontWeight: '600', color: C.encre },
  erreur: { fontSize: 16, lineHeight: 23, fontWeight: '600', color: C.rougeFonce },
  lettre: { fontFamily: SERIF, fontSize: 18, lineHeight: 30, color: C.encre },
  signature: { fontFamily: SERIF, fontStyle: 'italic', fontSize: 18, color: C.encre, textAlign: 'right' },
  suite: { fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, color: C.cachet },
});

export const S = StyleSheet.create({
  page: { padding: 20, gap: 18 },
  bloc: { gap: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rangee: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.trait, gap: 3 },
  papier: { backgroundColor: C.papier, borderWidth: 1, borderColor: C.bord, borderRadius: 3, padding: 22, gap: 14, shadowColor: '#463210', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  champ: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1.5, borderColor: C.champ, borderRadius: 10, backgroundColor: C.blanc, fontSize: 16, color: C.encre },
});

/** Page défilante, dégagée de l'encoche et du clavier. */
export function Page({ children, top = false }: { children: ReactNode; top?: boolean }) {
  const inset = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.ecume }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
      contentContainerStyle={[S.page, { paddingTop: top ? inset.top + 16 : 20, paddingBottom: inset.bottom + 40 }]}>
      {children}
    </ScrollView>
  );
}

export function Button({ label, onPress, kind = 'plein', disabled = false, big = false }: { label: string; onPress: () => unknown; kind?: 'plein' | 'contour'; disabled?: boolean; big?: boolean }) {
  const [busy, setBusy] = useState(false);
  const full = kind === 'plein', off = disabled || busy;
  // Un seul appui à la fois : le bouton attend la fin de son action.
  const press = async () => { setBusy(true); try { await onPress(); } finally { setBusy(false); } };
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off} onPress={() => void press()}
      style={({ pressed }) => [B.base, big && B.grand, full ? { backgroundColor: pressed ? C.rougeFonce : C.rouge, borderColor: C.rouge } : { backgroundColor: C.blanc, borderColor: pressed ? C.encre : C.champ }, off && { opacity: 0.55 }]}>
      <Text style={[B.texte, { color: full ? C.blanc : C.encre }]}>{label}</Text>
      {busy ? <ActivityIndicator size="small" color={full ? C.blanc : C.encre} /> : null}
    </Pressable>
  );
}
const B = StyleSheet.create({
  base: { minHeight: 46, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1.5, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  grand: { minHeight: 54, paddingHorizontal: 26 },
  texte: { fontSize: 16, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
});

export function Link({ label, onPress, danger = false }: { label: string; onPress: () => unknown; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => void onPress()} hitSlop={8} style={({ pressed }) => ({ minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}>
      <Text style={[T.doux, { textDecorationLine: 'underline' }, danger && { color: C.rouge, fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}

/** Demande une confirmation sur place, au second appui. */
export function Confirm({ label, sure, act }: { label: string; sure: string; act: () => unknown }) {
  const [asked, setAsked] = useState(false);
  return <Link label={asked ? sure : label} danger={asked} onPress={() => { if (asked) return act(); setAsked(true); }} />;
}

export function Field({ label, style, ...more }: TextInputProps & { label: string; style?: StyleProp<TextStyle> }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={C.doux} style={[S.champ, more.multiline ? { minHeight: 84, textAlignVertical: 'top' } : null, style]} {...more} />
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
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onPick(v)}
            style={[S.ligne, { padding: 14, borderRadius: 12, borderWidth: on ? 2 : 1.5, margin: on ? 0 : 0.5, borderColor: on ? C.rouge : C.champ, backgroundColor: C.blanc }]}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? C.rouge : C.champ }} />
            <View style={{ flex: 1 }}><Text style={[T.p, { fontWeight: '600' }]}>{label}</Text>{hint ? <Text style={T.doux}>{hint}</Text> : null}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Check({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={[S.ligne, { minHeight: 44 }]}>
      <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', borderColor: on ? C.rouge : C.champ, backgroundColor: on ? C.rouge : C.blanc }}>
        {on ? <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M2 7.5l3.5 3.5L12 3.5" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg> : null}
      </View>
      <Text style={[T.p, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

/** Message d'état ou d'erreur, lu à voix haute par VoiceOver quand il change. */
export type Say = { text: string; bad?: boolean };
export function Status({ say }: { say: Say | null }) {
  return say?.text ? <Text accessibilityLiveRegion="polite" accessibilityRole={say.bad ? 'alert' : undefined} style={say.bad ? T.erreur : T.doux}>{say.text}</Text> : null;
}

export function Paper({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) { return <View style={[S.papier, style]}>{children}</View>; }

export function BottleArt({ size = 150 }: { size?: number }) {
  return (
    <View style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#DCE9EA', width: size, height: (size * 150) / 220 }} accessible={false}>
      <Svg width="100%" height="100%" viewBox="0 0 220 150">
        <G transform="rotate(-68 110 75)">
          <Path d="M99 6h22v30c0 9 20 13 20 34v58a13 13 0 0 1-13 13H92a13 13 0 0 1-13-13V70c0-21 20-25 20-34z" fill="#DDEBE6" stroke="#2F5D62" strokeWidth={3} />
          <Rect x={93} y={70} width={34} height={58} rx={5} fill="#FBF3E2" stroke="#C9A76B" strokeWidth={2} />
          <Path d="M99 82h22M99 91h22M99 100h15" stroke="#A9906A" strokeWidth={2} /><Rect x={91} y={110} width={38} height={6} fill="#B50D12" />
          <Rect x={97} y={-6} width={26} height={18} rx={3} fill="#D3A46A" /><Path d="M87 72v50" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
        </G>
        <Path d="M0 108q18-13 37 0t37 0 37 0 37 0 37 0 37 0v42H0z" fill="#8FB9BF" /><Path d="M-18 122q18-11 37 0t37 0 37 0 37 0 37 0 37 0 37 0v28H-18z" fill="#4F8790" />
      </Svg>
    </View>
  );
}

export const day = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const metres = (m: number): string => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString('fr-FR')} km`);
export const away = (km: number): string => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('fr-FR', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`);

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
