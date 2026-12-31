import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, useColorScheme, useWindowDimensions, View, type ImageRequireSource, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ICONS } from '../../core/affiche.ts';
import { LANG, LOCALE } from '../../core/langue.ts';
import { PAPER_COLORS, SABLE } from '../../core/papier.ts';
import type { Paper as PaperKind } from '../../core/types.ts';
import { onChange } from './stock';

/** Mêmes couleurs que le site. */
export const C = {
  jaune: '#ECC55C', nuit: '#12485F', profond: '#0F4861', blanc: '#FFFFFF', doux: '#3C5F6D', gris: '#3C5F6D', trait: '#D5DCD6', alerte: '#A3200D', /** Titres sur l'océan. */ clair: '#FBE6A8', papier: '#FFFBF1',
} as const;
/** Polices embarquées dans l'app (assets/polices), nommées comme leur fichier. `titre` : tout ce qui est en gras. */
export const F = { titre: 'AlegreyaSans-Bold', texte: 'AlegreyaSans-Medium', gras: 'AlegreyaSans-Bold' } as const;
/** Écriture des membres : le message est en italique. Et celle du papier « À la main ». */
export const ECRIT = { texte: 'AlegreyaSans-MediumItalic', gras: 'AlegreyaSans-Bold' }, STYLO = { texte: 'ShantellSans-Medium', gras: 'ShantellSans-Bold' };

const styles = (encre: string, doux: string, accent: string, alerte: string, main: typeof ECRIT = ECRIT) => StyleSheet.create({
  h1: { fontFamily: F.titre, fontSize: 32, lineHeight: 36, color: accent },
  h2: { fontFamily: F.titre, fontSize: 24, lineHeight: 28, color: accent },
  nom: { fontFamily: F.titre, fontSize: 20, lineHeight: 25, color: accent },
  chiffre: { fontFamily: F.titre, fontSize: 28, lineHeight: 33, color: accent },
  p: { fontFamily: F.texte, fontSize: 18, lineHeight: 25, color: encre },
  doux: { fontFamily: F.texte, fontSize: 17, lineHeight: 23, color: doux },
  label: { fontFamily: F.gras, fontSize: 17, lineHeight: 22, color: encre },
  erreur: { fontFamily: F.gras, fontSize: 17, lineHeight: 23, color: alerte },
  fort: { fontFamily: F.gras, fontSize: 20, lineHeight: 26, color: encre },
  // Écrit par un membre : titre, message, extrait dans une liste, signature et phrase à découvrir.
  titreEcrit: { fontFamily: main.gras, fontSize: 20, lineHeight: 25, color: accent },
  lettre: { fontFamily: main.texte, fontSize: 21, lineHeight: 30, color: encre },
  extrait: { fontFamily: main.texte, fontSize: 18, lineHeight: 24, color: doux },
  signature: { fontFamily: main.texte, fontSize: 20, lineHeight: 27, color: encre },
  phrase: { fontFamily: main.texte, fontSize: 26, lineHeight: 34, color: encre },
});
/** Textes sur une photo ou sur le bleu nuit, de jour comme de nuit. */
export const T_NUIT = styles(C.blanc, '#D3E4E6', C.clair, '#FFE58A');
/** Vrai sur une photo ou un bloc bleu nuit : les boutons, champs et liens s'y adaptent. */
export const SurNuit = createContext(false);

/** Couleurs selon leur rôle. Elles changent avec le mode sombre du téléphone ; celles de `C` ne changent jamais. */
const JOUR = {
  /** Feuille posée sur l'océan : le fond de tout ce qui se lit. */ fond: C.papier as string, /** Champs, cartes et lettres posés dessus. */ carte: C.blanc as string,
  encre: C.nuit as string, titre: C.nuit as string, /** Contour des boutons et des champs. */ bord: '#7E9AA3', trait: C.trait as string, efface: '#5A7681',
  /** Boutons d'action et choix ouverts, et ce qui s'écrit dessus. */ plein: C.jaune as string, surPlein: C.nuit as string, /** Contour et marque d'un choix retenu. */ choisi: C.nuit as string,
  /** Barre du haut et liseré. */ barre: C.nuit as string,
  /** Carte dessinée par l'app. */ mer: '#0F4861', terre: '#357E88', cote: '#F4D06F',
};
export type Palette = typeof JOUR;
const SOMBRE: Palette = {
  fond: '#0B3142', carte: '#103D50', encre: '#E9EFEA', titre: C.clair, bord: '#6F98A6', trait: '#2B5B6D', efface: '#9DB9C1',
  plein: C.jaune, surPlein: C.nuit, choisi: C.jaune, barre: '#08283A', mer: '#08283B', terre: '#194050', cote: '#D2AE50',
};
const PHOTO: Palette = { ...JOUR, encre: C.blanc, titre: C.clair, bord: C.blanc, choisi: C.jaune };
/** Styles qui dépendent des couleurs : préparés une fois par palette. */
export function themed<V>(make: (P: Palette, T: typeof T_NUIT) => V): () => V {
  const kept = new Map<Palette, V>();
  return () => { const { P, T } = useLook(); if (!kept.has(P)) kept.set(P, make(P, T)); return kept.get(P)!; };
}
const cadres = (P: Palette) => StyleSheet.create({
  rangee: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: P.trait, gap: 4 },
  papier: { backgroundColor: P.carte, padding: 20, gap: 12, borderWidth: 1, borderColor: P.trait, borderRadius: 14 },
  champ: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: P.bord, borderRadius: 14, backgroundColor: P.carte, fontFamily: F.texte, fontSize: 18, color: P === SOMBRE ? P.encre : C.nuit },
});
const LOOKS = {
  jour: { sombre: false, P: JOUR, T: styles(C.nuit, C.doux, C.nuit, C.alerte), L: cadres(JOUR) },
  sombre: { sombre: true, P: SOMBRE, T: styles(SOMBRE.encre, '#AFC7CC', C.clair, '#FFB4A5'), L: cadres(SOMBRE) },
  photo: { sombre: false, P: PHOTO, T: T_NUIT, L: cadres(PHOTO) },
};
/** Papiers de la lettre : leurs couleurs et leur écriture ne changent pas la nuit. « Feuille » suit le mode du téléphone. */
const papier = (k: keyof typeof PAPER_COLORS | 'sable', main: typeof ECRIT) => {
  const { fond, encre, doux, trait } = k === 'sable' ? SABLE : PAPER_COLORS[k], sombre = k === 'nuit';
  const P: Palette = { ...(sombre ? SOMBRE : JOUR), fond, encre, titre: encre, trait, ...(sombre ? {} : { bord: encre, choisi: encre }), ...(k === 'affiche' ? { plein: encre, surPlein: fond } : {}) }, T = styles(encre, doux, encre, sombre ? '#FFB4A5' : C.alerte, main), L = cadres(P);
  // L'affiche s'écrit en grandes capitales, plus serrées.
  const caps = { fontFamily: 'ArchivoExpanded-Black', textTransform: 'uppercase', letterSpacing: -0.6 } as const;
  return { sombre, P, L: { ...L, papier: { ...L.papier, backgroundColor: fond } }, T: k !== 'affiche' ? T : { ...T, titreEcrit: { ...T.titreEcrit, ...caps, fontSize: 23, lineHeight: 24 }, lettre: { ...T.lettre, ...caps, fontSize: 18, lineHeight: 23 }, signature: { ...T.signature, ...caps, fontSize: 16, lineHeight: 20 }, phrase: { ...T.phrase, ...caps, fontSize: 24, lineHeight: 27 } } };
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

// ---------- L'océan et la feuille ----------

type Ocean = 'atlantique' | 'pacifique';
/** Les deux océans, dessinés comme « Notre Carte ». Leurs noms suivent la langue. */
const OCEANS: Record<Ocean, ImageRequireSource> = LANG === 'en' ? { atlantique: require('../assets/images/atlantique-en.jpg'), pacifique: require('../assets/images/pacifique-en.jpg') }
  : { atlantique: require('../assets/images/atlantique.jpg'), pacifique: require('../assets/images/pacifique.jpg') };
/** Endroit du nom de l'océan sur son image, et proportions de celle-ci. */
const NOMS: Record<Ocean, [number, number]> = { atlantique: [0.478, 0.461], pacifique: [0.397, 0.497] }, FORME = 0.9;
/** L'océan derrière la feuille, son nom au milieu de la partie visible, de `from` à `to`. */
export function Mer({ ocean = 'atlantique', from = 0, to }: { ocean?: Ocean; from?: number; to: number }) {
  const { sombre } = useLook(), { width } = useWindowDimensions(), w = Math.max(780, width * 1.9), h = w / FORME, [x, y] = NOMS[ocean], put = (at: number, size: number, room: number) => Math.min(0, Math.max(room - size, at));
  return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: Math.max(to + 40, 420), maxHeight: '100%', overflow: 'hidden', backgroundColor: sombre ? '#041A28' : C.profond }}>
    <Image accessible={false} source={OCEANS[ocean]} fadeDuration={0} style={{ position: 'absolute', opacity: sombre ? 0.7 : 1, width: w, height: h, left: put(width / 2 - x * w, w, width), top: put((from + to) / 2 - y * h, h, to) }} />
  </View>;
}
/** Hauteur d'océan au-dessus de la feuille : sur un onglet, et sous la barre d'une page ouverte par-dessus. */
export const HAUT = { onglet: 138, page: 84 };
export const COINS = { borderTopLeftRadius: 24, borderTopRightRadius: 24 } as const;
/** Liseré jaune et bleu des cartes marines. */
export function Lisere() {
  const { P } = useLook(), { width } = useWindowDimensions();
  return <View pointerEvents="none" style={{ height: 8, flexDirection: 'row', overflow: 'hidden', borderTopWidth: 1, borderBottomWidth: 1, borderColor: P.plein, backgroundColor: P.barre }}>
    {Array.from({ length: Math.ceil(width / 80) }, (_, i) => <View key={i} style={{ width: 40, marginRight: 40, backgroundColor: P.plein }} />)}
  </View>;
}

/** Page défilante : l'océan en haut, la feuille blanche posée dessus. `top` : page d'un onglet, sans barre au-dessus. `head` : posé sur l'océan. */
export function Page({ children, top = false, plus = 0, head, ocean }: { plus?: number; children: ReactNode; top?: boolean; head?: ReactNode; ocean?: Ocean }) {
  const { P } = useLook();
  const inset = useSafeAreaInsets(), from = top ? inset.top : 0, sea = (top ? HAUT.onglet : HAUT.page) + plus;
  return (
    <View style={{ flex: 1, backgroundColor: P.fond }}>
      <Mer ocean={ocean} from={from} to={from + sea} />
      {/* La feuille s'arrête sous l'heure et la batterie, toujours sur l'océan. */}
      <ScrollView style={{ flex: 1, marginTop: from }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ flexGrow: 1 }}>
        {head ? <SurNuit.Provider value><View style={{ minHeight: sea, padding: 20, gap: 6 }}>{head}</View></SurNuit.Provider> : <View style={{ height: sea }} />}
        <View style={[S.page, COINS, { flexGrow: 1, paddingTop: 24, backgroundColor: P.fond, paddingBottom: (top ? 0 : inset.bottom) + 40 }]}>{children}</View>
      </ScrollView>
    </View>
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
      style={({ pressed }) => [B.base, big && B.grand, small && B.petit, { borderColor: full ? fill : P.encre, backgroundColor: full ? fill : 'transparent' }, pressed && { opacity: 0.75 }, off && { opacity: 0.6 }]}>
      <Text style={[B.texte, small && { fontSize: 17 }, { color: ink }]}>{label}</Text>
      {busy ? <ActivityIndicator size="small" color={ink} /> : null}
    </Pressable>
  );
}
const B = StyleSheet.create({
  base: { minHeight: 48, paddingHorizontal: 20, paddingVertical: 9, borderWidth: 1, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  grand: { minHeight: 52, borderRadius: 26, paddingHorizontal: 26 },
  petit: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: 8 },
  texte: { fontFamily: F.texte, fontSize: 18, textAlign: 'center', flexShrink: 1 },
});

/** Icône tracée d'un trait, la même que sur le site. */
export function Icone({ name, color, size = 24 }: { name: keyof typeof ICONS; color?: string; size?: number }) {
  const { P } = useLook();
  const { path, ring } = ICONS[name];
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? P.encre} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><Path d={path} />{ring ? <Circle cx={12} cy={ring[0]} r={ring[1]} /> : null}</Svg>;
}
/** Bouton rond, sans autre texte que celui lu à voix haute. */
export function Rond({ name, label, onPress, kind = 'papier' }: { name: keyof typeof ICONS; label: string; onPress: () => unknown; /** `papier` : posé sur la carte. */ kind?: 'papier' | 'contour' | 'nu' | 'nu-clair' }) {
  const { P } = useLook();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void onPress()} hitSlop={4}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'papier' ? P.fond : 'transparent', borderWidth: kind === 'contour' ? 1 : 0, borderColor: P.encre, opacity: pressed ? 0.7 : 1 })}>
      <Icone name={name} color={kind === 'nu-clair' ? C.blanc : P.encre} />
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
      <TextInput accessibilityLabel={label} placeholderTextColor={P.efface} style={[L.champ, more.multiline ? { minHeight: 84, textAlignVertical: 'top' } : null, ecrit && { fontFamily: ECRIT.texte, fontSize: 19 }, style]} {...more} />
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
            style={[S.ligne, { padding: on ? 13 : 14, borderWidth: on ? 2 : 1, borderRadius: 14, borderColor: on ? P.choisi : P.trait, backgroundColor: P === PHOTO ? 'transparent' : P.carte }]}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? P.choisi : P.encre }} />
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
      <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', borderColor: on ? P.choisi : P.encre, backgroundColor: on ? P.choisi : 'transparent' }}>
        {on ? <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M2 7.5l3.5 3.5L12 3.5" stroke={P.fond} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg> : null}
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
  return <View style={[L.papier, !flat && { marginBottom: 8, borderBottomWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }, style]}>{children}{flat ? null : <View pointerEvents="none" style={{ position: 'absolute', left: -1, right: -1, bottom: -8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, overflow: 'hidden' }}><Curl width="100%" height={17} /></View>}</View>;
}
/** Bord de la feuille qui commence à se rouler. */
export function Curl({ width, height, back = false }: { width: number | `${number}%`; height: number; /** Dos de la lettre, jaune comme la feuille roulée dans la bouteille. */ back?: boolean }) {
  const { sombre, L } = useLook(), paper = useContext(SurPapier), own = L.papier.backgroundColor;
  const [light, mid, low, dark] = back ? ['#F6DC8E', '#ECC55C', '#C79A3A', '#8E6A22'] : paper === 'affiche' ? ['#F6DC8E', '#ECC55C', '#C79A3A', '#8E6A22'] : paper === 'sable' ? ['#F6E6C0', '#E9D09A', '#BF9C5E', '#8F7040'] : paper !== 'feuille' ? [own, sombre ? '#0B384A' : '#E3EEF1', sombre ? '#0F4154' : '#B9C4C6', sombre ? '#1F5A70' : '#8B999D'] : sombre ? ['#103D50', '#0E3647', '#082735', '#061C27'] : ['#fff', '#F3F1EA', '#D5DCD6', '#A9B8B8'], id = back ? 'dos' : 'pli';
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
