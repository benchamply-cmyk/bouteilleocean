import { useIsFocused } from '@react-navigation/native';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Image, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { POSE_RATIO } from '../../../core/affiche.ts';
import { LANG, tr } from '../../../core/langue.ts';
import page from '../../assets/globe.html';
import italique from '../../../web/public/polices/im-fell-400-italique.woff2';
import capitales from '../../../web/public/polices/im-fell-sc-400.woff2';
import { PICTURES, Titre } from '../affiche';
import { nav, type Tabs } from '../nav';
import { load, save, session } from '../stock';
import { Button, C, COINS, Link, S, SurNuit, T_NUIT, useLook } from '../ui';

const SEEN = 'accueil-vu';
export const welcomed = (): boolean => load(SEEN, false);

/** Les mêmes textes que la page d'accueil du site. */
const cherche = () => [
  [tr('Choisis'), tr('Chaque repère de la carte est une bouteille. Lis son aperçu.')],
  [tr('Vas-y'), tr('Suis l\'itinéraire. Parfois, des indices se dévoilent en approchant.')],
  [tr('Ouvre'), tr('Assez près, le message s\'ouvre sur ton téléphone. Laisse un mot à son auteur.')]];
const laisse = () => [
  [tr('Écris'), tr('Un mot, une photo, ta voix. Tu choisis ce qui se voit et ce qui reste caché.')],
  [tr('Jette'), tr('Ici, ou à l\'autre bout du monde. Montre l\'endroit exact, ou une zone à fouiller.')],
  [tr('Attends'), tr('Quelqu\'un passe, et la bouteille s\'ouvre. Tu sais combien de personnes l\'ont trouvée.')]];
const dedans = () => [
  [tr('Un mot'), tr('Quelques lignes, sur le papier de ton choix.')],
  [tr('Une photo ou une vidéo'), tr('Visible sur la carte, ou cachée jusqu\'à l\'ouverture.')],
  [tr('Ta voix'), tr('Un message enregistré, à écouter sur place.')],
  [tr('Des indices'), tr('Ils se dévoilent un par un, quand on approche.')],
  [tr('Une date'), tr('Elle peut s\'ouvrir plus tard, ou une seule fois.')]];
const aussi = () => [
  [tr('Envoyer à une personne'), tr('Ta bouteille reste hors de la carte. Seul ton lien l\'ouvre.')],
  [tr('Créer un parcours'), tr('Une bouteille en dévoile une autre, comme une chasse au trésor.')],
  [tr('Tenir ton carnet'), tr('Tes trouvailles, tes bouteilles jetées, les pays et les distances.')],
  [tr('Écrire sans réseau'), tr('Ta bouteille garde le lieu et l\'heure, et part à ton retour en ligne.')]];

const read = async (asset: number) => new File((await Asset.fromModule(asset).downloadAsync()).localUri!);
let html: Promise<string> | null = null;
const loadGlobe = () => (html ??= Promise.all([read(page).then((f) => f.text()), ...[require('../../../web/public/images/terre-petite.webp') as number, italique, capitales].map((a) => read(a).then((f) => f.base64()))])
  .then(([text, terre, lettres, petites]) => text.replace("BO_LANGUE='fr'", `BO_LANGUE='${LANG}'`).replace('BO_FICHIERS={}', () => `BO_FICHIERS=${JSON.stringify({ terre, italique: lettres, capitales: petites })}`)).catch((e) => { html = null; throw e; }));
/** Notre carte enroulée sur une sphère qui tourne, dessinée dans l'app, sans réseau. Tant qu'elle ne l'est pas, ou si elle ne peut pas l'être, l'océan reste bleu. */
function Globe({ size }: { size: number }) {
  const [text, setText] = useState('');
  useEffect(() => { let live = true; loadGlobe().then((t) => { if (live) setText(t); }, () => {}); return () => { live = false; }; }, []);
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: size, height: size }}>
    {text ? <WebView<object> source={{ html: text }} style={{ flex: 1, backgroundColor: 'transparent' }} scrollEnabled={false} bounces={false} setSupportMultipleWindows={false} onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith('data:')} /> : null}
  </View>;
}

function Etapes({ title, list, ranks = false }: { title: string; list: string[][]; ranks?: boolean }) {
  const { P, T } = useLook();
  return <View>
    <Text accessibilityRole="header" style={[T.h2, { marginBottom: 6 }]}>{title}</Text>
    {list.map(([name, text], i) => <View key={name} accessible style={[S.ligne, { alignItems: 'flex-start', paddingVertical: 12, borderTopWidth: 1, borderTopColor: P.trait }]}>
      {ranks ? <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: P.plein }}><Text allowFontScaling={false} style={[T.label, { color: P.surPlein }]}>{i + 1}</Text></View> : null}
      <View style={{ flex: 1 }}><Text style={T.nom}>{name}</Text><Text style={T.doux}>{text}</Text></View>
    </View>)}
  </View>;
}

/** Page d'accueil, montrée une seule fois, à la première ouverture, puis à la demande depuis les réglages. Un lien reçu s'ouvre par-dessus. */
export function Accueil({ done }: { done: (tab: keyof Tabs) => void }) {
  const { P } = useLook();
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), focused = useIsFocused();
  const leave = (tab: keyof Tabs) => { save(SEEN, true); done(tab); };
  // Le globe tient dans la place qui reste entre le titre et les boutons, sur un petit écran aussi.
  const globe = Math.min(width * 0.94, height * 0.42), bottle = globe * 0.52;
  return (
    <View style={{ flex: 1, backgroundColor: P.fond }}>
      {focused ? <StatusBar style="light" /> : null}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '50%', backgroundColor: C.nuit }} />
      <ScrollView style={{ marginTop: inset.top }} contentContainerStyle={{ flexGrow: 1 }}>
        <SurNuit.Provider value><View style={{ padding: 20, paddingBottom: 44, gap: 14, backgroundColor: C.nuit, minHeight: height - inset.top - 90 }}>
          <Titre text={tr('Écris\u00a0ici. On\u00a0te\u00a0lira là-bas.')} max={46} />
          <Text style={T_NUIT.fort}>{tr('La version moderne des messages en bouteille.')}</Text>
          <View style={{ flexGrow: 1, minHeight: globe, alignItems: 'center', justifyContent: 'center' }}>
            {focused ? <Globe size={globe} /> : null}
            <Image accessible={false} source={PICTURES.pose} fadeDuration={0} style={{ position: 'absolute', right: 6, bottom: 0, width: bottle * POSE_RATIO, height: bottle }} />
          </View>
          <Button big label={tr('Explorer la carte')} onPress={() => leave('carte')} />
          <Button big kind="contour" label={tr('Jeter une bouteille')} onPress={() => leave('ecrire')} />
          {session.get() ? null : <Link label={tr('J\'ai déjà un compte')} onPress={() => { leave('carnet'); nav.navigate('connexion'); }} />}
        </View></SurNuit.Provider>
        <View style={[COINS, { marginTop: -24, padding: 20, paddingTop: 26, paddingBottom: inset.bottom + 30, gap: 30, backgroundColor: P.fond }]}>
          <Etapes ranks title={tr('Tu cherches')} list={cherche()} />
          <Etapes ranks title={tr('Tu laisses')} list={laisse()} />
          <Etapes title={tr('Ce que tu peux mettre dedans')} list={dedans()} />
          <Etapes title={tr('Ce que tu peux faire ici')} list={aussi()} />
          <Button big label={tr('Explorer la carte')} onPress={() => leave('carte')} />
        </View>
      </ScrollView>
    </View>
  );
}
