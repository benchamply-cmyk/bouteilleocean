// Personnaliser sa bouteille, dans l'app : papier de la lettre, mouvement de son texte et phrase à découvrir.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from 'react-native';
import { aloud, arrivals, BYS, MOTIONS, PAPERS, PHRASE_MAX, PHRASE_START, progress, sample, unveil, unveilFor, type Bit } from '../../core/papier.ts';
import { HINT_M } from '../../core/recap.ts';
import { tr } from '../../core/langue.ts';
import type { Draft, Motion, Phrase, PublicBottle } from '../../core/types.ts';
import type { Fix } from './position';
import { Field, Link, metres, Options, Paper, S, useLook } from './ui';

/** Texte d'un membre, qui arrive selon son mouvement, après `wait` millisecondes. Tout de suite entier si la personne a demandé moins de mouvement. */
export function TexteAnime({ text, motion = 'pose', wait = 0 }: { text: string; motion?: Motion; wait?: number }) {
  const { T } = useLook();
  const [moves, setMoves] = useState<boolean | null>(motion === 'pose' ? false : null);
  useEffect(() => {
    if (motion === 'pose') return;
    let timer: ReturnType<typeof setTimeout> | undefined, live = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((calm) => { if (!live) return; if (calm) setMoves(false); else timer = setTimeout(() => setMoves(true), wait); });
    return () => { live = false; clearTimeout(timer); };
  }, [motion, wait]);
  if (moves && motion === 'mots') return <Mots text={text} />;
  if (moves && motion === 'maree') return <Maree text={text} done={() => setMoves(false)} />;
  return <Text selectable style={[T.lettre, moves === null && { opacity: 0 }]}>{text}</Text>;
}

/** Les mots à venir sont déjà à leur place, transparents : rien ne bouge pendant que le texte s'écrit. */
function Mots({ text }: { text: string }) {
  const { T } = useLook();
  const words = useMemo(() => arrivals(text, 'mots'), [text]), [n, setN] = useState(0);
  useEffect(() => {
    const start = Date.now(), timer = setInterval(() => {
      const at = Date.now() - start, next = words.findIndex((w) => w.at > at);
      setN(next < 0 ? words.length : next);
      if (next < 0) clearInterval(timer);
    }, 50);
    return () => clearInterval(timer);
  }, [words]);
  const cut = words.slice(0, n).reduce((sum, w) => sum + w.text.length, 0);
  return <Text selectable accessibilityLabel={text} style={T.lettre}>{text.slice(0, cut)}<Text style={{ color: 'transparent' }}>{text.slice(cut)}</Text></Text>;
}

/** Au-delà, les paragraphes montent d'un bloc : des centaines de mots animés un par un ralentiraient le téléphone. */
const WORDS_MAX = 160;
function Maree({ text, done }: { text: string; done: () => void }) {
  const { T } = useLook();
  const time = useRef(new Animated.Value(0)).current, end = useRef(done);
  end.current = done;
  const { lines, total } = useMemo(() => {
    const byWord = arrivals(text, 'maree').length <= WORDS_MAX;
    let i = 0;
    const rows = text.split('\n').map((line) => (byWord ? line.match(/\S+\s*/g) ?? [' '] : [line || ' ']).map((t) => ({ text: t, i: i++ })));
    return { total: i, lines: rows };
  }, [text]);
  const wave = 1100, step = Math.min(60, 5000 / total), all = wave + step * total;
  useEffect(() => {
    const run = Animated.timing(time, { toValue: 1, duration: all, easing: Easing.linear, useNativeDriver: true });
    run.start(({ finished }) => { if (finished) end.current(); });
    return () => run.stop();
  }, [time, all]);
  return (
    <View accessible accessibilityLabel={text}>
      {lines.map((words, l) => <View key={l} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {words.map((w) => {
          const from = (w.i * step) / all, at = (q: number) => from + (q * wave) / all, inputRange = [0, at(0) + 0.0001, at(0.55) + 0.0002, Math.min(1, at(1)) + 0.0003];
          return <Animated.Text key={w.i} style={[T.lettre, { opacity: time.interpolate({ inputRange, outputRange: [0, 0, 1, 1], extrapolate: 'clamp' }), transform: [
            { translateY: time.interpolate({ inputRange, outputRange: [60, 60, -9, 0], extrapolate: 'clamp' }) }, { rotate: time.interpolate({ inputRange, outputRange: ['7deg', '7deg', '-3deg', '0deg'], extrapolate: 'clamp' }) }] }]}>{w.text}</Animated.Text>;
        })}
      </View>)}
    </View>
  );
}

/** Phrase, ses lettres cachées dessinées floues avec de fausses lettres. */
function Floue({ bits }: { bits: Bit[] }) {
  const { P, T } = useLook();
  return <Text accessibilityLabel={aloud(bits)} style={T.phrase}>{bits.map((b, i) => <Text key={i} style={b.shown ? null : { color: 'transparent', textShadowColor: P.encre, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 12 }}>{b.text}</Text>)}</Text>;
}

/** Phrase d'une bouteille à trouver. Elle est déjà sur le téléphone avec la carte : elle se dévoile en marchant, même sans réseau. */
export function PhraseFloue({ b, phrase, me }: { b: PublicBottle; phrase: Phrase; me: Fix | null }) {
  const { T } = useLook();
  const u = unveilFor(b, phrase, me);
  return <View style={{ gap: 6 }}><Text accessibilityRole="header" style={T.h2}>{tr('Phrase à découvrir')}</Text><Floue bits={u.bits} /><Text accessibilityLiveRegion="polite" style={T.doux}>{progress(phrase, u)}</Text></View>;
}

/** Choix du papier et du mouvement, avec un aperçu qui se rejoue à chaque appui. */
export function Papiers({ d, put }: { d: Draft; put: (more: Partial<Draft>) => void }) {
  const { P, T } = useLook();
  const [on, setOn] = useState(false), [turn, setTurn] = useState(0);
  const pick = (more: Partial<Draft>) => { put(more); setTurn((n) => n + 1); };
  if (!on) return <Link label={tr('Choisir le papier et le mouvement')} onPress={() => setOn(true)} />;
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Papier')}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {PAPERS.map(([v, label, hint]) => <Pressable key={v} accessibilityRole="radio" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ checked: d.paper === v }} onPress={() => pick({ paper: v })}
          style={{ flexGrow: 1, flexBasis: '45%', borderWidth: 2, borderRadius: 18, padding: 2, borderColor: d.paper === v ? P.choisi : 'transparent' }}>
          <Paper flat paper={v} style={{ padding: 14, minHeight: 64, justifyContent: 'center' }}><Nom text={label} /></Paper>
        </Pressable>)}
      </View>
      <Text style={T.label}>{tr('Mouvement du texte à l\'ouverture')}</Text>
      <Options value={d.motion} onPick={(motion) => pick({ motion })} list={MOTIONS} />
      <Text style={T.label}>{tr('À l\'ouverture, on verra')}</Text>
      <Paper paper={d.paper}><TexteAnime key={`${turn} ${d.motion}`} text={sample(d.body)} motion={d.motion} /></Paper>
      <Link label={tr('Revoir le mouvement')} onPress={() => setTurn((n) => n + 1)} />
    </View>
  );
}
const Nom = ({ text }: { text: string }) => { const { T } = useLook(); return <Text maxFontSizeMultiplier={1.4} style={T.lettre}>{text}</Text>; };

/** Écrire la phrase à découvrir. Vide, la bouteille n'en a pas. */
export function EcrirePhrase({ phrase, onChange }: { phrase: Phrase | null; onChange: (p: Phrase | null) => void }) {
  const { P, T } = useLook();
  // Les réglages restent quand le texte est effacé pour être réécrit.
  const [p, setP] = useState<Phrase>(phrase ?? PHRASE_START);
  const change = (more: Partial<Phrase>) => { const next = { ...p, ...more }; setP(next); onChange(next.text.trim() ? next : null); };
  return (
    <View style={S.bloc}>
      <Field ecrit label={tr('Une phrase floue, plus nette en approchant (facultatif)')} maxLength={PHRASE_MAX} placeholder={tr('Cherche le banc bleu')} value={p.text} onChangeText={(text) => change({ text })} />
      <Text style={T.doux}>{tr('C\'est un jeu, pas un secret : n\'y mets rien de confidentiel. Elle se lit en entier à l\'ouverture.')}</Text>
      {p.text.trim() ? <>
        <Text style={T.label}>{tr('Elle commence à se dévoiler')}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {HINT_M.map((m) => <Pressable key={m} accessibilityRole="radio" accessibilityState={{ checked: p.m === m }} accessibilityLabel={tr`À moins de ${metres(m)}`} onPress={() => change({ m })}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: p.m === m ? P.plein : P.encre, backgroundColor: p.m === m ? P.plein : undefined }}><Text style={[T.label, p.m === m && { color: P.surPlein }]}>{metres(m)}</Text></Pressable>)}
        </View>
        <Options value={p.by} onPick={(by) => change({ by })} list={BYS} />
        <Text style={T.label}>{tr('À mi-chemin, on lira')}</Text>
        <Floue bits={unveil({ ...p, text: p.text.trim() }, p.m / 2, 0).bits} />
      </> : null}
    </View>
  );
}
