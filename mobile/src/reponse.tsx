import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { trophyPath, trophyThing, type Trophy } from '../../core/partage.ts';
import type { Attached } from '../../core/types.ts';
import { randomUUID } from 'expo-crypto';
import { useNavigation } from '@react-navigation/native';
import { api, SITE } from './api';
import { session } from './stock';
import { dropFile, keepFile, shareImage, shrinkPhoto } from './fichiers';
import { keepWord, sendWord, words } from './passages';
import { Partager } from './partager';
import { unreachable } from './reseau';
import { Button, C, Field, S, Status, useLook, useSay } from './ui';
import { tr } from '../../core/langue.ts';

type To = { id: string; title: string; from: string; receipt: string; signed: boolean; /** Lien privé. Absent : la bouteille est sur la carte. */ path?: string };

/** Réponse à l'auteur, après l'ouverture. Une seule par bouteille, lue par lui seul. Sans réseau, elle attend sur le téléphone. */
export function Reponse(o: To) {
  const { P, T } = useLook();
  const [note, setNote] = useState(''), [who, setWho] = useState(''), [photo, setPhoto] = useState<Attached | null>(null), [done, setDone] = useState<'' | 'fait' | 'attente'>(() => (words().some((w) => w.id === o.id) ? 'attente' : o.signed ? 'fait' : ''));
  const [say, , run] = useSay();
  if (done) return <Text style={T.doux}>{done === 'fait' ? tr('Tu as répondu. Ton mot est dans la bouteille.') : tr('Ton mot est gardé sur ce téléphone. Il partira au retour du réseau.')}</Text>;
  const pick = () => run(async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    const a = r.assets?.[0];
    if (!a) return;
    const kept = await keepFile('photo', await shrinkPhoto(a.uri, a.width, a.height));
    if (photo) dropFile(photo);
    setPhoto(kept);
  });
  const send = () => run(async () => {
    if (!note.trim() && !who.trim()) throw new Error(tr('Écris un mot ou ton prénom.'));
    const w = { id: o.id, title: o.title, receipt: o.receipt, note, name: who, photo, path: o.path };
    try { await sendWord(w); setDone('fait'); } catch (e) {
      if (!unreachable(e)) throw e;
      keepWord(w);
      setDone('attente');
    }
  });
  return (
    <View style={[S.bloc, { gap: 14, paddingTop: 18, borderTopWidth: 1, borderTopColor: P.trait }]}>
      <View><Text accessibilityRole="header" style={T.h2}>{o.from ? tr`Réponds à ${o.from}` : tr('Réponds à l\'auteur')}</Text><Text style={T.doux}>{tr('Seule la personne qui a écrit la bouteille le lira.')}</Text></View>
      <Field ecrit label={tr("Ton mot")} multiline maxLength={280} value={note} onChangeText={setNote} />
      <Field ecrit label={tr("Ton prénom")} maxLength={60} textContentType="givenName" value={who} onChangeText={setWho} />
      <Status say={say} />
      <View style={S.actions}><Button kind="contour" label={photo ? tr('Changer la photo') : tr('Joindre une photo')} onPress={pick} /><Button label={tr("Envoyer ma réponse")} onPress={send} /></View>
      {photo ? <Text style={T.doux}>{tr('Une photo est jointe.')}</Text> : null}
    </View>
  );
}

/** Image de la trouvaille, dessinée par la page /trouvaille du site. Elle montre seulement ce que la carte montre déjà. Android ne partage pas une image ainsi : la page s'ouvre dans le navigateur. */
export function Trouvaille({ t }: { t: Trophy }) {
  const { T } = useLook();
  const [on, setOn] = useState(false), [image, setImage] = useState(''), [say, setSay, run] = useSay();
  const uri = `${SITE}${trophyPath(t)}`, failed = () => { setOn(false); setSay({ text: tr('L\'image ne se prépare pas. Réessaie avec du réseau.'), bad: true }); };
  const share = () => run(async () => { await shareImage('bouteille-ocean.png', image); });
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{t.letter ? tr('Dis-le au monde') : tr('Montre que tu l\'as trouvée')}</Text>
      <Text style={T.p}>{tr('Une image à publier ou à envoyer, sans rien dévoiler du message.')}</Text>
      {on ? <View style={{ width: '100%', maxWidth: 420, aspectRatio: 1080 / 1350, backgroundColor: C.profond }}>
        <WebView source={{ uri }} style={{ flex: 1, backgroundColor: C.profond }} bounces={false} scrollEnabled={false} onShouldStartLoadWithRequest={(r) => r.url.startsWith(`${SITE}/`)}
          onError={failed} onHttpError={failed} onMessage={(e) => { const d = e.nativeEvent.data; if (d.startsWith('data:image/png;base64,')) setImage(d.slice(22)); else failed(); }} />
      </View> : null}
      <Status say={say} />
      {on ? <Button disabled={!image} label={image ? tr('Partager l\'image') : tr('L\'image se prépare…')} onPress={share} />
        : <Button label={tr('Montrer ma trouvaille')} onPress={() => { setSay(null); if (Platform.OS === 'ios') setOn(true); else void run(() => Linking.openURL(uri)); }} />}
      <Partager thing={trophyThing(t)} kind="contour" label={tr('Partager un lien')} />
    </View>
  );
}

/** L'auteur l'a permis : qui trouve sa bouteille la jette ailleurs, avec un mot de plus. */
export function FaireVoyager({ id, receipt }: { id: string; receipt: string }) {
  const { T } = useLook(), { navigate } = useNavigation(), [next] = useState(randomUUID), [say, , run] = useSay();
  const go = () => run(async () => { if (!session.get()) return navigate('connexion'); await api('POST', `/carte/${id}/relay`, { id: next, receipt }); navigate('brouillon', { id: next }); });
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Fais-la voyager')}</Text>
      <Text style={T.p}>{tr('Ajoute ton mot et jette-la ailleurs. Celle-ci reste ici.')}</Text>
      <Status say={say} />
      <Button label={tr('La jeter ailleurs')} onPress={go} />
    </View>
  );
}
