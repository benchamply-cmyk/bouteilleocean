import { randomUUID } from 'expo-crypto';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Dimensions, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askCopy, coverPreview, firstOffer, lastChoice, STYLES, styleName, type Format, type Style, type What } from '../../core/garder.ts';
import { LANG, tr } from '../../core/langue.ts';
import { api } from './api';
import { waiting } from './envoi';
import { session, store } from './stock';
import { Button, Field, Link, Options, S, Status, SurNuit, useLook, useSay } from './ui';

/** Place que la question prend en bas de l'écran. */
const ROOM = 300;
/** « Garder une copie » : un bouton qui reste sur la page, et la question posée une fois après un jet ou une ouverture (`ask`). `end` : repère posé sous la lettre ; la question attend qu'elle soit lue, pour ne jamais la cacher. */
export function Garder({ what, ask = false, end }: { what: What; ask?: boolean; end?: RefObject<ComponentRef<typeof View> | null> }) {
  const [step, setStep] = useState<'' | 'question' | 'adresse'>('');
  const asked = useRef(false);
  // Le message d'abord : la question vient un peu après.
  useEffect(() => {
    if (!ask || asked.current) return;
    const go = () => { asked.current = true; if (firstOffer(store, what)) setStep((s) => s || 'question'); };
    if (!end) { const t = setTimeout(go, 1800); return () => clearTimeout(t); }
    let read = 0;
    const timer = setInterval(() => end.current?.measureInWindow((_x, y) => {
      read = y <= Dimensions.get('window').height - ROOM ? read + 1 : 0;
      if (read >= 4 && !asked.current) { clearInterval(timer); go(); }
    }), 450);
    return () => clearInterval(timer);
  }, [ask]);
  return <>
    <Button kind="contour" label={what.book ? tr('Recevoir mon recueil') : tr('Garder une copie')} onPress={() => setStep('adresse')} />
    <Modal visible={!!step} transparent animationType="slide" onRequestClose={() => setStep('')}>
      <SurNuit.Provider value={false}>{step ? <Feuille what={what} step={step} yes={() => setStep('adresse')} close={() => setStep('')} /> : null}</SurNuit.Provider>
    </Modal>
  </>;
}

/** Le recueil de toutes ses bouteilles, sous le carnet de bord. Il demande un compte avec un mot de passe. */
export function Recueil() {
  const { T } = useLook(), { navigate } = useNavigation();
  const [secret, setSecret] = useState<boolean | null>(null);
  useFocusEffect(useCallback(() => { if (session.get()) api<{ password?: boolean }>('GET', '/me').then((m) => setSecret(!!m.password)).catch(() => {}); else setSecret(null); }, []));
  if (secret === null) return null;
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Le recueil de mes bouteilles')}</Text>
      <Text style={T.doux}>{tr('Un livre à garder : une carte ancienne par bouteille, jetée ou trouvée. Redemande-le quand tu veux, il grandit avec ton voyage.')}</Text>
      {secret ? <Garder what={BOOK} /> : <><Text style={T.p}>{tr('Il est réservé aux comptes avec un mot de passe. ')}</Text><Link label={tr('Choisir un mot de passe')} onPress={() => navigate('reglages')} /></>}
    </View>
  );
}
const BOOK: What = { book: true };
/** Couvertures d'attente, sans nom ni nombre. */
const PAGES = { nuit: require('../assets/images/recueil-nuit.jpg'), parchemin: require('../assets/images/recueil-parchemin.jpg'), aquarelle: require('../assets/images/recueil-aquarelle.jpg') };

function Feuille({ what, step, yes, close }: { what: What; step: 'question' | 'adresse'; yes: () => void; close: () => void }) {
  const { P, T } = useLook(), inset = useSafeAreaInsets();
  const [email, setEmail] = useState(() => lastChoice(store).email), [format, setFormat] = useState<Format>(() => lastChoice(store).format), [style, setStyle] = useState(() => lastChoice(store).style);
  const [title, setTitle] = useState(() => lastChoice(store).title), [name, setName] = useState(() => lastChoice(store).name), [account, setAccount] = useState(''), [covers, setCovers] = useState<Record<Style, string> | null>(null);
  const preview = useRef(coverPreview(api, setCovers, LANG)).current;
  useEffect(() => { if (what.book) preview(name?.trim(), title.trim()); }, [name, title]);
  useEffect(() => { if (what.book && name === undefined) api<{ name: string }>('GET', '/me').then((m) => setAccount(m.name)).catch(() => {}); }, []);
  const [done, setDone] = useState(''), [say, , run] = useSay(), ref = useRef(randomUUID());
  useEffect(() => { if (!email && session.get()) api<{ email: string }>('GET', '/me').then((m) => setEmail((e) => e || (m.email.includes('@') ? m.email : ''))).catch(() => {}); }, []);
  const send = () => run(async () => {
    const to = email.trim();
    const r = await askCopy(store, api, { ...what, email: to, format: what.book ? 'epub' : format, ...(what.book ? { style, title: title.trim(), ...(name === undefined ? {} : { name: name.trim() }) } : {}), lang: LANG, ref: ref.current }, waiting().some((w) => what.book || w.draft.id === what.id));
    setDone(r === 'envoyee' ? what.book ? tr`Recueil envoyé à ${to}. S'il n'arrive pas, regarde dans les indésirables.` : tr`Copie envoyée à ${to}. Si elle n'arrive pas, regarde dans les indésirables.` : what.book ? tr('C\'est noté. Ton recueil partira au retour du réseau, après tes bouteilles.') : tr('La copie est notée. Elle partira au retour du réseau, après la bouteille.'));
  });
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable accessible={false} style={{ flex: 1, backgroundColor: 'rgba(6,58,79,0.35)' }} onPress={close} />
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, maxHeight: '85%', backgroundColor: P.fond }} contentContainerStyle={[S.page, { paddingBottom: inset.bottom + 20 }]}>
        {done ? <><Text accessibilityLiveRegion="polite" style={T.p}>{done}</Text><Button label={tr('Fermer')} onPress={close} /></>
          : step === 'question' ? <>
            <Text accessibilityRole="header" style={T.h2}>{tr('Garder une copie de cette bouteille ?')}</Text>
            <Text style={T.doux}>{tr('En PDF ou en ePub, envoyée par e-mail.')}</Text>
            <Button big label={tr('Oui')} onPress={yes} />
            <Link label={tr('Non merci')} onPress={close} />
          </> : <>
            <Text accessibilityRole="header" style={T.h2}>{what.book ? tr('Où envoyer ton recueil ?') : tr('Où envoyer la copie ?')}</Text>
            <Field label={tr('Adresse e-mail, la tienne ou une autre')} value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" autoCapitalize="none" autoCorrect={false} maxLength={254} />
            {what.book ? <>
              <Text style={T.label}>{tr('Choisis son style')}</Text>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
                {STYLES.map((v) => (
                  <Pressable key={v} accessibilityRole="radio" accessibilityLabel={styleName(v)} accessibilityState={{ checked: v === style }} onPress={() => { Keyboard.dismiss(); setStyle(v); }}
                    style={{ flex: 1, gap: 6, padding: 4, borderWidth: 4, borderColor: v === style ? P.plein : P.carte, backgroundColor: P.carte }}>
                    <Image source={covers ? { uri: covers[v] } : PAGES[v]} accessible={false} style={{ width: '100%', aspectRatio: 3 / 4 }} />
                    <Text style={[T.label, { textAlign: 'center' }]}>{styleName(v)}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label={tr('Titre')} placeholder={tr('Celui du style')} value={title} onChangeText={setTitle} maxLength={60} />
              <Field label={tr('Ton prénom')} value={name ?? account} onChangeText={setName} textContentType="givenName" autoComplete="given-name" maxLength={60} />
              <Text style={T.doux}>{tr('C\'est un ePub : il s\'ouvre dans Livres, ou dans une liseuse.')}</Text>
            </>
              : <Options<Format> value={format} onPick={setFormat} list={[['pdf', 'PDF', tr('à imprimer')], ['epub', 'ePub', tr('pour une liseuse')]]} />}
            <Status say={say} />
            <Button big label={tr('Envoyer')} onPress={send} />
            <Link label={tr('Annuler')} onPress={close} />
          </>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
