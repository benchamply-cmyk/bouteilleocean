import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { Point } from '../../core/geo.ts';
import { callGlobe, giveFile, readGlobe, type GlobePin, type GlobeState } from '../../core/globe.ts';
import { LANG, tr } from '../../core/langue.ts';
import page from '../assets/carte.html';
import cotes from '../../web/public/cotes.txt';
import cotesPres from '../../web/public/monde/cotes-pres.txt';
import lacs from '../../web/public/monde/lacs.txt';
import relief from '../../web/public/monde/relief.bin';
import reliefLoin from '../../web/public/monde/relief-loin.bin';
import italique from '../../web/public/polices/im-fell-400-italique.woff2';
import capitales from '../../web/public/polices/im-fell-sc-400.woff2';
import alegreya from '../../web/public/polices/alegreya-sans-700.woff2';

/** Fichiers de la carte, tous dans l'app. Leur nom est celui du site. */
const FILES: Record<string, number> = {
  'cotes.txt': cotes, 'monde/cotes-pres.txt': cotesPres, 'monde/lacs.txt': lacs, 'monde/relief.bin': relief, 'monde/relief-loin.bin': reliefLoin,
  'polices/im-fell-400-italique.woff2': italique, 'polices/im-fell-sc-400.woff2': capitales, 'polices/alegreya-sans-700.woff2': alegreya,
  'images/repere.png': require('../../web/public/images/repere.png') as number, 'images/repere-ouvert.png': require('../../web/public/images/repere-ouvert.png') as number,
};
const fileOf = async (asset: number) => new File((await Asset.fromModule(asset).downloadAsync()).localUri!);
let html: Promise<string> | null = null;
const loadPage = () => (html ??= fileOf(page).then((f) => f.text()).then((t) => t.replace("window.BO_LANGUE='fr'", `window.BO_LANGUE='${LANG}'`)).catch((e) => { html = null; throw e; }));

/** Sans carte au bout de ce temps, celle du téléphone prend sa place. */
const PATIENCE = 12_000;

type Props = Pick<GlobeState, 'markers' | 'trace' | 'dots' | 'user' | 'fly' | 'pad' | 'dark'> & { /** Endroit montré à l'ouverture. */ sight: GlobeState['sight']; onPin?: (id: string) => void; onStack?: (ids: string[]) => void; onPoint: (p: Point) => void; /** La personne a déplacé la carte. */ onSight: (s: GlobeState['sight']) => void; onFail: () => void; /** La carte est affichée. */ onShown?: () => void };

/** « Notre Carte » : relief, courants et noms, dessinés dans l'app par la même page que sur le site. Aucun réseau n'est nécessaire. */
export function Atlas({ markers, trace, dots, user, fly, pad, dark, sight, onPin, onStack, onPoint, onSight, onFail, onShown }: Props) {
  const web = useRef<WebView<object>>(null), [text, setText] = useState(''), [ready, setReady] = useState(false), [shown, setShown] = useState(false), [life, setLife] = useState(0);
  const start = useRef(sight), here = useRef(sight), sent = useRef(''), fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => { let live = true; loadPage().then((t) => { if (live) setText(t); }, () => fail.current()); return () => { live = false; }; }, []);
  useEffect(() => { if (shown) return; const t = setTimeout(() => fail.current(), PATIENCE); return () => clearTimeout(t); }, [shown, life]);
  useEffect(() => { if (fly) here.current = { p: fly.p, km: fly.km }; }, [fly]);
  useEffect(() => {
    if (!ready) return;
    const call = callGlobe({ markers: markers as GlobePin[], trace, dots, user, fly, pad, dark, sight: start.current });
    if (call === sent.current) return;
    sent.current = call;
    web.current?.injectJavaScript(call);
  }, [ready, markers, trace, dots, user, fly, pad?.top, pad?.bottom, dark]);
  // Le téléphone ferme parfois un écran web resté longtemps en arrière-plan : la carte repart où elle était.
  const again = () => { if (life > 2) return fail.current(); start.current = here.current; sent.current = ''; setReady(false); setShown(false); setLife(life + 1); };
  const give = async (name: string) => { for (const part of giveFile(name, await (await fileOf(FILES[name])).base64())) web.current?.injectJavaScript(part); };
  return (
    <View accessibilityLabel={tr('Carte du monde et ses bouteilles.')} style={[StyleSheet.absoluteFill, { backgroundColor: dark ? '#041A28' : '#0A3F5A' }]}>
      {text ? <WebView<object> key={life} ref={web} source={{ html: text }} style={{ flex: 1, backgroundColor: 'transparent' }} containerStyle={{ opacity: shown ? 1 : 0.01 }} bounces={false} scrollEnabled={false} overScrollMode="never" setSupportMultipleWindows={false} nestedScrollEnabled textZoom={100}
        // Cette page n'en ouvre aucune autre.
        onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith('data:')}
        onError={() => fail.current()} onContentProcessDidTerminate={again} onRenderProcessGone={again}
        onMessage={(e) => {
          const m = readGlobe(e.nativeEvent.data);
          if (m?.t === 'fichier') { if (m.name in FILES) give(m.name).catch(() => { if (!shown) fail.current(); }); }
          else if (m?.t === 'pret') setReady(true);
          else if (m?.t === 'affiche') { setShown(true); onShown?.(); }
          else if (m?.t === 'echec') fail.current();
          else if (m?.t === 'bouteille') onPin?.(m.id);
          else if (m?.t === 'groupe') onStack?.(m.ids);
          else if (m?.t === 'point') onPoint(m.p);
          else if (m?.t === 'lieu') { here.current = { p: m.p, km: m.km }; onSight(here.current); }
        }} /> : null}
    </View>
  );
}
