import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { Point } from '../../core/geo.ts';
import { callGlobe, readGlobe, type GlobePin, type GlobeState } from '../../core/globe.ts';
import { SITE } from './api';
import { C, T_NUIT } from './ui';
import { tr } from '../../core/langue.ts';

/** Sans signe de vie de la page au bout de ce temps, la carte à plat revient. */
const PATIENCE = 25_000;

type Props = { markers: GlobePin[]; trace?: GlobeState['trace']; sight: GlobeState['sight']; onPin?: (id: string) => void; onStack?: (ids: string[]) => void; onPoint?: (p: Point) => void; onSight: (s: GlobeState['sight']) => void; onFail: () => void };

/** Vue 3D de Google, dessinée par la page /globe du site dans un écran de l'app. Les bouteilles viennent de l'app. */
export function Globe({ markers, trace, sight, onPin, onStack, onPoint, onSight, onFail }: Props) {
  const web = useRef<WebView<object>>(null), [ready, setReady] = useState(false), [shown, setShown] = useState(false);
  const start = useRef(sight), sent = useRef(''), fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => { if (shown) return; const t = setTimeout(() => fail.current(), PATIENCE); return () => clearTimeout(t); }, [shown]);
  useEffect(() => {
    const call = callGlobe({ markers, trace, sight: start.current });
    if (!ready || call === sent.current) return;
    sent.current = call;
    web.current?.injectJavaScript(call);
  }, [ready, markers, trace]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.profond }]}>
      <WebView<object> ref={web} source={{ uri: `${SITE}/globe` }} style={{ flex: 1, backgroundColor: C.profond }} bounces={false} scrollEnabled={false} overScrollMode="never" setSupportMultipleWindows={false}
        // Rien d'autre que cette page ne s'ouvre ici, à part les cadres qu'elle contient.
        onShouldStartLoadWithRequest={(r) => r.isTopFrame === false || r.url.startsWith(`${SITE}/`)}
        onError={() => fail.current()} onHttpError={(e) => { if (e.nativeEvent.url.startsWith(`${SITE}/globe`)) fail.current(); }} onContentProcessDidTerminate={() => fail.current()} onRenderProcessGone={() => fail.current()}
        onMessage={(e) => {
          const m = readGlobe(e.nativeEvent.data);
          if (m?.t === 'pret') setReady(true);
          else if (m?.t === 'affiche') setShown(true);
          else if (m?.t === 'echec') fail.current();
          else if (m?.t === 'bouteille') onPin?.(m.id);
          else if (m?.t === 'groupe') onStack?.(m.ids);
          else if (m?.t === 'point') onPoint?.(m.p);
          else if (m?.t === 'lieu') onSight({ p: m.p, km: m.km });
        }} />
      {shown ? null : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 12 }]}><ActivityIndicator color={C.jaune} /><Text style={T_NUIT.p}>{tr('La vue 3D se charge…')}</Text></View>}
    </View>
  );
}
