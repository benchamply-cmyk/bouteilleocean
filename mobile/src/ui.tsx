import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, useColorScheme, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ICONS } from '../../core/affiche.ts';
import { LOCALE } from '../../core/langue.ts';
import { PAPER_COLORS, SABLE } from '../../core/papier.ts';
import type { Paper as PaperKind } from '../../core/types.ts';
import { onChange } from './stock';

/** Mêmes couleurs que le site. */
export const C = {
  jaune: '#FFD447', nuit: '#063A4F', profond: '#042230', blanc: '#FFFFFF', doux: '#17485B', gris: '#335E6E', trait: 'rgba(6,58,79,0.3)', alerte: '#8E1B0C',
} as const;
/** Polices embarquées dans l'app (assets/polices), nommées comme leur fichier. */
export const F = { titre: 'ArchivoExpanded-Black', texte: 'Archivo-Medium', gras: 'Archivo-Bold' } as const;
/** Écriture des membres, jamais celle de l'app : celle de tous les jours, et celle du papier « À la main ». */
export const ECRIT = { texte: 'Newsreader-Medium', gras: 'Newsreader-Bold' }, STYLO = { texte: 'ShantellSans-Medium', gras: 'ShantellSans-Bold' };

const styles = (encre: string, doux: string, accent: string, alerte: string, main: typeof ECRIT = ECRIT) => StyleSheet.create({
  h2: { fontFamily: F.titre, fontSize: 26, lineHeight: 27, letterSpacing: -1.1, textTransform: 'uppercase', paddingTop: 2, color: accent },
  nom: { fontFamily: F.titre, fontSize: 21, lineHeight: 22, letterSpacing: -0.9, textTransform: 'uppercase', paddingTop: 2, color: accent },
  chiffre: { fontFamily: F.titre, fontSize: 30, lineHeight: 34, letterSpacing: -1.2, color: accent },
  p: { fontFamily: F.texte, fontSize: 17, lineHeight: 24, color: encre },
  doux: { fontFamily: F.texte, fontSize: 16, lineHeight: 22, color: doux },
  label: { fontFamily: F.gras, fontSize: 16, lineHeight: 21, color: encre },
  erreur: { fontFamily: F.gras, fontSize: 16, lineHeight: 23, color: alerte },
  fort: { fontFamily: F.gras, fontSize: 20, lineHeight: 27, color: encre },
  // Écrit par un membre : titre, message, extrait dans une liste, signature et phrase à découvrir.
  titreEcrit: { fontFamily: main.gras, fontSize: 24, lineHeight: 28, letterSpacing: -0.3, color: accent },
  lettre: { fontFamily: main.texte, fontSize: 21, lineHeight: 31, color: encre },
  extrait: { fontFamily: main.texte, fontSize: 18, lineHeight: 24, color: doux },
  signature: { fontFamily: main.gras, fontSize: 20, lineHeight: 27, color: encre },
  phrase: { fontFamily: main.gras, fontSize: 28, lineHeight: 36, color: encre },
});
/** Textes sur une photo ou sur le bleu nuit, de jour comme de nuit. */
export const T_NUIT = styles(C.blanc, '#DDEBF0', C.jaune, '#FFE58A');
/** Vrai sur une photo ou un bloc bleu nuit : les boutons, champs et liens s'y adaptent. */
export const SurNuit = createContext(false);

/** Couleurs selon leur rôle. Elles changent avec le mode sombre du téléphone ; celles de `C` ne changent jamais. */
const JOUR = {
  /** Fond des pages. */ fond: C.jaune as string, /** Fond de ce qui se lit longtemps. */ feuille: C.blanc as string, /** Champs et cartes posés dessus. */ carte: C.blanc as string, /** Bas de la fiche. */ panneau: C.jaune as string, /** Barres du haut et du bas. */ barre: C.nuit as string,
  encre: C.nuit as string, titre: C.nuit as string, bord: C.nuit as string, trait: C.trait as string, efface: '#4C6B77',
  /** Boutons et choix pleins, et ce qui s'écrit dessus. */ plein: C.nuit as string, surPlein: C.jaune as string, surPleinTexte: C.blanc as string,
  /** Carte dessinée par l'app. */ mer: '#1C5468', terre: C.jaune as string, cote: C.nuit as string,
};
export type Palette = typeof JOUR;
const SOMBRE: Palette = {
  fond: '#042230', feuille: '#07303F', carte: '#0F4154', panneau: '#0F4154', barre: '#042230', encre: '#DDEBF0', titre: C.jaune, bord: '#6FA3B5', trait: '#1F5A70', efface: '#9DBAC5',
  plein: C.jaune, surPlein: C.nuit, surPleinTexte: C.nuit, mer: '#042230', terre: '#0F4154', cote: '#3F7F96',
};
const PHOTO: Palette = { ...JOUR, encre: C.blanc, titre: C.jaune, bord: C.blanc, plein: C.jaune, surPlein: C.nuit, surPleinTexte: C.nuit };
/** Styles qui dépendent des couleurs : préparés une fois par palette. */
export function themed<V>(make: (P: Palette, T: typeof T_NUIT) => V): () => V {
  const kept = new Map<Palette, V>();
  return () => { const { P, T } = useLook(); if (!kept.has(P)) kept.set(P, make(P, T)); return kept.get(P)!; };
}
const cadres = (P: Palette) => StyleSheet.create({
  rangee: { paddingVertical: 14, borderBottomWidth: 3, borderBottomColor: P.bord, gap: 4 },
  papier: { backgroundColor: P.feuille === C.blanc ? C.blanc : P.carte, padding: 22, gap: 12 },
  champ: { minHeight: 52, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 3, borderColor: P.bord, backgroundColor: P.carte, fontFamily: F.texte, fontSize: 17, color: P === SOMBRE ? P.encre : C.nuit },
});
const LOOKS = {
  jour: { sombre: false, P: JOUR, T: styles(C.nuit, C.doux, C.nuit, C.alerte), L: cadres(JOUR) },
  sombre: { sombre: true, P: SOMBRE, T: styles(SOMBRE.encre, '#A9C6D1', C.jaune, '#FFB4A5'), L: cadres(SOMBRE) },
  photo: { sombre: false, P: PHOTO, T: T_NUIT, L: cadres(PHOTO) },
};
/** Papiers de la lettre : leurs couleurs et leur écriture ne changent pas la nuit. « Feuille » suit le mode du téléphone. */
const papier = (k: keyof typeof PAPER_COLORS | 'sable', main: typeof ECRIT) => {
  const { fond, encre, doux, trait } = k === 'sable' ? SABLE : PAPER_COLORS[k], sombre = k === 'nuit';
  const P: Palette = { ...(sombre ? SOMBRE : JOUR), fond, feuille: fond, encre, titre: encre, trait, ...(sombre ? {} : { bord: encre }) }, T = styles(encre, doux, encre, sombre ? '#FFB4A5' : C.alerte, main), L = cadres(P);
  // L'affiche s'écrit en grandes capitales, plus serrées.
  const caps = { fontFamily: F.titre, textTransform: 'uppercase', letterSpacing: -0.6 } as const;
  return { sombre, P, L: { ...L, papier: { ...L.papier, backgroundColor: fond, ...(k === 'affiche' ? { borderWidth: 3, borderBottomWidth: 0, borderColor: encre } : {}) } }, T: k !== 'affiche' ? T : { ...T, titreEcrit: { ...T.titreEcrit, ...caps, fontSize: 23, lineHeight: 24 }, lettre: { ...T.lettre, ...caps, fontSize: 18, lineHeight: 23 }, signature: { ...T.signature, ...caps, fontSize: 16, lineHeight: 20 }, phrase: { ...T.phrase, ...caps, fontSize: 24, lineHeight: 27 } } };
};
const PAPIERS = { affiche: papier('affiche', ECRIT), main: papier('main', STYLO), nuit: papier('nuit', ECRIT), sable: papier('sable', ECRIT) };
const SurPapier = createContext<PaperKind | 'sable'>('feuille');
/** Apparence du moment : couleurs P, textes T et cadres L. */
export function useLook() {
  const night = useColorScheme() === 'dark';
  const paper = useContext(SurPapier);
  if (useContext(SurNuit)) return LOOKS.photo;
  if (paper !== 'feuille') return PAPIERS[paper];
  return night ? LOOKS.sombre : LOOKS.jour;
}
/** Titre d'une bouteille dans une liste : dans l'écriture de son auteur, ou dans celle de l'app quand il vient d'elle. */
export function Nom({ said, or, style, ...more }: TextProps & { said: string | undefined; or: string; style?: StyleProp<TextStyle> }) { const { T } = useLook(); return <Text {...more} style={[said ? T.titreEcrit : T.nom, style]}>{said || or}</Text>; }
export const useT = () => useLook().T;

export const S = StyleSheet.create({
  page: { padding: 20, gap: 18 },
  bloc: { gap: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});

/** Page défilante, dégagée de l'encoche et du clavier. `head` : haut de page en jaune, la suite se lit alors sur du blanc. */
export function Page({ children, top = false, head }: { children: ReactNode; top?: boolean; head?: ReactNode }) {
  const { P } = useLook();
  const inset = useSafeAreaInsets();
  if (head) return (
    <ScrollView style={{ flex: 1, backgroundColor: P.fond }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ flexGrow: 1 }}>
      <View style={[S.page, { paddingTop: top ? inset.top + 16 : 20 }]}>{head}</View>
      <View style={[S.page, { flexGrow: 1, backgroundColor: P.feuille, paddingBottom: 40 }]}>{children}</View>
    </ScrollView>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: P.fond }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
      contentContainerStyle={[S.page, { paddingTop: top ? inset.top + 16 : 20, paddingBottom: inset.bottom + 40 }]}>
      {children}
    </ScrollView>
  );
}

export function Button({ label, onPress, kind = 'plein', disabled = false, big = false, small = false }: { label: string; onPress: () => unknown; kind?: 'plein' | 'contour'; disabled?: boolean; big?: boolean; /** Pour une rangée de deux boutons. */ small?: boolean; }) {
  const { P } = useLook();
  const [busy, setBusy] = useState(false);
  const full = kind === 'plein', off = disabled || busy;
  const fill = P.plein, ink = full ? P.surPlein : P.encre;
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
export function Icone({ name, color, size = 24 }: { name: keyof typeof ICONS; color?: string; size?: number }) {
  const { P } = useLook();
  const { path, ring } = ICONS[name];
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? P.encre} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><Path d={path} />{ring ? <Circle cx={12} cy={ring[0]} r={ring[1]} /> : null}</Svg>;
}
/** Bouton carré, sans autre texte que celui lu à voix haute. */
export function Rond({ name, label, onPress, kind = 'nuit' }: { name: keyof typeof ICONS; label: string; onPress: () => unknown; kind?: 'nuit' | 'contour' | 'nu' | 'nu-clair' }) {
  const { P } = useLook();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void onPress()} hitSlop={4}
      style={({ pressed }) => ({ width: 50, height: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'nuit' ? C.nuit : 'transparent', borderWidth: kind === 'contour' ? 3 : 0, borderColor: P.bord, opacity: pressed ? 0.7 : 1 })}>
      <Icone name={name} color={kind === 'nuit' ? C.jaune : kind === 'nu-clair' ? C.blanc : P.encre} />
    </Pressable>
  );
}

export function Link({ label, onPress, danger = false }: { label: string; onPress: () => unknown; danger?: boolean }) {
  const { T } = useLook();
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

/** `ecrit` : ce champ sera lu par d'autres, il s'écrit déjà dans l'écriture des membres. */
export function Field({ label, style, ecrit = false, ...more }: TextInputProps & { label: string; style?: StyleProp<TextStyle>; ecrit?: boolean }) {
  const { P, T, L } = useLook();
  return (
    <View style={{ gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={L.champ.color === C.nuit ? '#4C6B77' : P.efface} style={[L.champ, more.multiline ? { minHeight: 84, textAlignVertical: 'top' } : null, ecrit && { fontFamily: ECRIT.texte, fontSize: 19 }, style]} {...more} />
    </View>
  );
}

/** Choix unique : une carte par possibilité. */
export function Options<V extends string>({ value, onPick, list }: { value: V | null; onPick: (v: V) => void; list: [V, string, string?][] }) {
  const { P, T } = useLook();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {list.map(([v, label, hint]) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { Keyboard.dismiss(); onPick(v); }}
            style={[S.ligne, { padding: 14, borderWidth: 4, borderColor: on ? P.plein : P.carte, backgroundColor: P.carte }]}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? P.plein : P.encre }} />
            <View style={{ flex: 1 }}><Text style={T.label}>{label}</Text>{hint ? <Text style={T.doux}>{hint}</Text> : null}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Check({ label, say, on, onPress }: { label: string; /** Lu à voix haute, quand le texte à l'écran ne suffit pas. */ say?: string; on: boolean; onPress: () => void }) {
  const { P, T } = useLook();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={say} accessibilityState={{ checked: on }} onPress={onPress} style={[S.ligne, { minHeight: 44 }]}>
      <View style={{ width: 24, height: 24, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center', borderColor: on ? P.plein : P.encre, backgroundColor: on ? P.plein : P.carte }}>
        {on ? <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M2 7.5l3.5 3.5L12 3.5" stroke={P.surPlein} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg> : null}
      </View>
      <Text style={[T.p, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

/** Message d'état ou d'erreur, lu à voix haute par VoiceOver quand il change. */
export type Say = { text: string; bad?: boolean };
export function Status({ say }: { say: Say | null }) {
  const { T } = useLook();
  return say?.text ? <Text accessibilityLiveRegion="polite" accessibilityRole={say.bad ? 'alert' : undefined} style={say.bad ? T.erreur : T.doux}>{say.text}</Text> : null;
}

/** Feuille d'une lettre, sur son papier, un peu enroulée en bas. `flat` : sans ce bord. « sable » : la feuille simple, une fois sortie de sa bouteille. */
export function Paper({ paper = 'feuille', ...p }: { children: ReactNode; style?: StyleProp<ViewStyle>; flat?: boolean; paper?: PaperKind | 'sable' }) { return <SurNuit.Provider value={false}><SurPapier.Provider value={paper}><Sheet {...p} /></SurPapier.Provider></SurNuit.Provider>; }
function Sheet({ children, style, flat = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; flat?: boolean }) {
  const { L } = useLook();
  return <View style={[L.papier, !flat && { marginBottom: 8 }, style]}>{children}{flat ? null : <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: -8 }}><Curl width="100%" height={17} /></View>}</View>;
}
/** Bord de la feuille qui commence à se rouler. */
export function Curl({ width, height, back = false }: { width: number | `${number}%`; height: number; /** Dos de la lettre, jaune comme la feuille roulée dans la bouteille. */ back?: boolean }) {
  const { sombre, L } = useLook(), paper = useContext(SurPapier), own = L.papier.backgroundColor;
  const [light, mid, low, dark] = back ? ['#FFD76A', '#FFC93C', '#DB9A17', '#9C6B10'] : paper === 'affiche' ? ['#FFD76A', '#FFC93C', '#DB9A17', '#9C6B10'] : paper === 'sable' ? ['#F6E6C0', '#E9D09A', '#BF9C5E', '#8F7040'] : paper !== 'feuille' ? [own, sombre ? '#0B384A' : '#E3EEF1', sombre ? '#0F4154' : '#B9C4C6', sombre ? '#1F5A70' : '#8B999D'] : sombre ? ['#0F4154', '#0D3A4B', '#082B39', '#042230'] : ['#fff', '#EDEFEE', '#B9C4C6', '#8B999D'], id = back ? 'dos' : 'pli';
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
