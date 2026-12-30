import { useState } from 'react';
import { Text } from 'react-native';
import type { Entered } from '../../../core/types.ts';
import { Accord } from '../accord';
import { DEVICE } from '../appareils';
import { api } from '../api';
import { sendWaiting } from '../envoi';
import { inviteCode, sixDigits } from '../../../core/invitation.ts';
import { ChampInvitation, Invitation, useBeta } from '../invitation';
import { MotDePasse } from '../motdepasse';
import type { Props } from '../nav';
import { forget, load, save, session } from '../stock';
import { claimFinds } from '../trouvailles';
import { Bandeau, Titre } from '../affiche';
import { Button, C, Field, Link, Page, Status, useSay, useLook } from '../ui';
import { LANG, tr } from '../../../core/langue.ts';

/** La personne préfère le code : on ne lui repropose plus de mot de passe sur ce téléphone. */
const NO_PASSWORD = 'sans-mot-de-passe';

/** Demande de code en cours : si le téléphone ferme l'app pendant la lecture de l'e-mail, elle reprend au même endroit. */
const ASKED = 'code-demande';
type Asked = { email: string; fresh: boolean; invitation: string; at: number };
const asked = (): Asked | null => { const a = load<Asked | null>(ASKED, null); return a && Date.now() - a.at < 30 * 60_000 ? a : null; };

/** Mot de passe, rempli par le téléphone avec Face ID. Le code par e-mail sert la première fois et en cas d'oubli. */
type Step = 'passe' | 'adresse' | 'code' | 'accord' | 'choix';

export function Connexion({ navigation, route }: Props<'connexion'>) {
  const { T } = useLook();
  const [step, setStep] = useState<Step>(() => (asked() ? 'code' : route.params?.code ? 'adresse' : 'passe')), [viaCode, setViaCode] = useState(false);
  const [email, setEmail] = useState(() => asked()?.email ?? ''), [password, setPassword] = useState(''), [code, setCode] = useState(''), [invitation, setInvitation] = useState(() => asked()?.invitation ?? '');
  /** Création de compte : l'invitation est alors demandée d'abord, tant que la bêta est fermée. */
  const [fresh, setFresh] = useState(() => asked()?.fresh ?? false), beta = useBeta();
  const [say, setSay, run] = useSay();
  const show = (s: Step) => { setSay(null); setStep(s); };
  const leave = () => navigation.goBack();
  const afterCode = () => (route.params?.code || !load(NO_PASSWORD, false) ? show('choix') : leave());
  const enter = (r: Entered, coded: boolean) => {
    session.set(r.token);
    forget(ASKED);
    void sendWaiting().catch(() => {});
    void claimFinds().catch(() => {});
    setViaCode(coded);
    if (r.terms === false) show('accord'); else if (coded) afterCode(); else leave();
  };
  const signIn = () => run(async () => enter(await api<Entered>('POST', '/auth/password', { email: email.trim(), password, lang: LANG, device: DEVICE }), false));
  const send = async () => { await api('POST', '/auth/code', { email: email.trim(), lang: LANG, ...(fresh && invitation.trim() ? { invitation: inviteCode(invitation) } : {}) }); save(ASKED, { email: email.trim(), fresh, invitation, at: Date.now() } satisfies Asked); };
  const ask = () => run(async () => {
    if (fresh && beta && !invitation.trim()) throw new Error(tr('Il manque ton invitation : colle le lien ou le code que tu as reçu. Tu ne l\'as pas ? Demande-le à la personne qui t\'invite.'));
    await send(); setCode(''); show('code');
  });
  const toEmail = (create: boolean) => { setFresh(create); show('adresse'); };
  const resend = () => run(async () => { await send(); setSay({ text: tr('E-mail renvoyé. Si deux e-mails arrivent, leur code est le même.') }); });
  const verify = (typed = code) => run(async () => enter(await api<Entered>('POST', '/auth/verify', { email: email.trim(), code: typed, lang: LANG, device: DEVICE }), true));
  /** Collé avec du texte autour, seul le code est gardé. Complet, il part sans autre appui. */
  const type = (v: string) => { const n = sixDigits(v); setCode(n || v); if (n && n !== sixDigits(code)) void verify(n); };
  const address = <Field key="email" testID="email" label={tr('Ton adresse e-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" />;
  const invite = <Invitation text={tr('Pendant la bêta, les comptes sont ouverts sur invitation.')} />;
  const head = <Bandeau photo="houle" height={150}><Titre text={fresh && step === 'adresse' ? tr('Créer mon compte') : tr('Connexion')} color={C.jaune} /></Bandeau>;

  if (step === 'accord') return <Page><Titre text={tr('Avant de commencer')} /><Accord done={() => (viaCode ? afterCode() : leave())} /></Page>;
  if (step === 'choix') return (
    <Page>
      <Titre text={tr('Mot de passe')} />
      <Text style={T.doux}>{tr('C\'est facultatif. Avec un mot de passe enregistré sur ton appareil, tu n\'attends plus de code la prochaine fois.')}</Text>
      <MotDePasse email={email.trim()} done={leave} />
      <Button kind="contour" label={tr('Continuer sans mot de passe')} onPress={() => { save(NO_PASSWORD, true); leave(); }} />
    </Page>
  );
  if (step === 'code') return (
    <Page>
      <Titre text={tr('Ton code')} />
      <Text style={T.p}>{tr`Un e-mail part vers ${email.trim()}. Le code à 6 chiffres est dans son objet. Tu peux quitter cette page pour le lire, puis revenir.`}</Text>
      <Field key="code" testID="code" label={tr('Code à 6 chiffres')} value={code} onChangeText={type} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" autoFocus style={{ fontSize: 24, letterSpacing: 6 }} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={() => verify()} />
      <Text style={T.doux}>{tr('Rien reçu ? Vérifie l\'adresse ci-dessus, puis les indésirables et l\'onglet « Promotions ». L\'e-mail peut mettre quelques minutes.')}</Text>
      <Button kind="contour" label={tr('Renvoyer l\'e-mail')} onPress={resend} />
      <Link label={tr('Changer d\'adresse')} onPress={() => { forget(ASKED); show('adresse'); }} />
      {beta && !fresh ? <>
        <Text style={T.doux}>{tr('Pas encore de compte ? Il se crée avec ton invitation.')}</Text>
        <Link label={tr('Créer mon compte')} onPress={() => { forget(ASKED); toEmail(true); }} />
      </> : null}
    </Page>
  );
  if (step === 'adresse') return (
    <Page>
      {head}
      <Text style={T.doux}>{tr('On t\'envoie un code par e-mail. Tu pourras ensuite choisir un mot de passe, à enregistrer sur ton appareil.')}</Text>
      {fresh ? <ChampInvitation value={invitation} onChange={setInvitation} /> : null}
      {address}
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={ask} />
      <Link label={fresh ? tr('J\'ai déjà un compte') : tr('J\'ai un mot de passe')} onPress={() => { setFresh(false); show('passe'); }} />
    </Page>
  );
  return (
    <Page>
      {head}
      <Text style={T.fort}>{tr('Un compte pour jeter tes bouteilles et garder ton carnet. Pour chercher, pas besoin.')}</Text>
      {address}
      <Field key="passe" testID="mot-de-passe" label={tr('Mot de passe')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" onSubmitEditing={signIn} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={signIn} />
      <Text style={T.doux}>{tr('Première fois ?')}</Text>
      <Button kind="contour" label={tr('Créer mon compte')} onPress={() => toEmail(true)} />
      {invite}
      <Link label={tr('Recevoir un code par e-mail')} onPress={() => toEmail(false)} />
    </Page>
  );
}
