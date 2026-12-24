import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { onChange } from './stock';

/** Mêmes couleurs que le site. */
export const C = {
  bleu: '#0B6685', nuit: '#063A4F', jaune: '#FFD447', pale: '#CDEBF1', brume: '#EAF6F8', blanc: '#FFFFFF',
  doux: '#335E6E', trait: '#B5DAE4', champ: '#6D97A5', alerte: '#A3200D',
} as const;
/** Polices embarquées dans l'app (assets/polices), nommées comme leur fichier. */
export const F = { titre: 'BarlowCondensed-ExtraBold', texte: 'Barlow-Medium', gras: 'Barlow-Bold', main: 'ShantellSans-Medium' } as const;

const styles = (encre: string, doux: string, accent: string, alerte: string) => StyleSheet.create({
  h1: { fontFamily: F.titre, fontSize: 38, lineHeight: 39, color: encre },
  h2: { fontFamily: F.titre, fontSize: 27, lineHeight: 29, color: encre },
  nom: { fontFamily: F.titre, fontSize: 23, lineHeight: 25, color: encre },
  chiffre: { fontFamily: F.titre, fontSize: 27, lineHeight: 29, color: accent },
  p: { fontFamily: F.texte, fontSize: 17, lineHeight: 24, color: encre },
  doux: { fontFamily: F.texte, fontSize: 16, lineHeight: 22, color: doux },
  label: { fontFamily: F.gras, fontSize: 16, lineHeight: 21, color: encre },
  erreur: { fontFamily: F.gras, fontSize: 16, lineHeight: 23, color: alerte },
  lettre: { fontFamily: F.main, fontSize: 20, lineHeight: 30, color: accent },
  signature: { fontFamily: F.main, fontSize: 19, lineHeight: 26, color: accent },
});
export const T = styles(C.nuit, C.doux, C.bleu, C.alerte);
/** Mêmes textes sur le bleu du large. */
export const T_BLEU = styles(C.blanc, '#DDF1F5', C.jaune, '#FFE58A');
/** Vrai dans une page ou un bloc sur fond bleu : les boutons, champs et liens s'y adaptent. */
export const SurBleu = createContext(false);
export const useT = () => (useContext(SurBleu) ? T_BLEU : T);

export const S = StyleSheet.create({
  page: { padding: 20, gap: 18 },
  bloc: { gap: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rangee: { paddingVertical: 14, borderBottomWidth: 2, borderBottomColor: C.trait, gap: 3 },
  papier: { backgroundColor: C.blanc, padding: 22, gap: 12, shadowColor: C.nuit, shadowOpacity: 0.28, shadowRadius: 0, shadowOffset: { width: 7, height: 9 }, elevation: 4 },
  champ: { minHeight: 50, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 2, borderColor: C.champ, borderRadius: 6, backgroundColor: C.blanc, fontFamily: F.texte, fontSize: 17, color: C.nuit },
});

/** Page défilante, dégagée de l'encoche et du clavier. */
export function Page({ children, top = false, fond = C.brume, decor }: { children: ReactNode; top?: boolean; fond?: string; /** Dessin fixe derrière la page. */ decor?: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <SurBleu.Provider value={fond === C.bleu}><View style={{ flex: 1, backgroundColor: fond }}>{decor}<ScrollView style={{ flex: 1 }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
      contentContainerStyle={[S.page, { paddingTop: top ? inset.top + 16 : 20, paddingBottom: inset.bottom + 40 }]}>
      {children}
    </ScrollView></View></SurBleu.Provider>
  );
}

export function Button({ label, onPress, kind = 'plein', disabled = false, big = false }: { label: string; onPress: () => unknown; kind?: 'plein' | 'contour'; disabled?: boolean; big?: boolean }) {
  const [busy, setBusy] = useState(false);
  const bleu = useContext(SurBleu), full = kind === 'plein', off = disabled || busy;
  const fill = bleu ? C.jaune : C.bleu, ink = full ? (bleu ? C.nuit : C.blanc) : bleu ? C.blanc : C.nuit;
  // Un seul appui à la fois : le bouton attend la fin de son action.
  const press = async () => { Keyboard.dismiss(); setBusy(true); try { await onPress(); } finally { setBusy(false); } };
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off} onPress={() => void press()}
      style={({ pressed }) => [B.base, big && B.grand, { borderColor: full ? fill : ink, backgroundColor: full ? fill : 'transparent' }, pressed && { opacity: 0.75 }, off && { opacity: 0.6 }]}>
      <Text style={[B.texte, { color: ink }]}>{label}</Text>
      {busy ? <ActivityIndicator size="small" color={ink} /> : null}
    </Pressable>
  );
}
const B = StyleSheet.create({
  base: { minHeight: 50, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 6, borderWidth: 2.5, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  grand: { minHeight: 56, paddingHorizontal: 26 },
  texte: { fontFamily: F.gras, fontSize: 18, textAlign: 'center', flexShrink: 1 },
});

export function Link({ label, onPress, danger = false }: { label: string; onPress: () => unknown; danger?: boolean }) {
  const T = useT();
  return (
    <Pressable accessibilityRole="button" onPress={() => void onPress()} hitSlop={8} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}>
      <Text style={[T.doux, { textDecorationLine: 'underline' }, danger && T.erreur]}>{label}</Text>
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
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { Keyboard.dismiss(); onPick(v); }}
            style={[S.ligne, { padding: 14, borderRadius: 6, borderWidth: 2.5, borderColor: on ? C.bleu : C.blanc, backgroundColor: C.blanc }]}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? C.bleu : C.champ }} />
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
      <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', borderColor: on ? C.bleu : C.champ, backgroundColor: on ? C.bleu : C.blanc }}>
        {on ? <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M2 7.5l3.5 3.5L12 3.5" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg> : null}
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

/** Carte postale : toujours blanche, même posée sur le bleu. */
export function Paper({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) { return <SurBleu.Provider value={false}><View style={[S.papier, style]}>{children}</View></SurBleu.Provider>; }

export const day = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const moment = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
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
