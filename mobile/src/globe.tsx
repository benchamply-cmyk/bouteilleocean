import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { Point } from '../../core/geo.ts';
import { callGlobe, readGlobe, type GlobePin, type GlobeState } from '../../core/globe.ts';
import { SITE } from './api';
import { C, T_NUIT } from './ui';
import { tr } from '../../core/langue.ts';

/** Sans signe de vie de la page au bout de ce temps, la carte dessinée reste seule. */
const PATIENCE = 25_000;

type Props = { markers: GlobePin[]; trace?: GlobeState['trace']; dots?: GlobeState['dots']; user?: Point | null; fly?: GlobeState['fly']; /** Endroit regardé au moment où la page est prête. */ sight: () => GlobeState['sight']; /** Bas du globe, en points : la mention de Google doit rester visible au-dessus du volet. */ low?: number; /** Première image complète : le globe peut remplacer la carte. */ onShown: () => void; onPin?: (id: string) => void; onStack?: (ids: string[]) => void; onPoint?: (p: Point) => void; onSight: (s: GlobeState['sight']) => void; onFail: () => void };

/** Globe 3D de Google, dessiné par la page /globe du site dans un écran de l'app. Les bouteilles viennent de l'app. Il se prépare sous la carte dessinée, qui reste en main d'ici là. */
export function Globe({ markers, trace, dots, user, fly, sight, low = 14, onShown, onPin, onStack, onPoint, onSight, onFail }: Props) {
  const web = useRef<WebView<object>>(null), [ready, setReady] = useState(false), [shown, setShown] = useState(false);
  const start = useRef<GlobeState['sight'] | null>(null), sent = useRef(''), fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => { if (shown) return; const t = setTimeout(() => fail.current(), PATIENCE); return () => clearTimeout(t); }, [shown]);
  useEffect(() => {
    if (!ready) return;
    const call = callGlobe({ markers, trace, dots, user, fly, sight: (start.current ??= sight()) });
    if (call === sent.current) return;
    sent.current = call;
    web.current?.injectJavaScript(call);
  }, [ready, markers, trace, dots, user, fly]);
  return (
    <View pointerEvents={shown ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { bottom: low - 14 }]}>
      <WebView<object> ref={web} source={{ uri: `${SITE}/globe` }} style={{ flex: 1, backgroundColor: C.profond }} containerStyle={{ opacity: shown ? 1 : 0.01 }} bounces={false} scrollEnabled={false} overScrollMode="never" setSupportMultipleWindows={false}
        // Rien d'autre que cette page ne s'ouvre ici, à part les cadres qu'elle contient.
        onShouldStartLoadWithRequest={(r) => r.isTopFrame === false || r.url.startsWith(`${SITE}/`)}
        onError={() => fail.current()} onHttpError={(e) => { if (e.nativeEvent.url.startsWith(`${SITE}/globe`)) fail.current(); }} onContentProcessDidTerminate={() => fail.current()} onRenderProcessGone={() => fail.current()}
        onMessage={(e) => {
          const m = readGlobe(e.nativeEvent.data);
          if (m?.t === 'pret') setReady(true);
          else if (m?.t === 'affiche') { setShown(true); onShown(); }
          else if (m?.t === 'echec') fail.current();
          else if (m?.t === 'bouteille') onPin?.(m.id);
          else if (m?.t === 'groupe') onStack?.(m.ids);
          else if (m?.t === 'point') onPoint?.(m.p);
          else if (m?.t === 'lieu') onSight({ p: m.p, km: m.km });
        }} />
      {shown ? null : <View style={{ position: 'absolute', left: 14, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 44, borderRadius: 22, backgroundColor: C.nuit }}><ActivityIndicator color={C.jaune} /><Text style={T_NUIT.p}>{tr('Le globe 3D se charge…')}</Text></View>}
    </View>
  );
}
