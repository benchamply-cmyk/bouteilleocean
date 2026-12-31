// La bouteille qui se casse, jouée une seule fois, quand on la trouve : l'écran se trouble, le film passe, le message apparaît dessous. Le film est dans l'app : il marche sans réseau.
import { BlurView } from 'expo-blur';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OPENING } from '../../core/ouverture.ts';
import FILM from '../../web/public/films/ouverture.mp4';
import { T_NUIT } from './ui';
import { tr } from '../../core/langue.ts';

// Les couleurs du bord et de la dernière image du film, pas celles de l'app : le passage de l'un à l'autre ne se voit pas.
const Blur = Animated.createAnimatedComponent(BlurView);

/** `onFull` : la feuille couvre l'écran, le message peut se mettre en place dessous. Toujours appelé, une fois, avant `onDone`, même si le film manque ou si on le passe. */
export function Ouverture({ onFull, onDone }: { onFull: () => void; onDone: () => void }) {
  const inset = useSafeAreaInsets(), call = useRef({ onFull, onDone });
  call.current = { onFull, onDone };
  const [blur, film, sheet, all] = useRef([0, 0, 0, 1].map((v) => new Animated.Value(v))).current;
  const [playing, setPlaying] = useState(false), full = useRef(false), ended = useRef(false);
  const player = useVideoPlayer(FILM, (p) => { p.muted = true; p.loop = false; p.audioMixingMode = 'mixWithOthers'; });

  const show = () => { if (!full.current) { full.current = true; call.current.onFull(); } };
  const finish = useRef(() => {
    if (ended.current) return;
    ended.current = true;
    show();
    // Une image de répit : le message se dessine avant que la feuille ne s'efface.
    requestAnimationFrame(() => Animated.timing(all, { toValue: 0, duration: OPENING.fade, useNativeDriver: true }).start(() => call.current.onDone()));
  }).current;

  useEffect(() => {
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((calm) => {
      if (!live) return;
      if (calm) { Animated.timing(sheet, { toValue: 1, duration: OPENING.fade, useNativeDriver: true }).start(finish); return; }
      Animated.timing(blur, { toValue: 70, duration: OPENING.blur, useNativeDriver: false }).start();
      timers.push(setTimeout(() => player.play(), OPENING.blur), setTimeout(() => { if (!started.current) finish(); }, OPENING.blur + OPENING.patience));
    });
    return () => { live = false; timers.forEach(clearTimeout); };
  }, [player, blur, sheet, finish]);

  const started = useRef(false);
  useEventListener(player, 'playingChange', ({ isPlaying }) => { if (isPlaying && !started.current) { started.current = true; setPlaying(true); } });
  useEventListener(player, 'statusChange', ({ status }) => { if (status === 'error') finish(); });
  useEffect(() => {
    if (!playing) return;
    Animated.timing(film, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    const a = setTimeout(() => { Animated.timing(sheet, { toValue: 1, duration: 200, useNativeDriver: true }).start(); show(); }, OPENING.full), b = setTimeout(finish, OPENING.film);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [playing, film, sheet, finish]);

  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={finish}>
      <Animated.View style={{ flex: 1, opacity: all }}>
        <Blur intensity={blur} tint="dark" style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#063A4F', opacity: film }]}>
          <VideoView player={player} nativeControls={false} surfaceType="textureView" contentFit="cover" allowsPictureInPicture={false} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFD447', opacity: sheet }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Passer')} onPress={finish} style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: inset.bottom + 18 }]}>
          <Text style={T_NUIT.doux}>{tr('Passer')}</Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}
