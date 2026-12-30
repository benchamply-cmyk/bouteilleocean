import { useState } from 'react';
import { Text } from 'react-native';
import type { Entered, Need } from '../../../core/types.ts';
import { Accord } from '../accord';
import { DEVICE } from '../appareils';
import { api } from '../api';
import { sendWaiting } from '../envoi';
import { inviteCode, sixDigits } from '../../../core/invitation.ts';
import { ChampInvitation } from '../invitation';
import { MotDePasse } from '../motdepasse';
import type { Props } from '../nav';
import { forget, load, save, session } from '../stock';
import { claimFinds } from '../trouvailles';
import { Bandeau, Titre } from '../affiche';
import { Button, C, Field, Link, Page, Status, useSay, useLook } from '../ui';
import { LANG, tr } from '../../../core/langue.ts';

/** Demande de code en cours : si le téléphone ferme l'app pendant la lecture de l'e-mail, elle reprend au même endroit. */
const ASKED = 'code-demande';
type Asked = { email: string; at: number };
const asked = (): Asked | null => { const a = load<Asked | null>(ASKED, null); return a && Date.now() - a.at < 30 * 60_000 ? a : null; };

/** Une seule case, e-mail ou téléphone, pour créer son compte comme pour y revenir. Le reste ne se montre que si le serveur le demande. */
type Step = 'depart' | 'invitation' | 'passe' | 'adresse' | 'code' | 'accord' | 'choix';

export function Connexion({ navigation, route }: Props<'connexion'>) {
  const { T } = useLook();
  /** Choisir un mot de passe après un code par e-mail. */
  const byCode = !!route.params?.code;
  const [step, setStep] = useState<Step>(() => (asked() ? 'code' : byCode ? 'adresse' : 'depart'));
  const [email, setEmail] = useState(() => asked()?.email ?? ''), [password, setPassword] = useState(''), [code, setCode] = useState(''), [invitation, setInvitation] = useState('');
  const [say, setSay, run] = useSay(), id = email.trim();
  const show = (s: Step) => { setSay(null); setStep(s); };
  const next = () => { if (byCode) show('choix'); else navigation.goBack(); };
  const enter = (r: Entered) => {
    session.set(r.token);
    forget(ASKED);
    void sendWaiting().catch(() => {});
    void claimFinds().catch(() => {});
    if (r.terms === false) show('accord'); else next();
  };
  const send = async () => { await api('POST', '/auth/code', { email: id, lang: LANG }); save(ASKED, { email: id, at: Date.now() } satisfies Asked); };
  const ask = () => run(async () => { await send(); setCode(''); show('code'); });
  /** Le serveur ouvre le compte, le crée, ou dit ce qui manque. */
  const open = () => run(async () => {
    const mine = inviteCode(invitation);
    const r = await api<Entered & Need>('POST', '/auth/simple', { email: id, ...(mine ? { invitation: mine } : {}), lang: LANG, device: DEVICE });
    if (r.need === 'password') show('passe');
    else if (r.need === 'code') { await send(); setCode(''); show('code'); }
    else if (r.need === 'invitation') { if (step === 'invitation') throw new Error(tr('Il manque ton invitation : colle le lien ou le code que tu as reçu. Tu ne l\'as pas ? Demande-le à la personne qui t\'invite.')); show('invitation'); }
    else enter(r);
  });
  const signIn = () => run(async () => enter(await api<Entered>('POST', '/auth/password', { email: id, password, lang: LANG, device: DEVICE })));
  const resend = () => run(async () => { await send(); setSay({ text: tr('E-mail renvoyé. Si deux e-mails arrivent, leur code est le même.') }); });
  const verify = (typed = code) => run(async () => enter(await api<Entered>('POST', '/auth/verify', { email: id, code: typed, lang: LANG, device: DEVICE })));
  /** Collé avec du texte autour, seul le code est gardé. Complet, il part sans autre appui. */
  const type = (v: string) => { const n = sixDigits(v); setCode(n || v); if (n && n !== sixDigits(code)) void verify(n); };
  const address = <Field key="email" testID="email" label={byCode ? tr('Ton adresse e-mail') : tr('E-mail ou numéro de téléphone')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" onSubmitEditing={step === 'depart' ? open : undefined} />;
  const change = <Link label={tr('Changer d\'adresse ou de numéro')} onPress={() => { forget(ASKED); show(byCode ? 'adresse' : 'depart'); }} />;
  const head = <Bandeau photo="houle" height={150}><Titre text={tr('Connexion')} color={C.jaune} /></Bandeau>;

  if (step === 'accord') return <Page><Titre text={tr('Avant de commencer')} /><Accord done={next} /></Page>;
  if (step === 'choix') return <Page><Titre text={tr('Mot de passe')} /><MotDePasse email={id} done={() => navigation.goBack()} /><Link label={tr('Revenir à mon compte')} onPress={() => navigation.goBack()} /></Page>;
  if (step === 'code') return (
    <Page>
      <Titre text={tr('Ton code')} />
      <Text style={T.p}>{tr`Un e-mail part vers ${id}. Le code à 6 chiffres est dans son objet. Tu peux quitter cette page pour le lire, puis revenir.`}</Text>
      <Field key="code" testID="code" label={tr('Code à 6 chiffres')} value={code} onChangeText={type} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" autoFocus style={{ fontSize: 24, letterSpacing: 6 }} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={() => verify()} />
      <Text style={T.doux}>{tr('Rien reçu ? Vérifie l\'adresse ci-dessus, puis les indésirables et l\'onglet « Promotions ». L\'e-mail peut mettre quelques minutes.')}</Text>
      <Button kind="contour" label={tr('Renvoyer l\'e-mail')} onPress={resend} />
      {change}
    </Page>
  );
  if (step === 'adresse') return (
    <Page>
      <Titre text={tr('Mot de passe')} />
      <Text style={T.doux}>{tr('On t\'envoie un code par e-mail. Tu pourras ensuite choisir un mot de passe, à enregistrer sur ton appareil.')}</Text>
      {address}
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={ask} />
    </Page>
  );
  if (step === 'invitation') return (
    <Page>
      <Titre text={tr('Première fois ?')} />
      <Text style={T.p}>{tr`Pas encore de compte pour ${id}. Il se crée avec ton invitation.`}</Text>
      <ChampInvitation value={invitation} onChange={setInvitation} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={open} />
      {change}
    </Page>
  );
  if (step === 'passe') return (
    <Page>
      {head}
      {address}
      <Field key="passe" testID="mot-de-passe" label={tr('Mot de passe')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" autoFocus onSubmitEditing={signIn} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={signIn} />
      {id.includes('@') ? <Link label={tr('Recevoir un code par e-mail')} onPress={ask} /> : null}
      {change}
    </Page>
  );
  return (
    <Page>
      {head}
      <Text style={T.fort}>{tr('Un compte pour jeter tes bouteilles et garder ton carnet. Pour chercher, pas besoin.')}</Text>
      {address}
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={open} />
      <Text style={T.doux}>{tr('La même case sert à créer ton compte et à y revenir. Sans mot de passe, qui connaît ton e-mail ou ton numéro peut ouvrir ton compte. Tu peux en ajouter un ensuite dans « Mon compte ».')}</Text>
    </Page>
  );
}
