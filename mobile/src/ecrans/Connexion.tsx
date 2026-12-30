import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import type { Entered, Mode, Ticket } from '../../../core/types.ts';
import { Accord } from '../accord';
import { DEVICE } from '../appareils';
import { api, getConfig } from '../api';
import { BoutonOfficiel, outside, type Outside, type Swap } from '../externe';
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
type Step = 'passe' | 'adresse' | 'code' | 'accord' | 'choix' | 'deja' | 'invitation';

export function Connexion({ navigation, route }: Props<'connexion'>) {
  const { T } = useLook();
  const [step, setStep] = useState<Step>(() => (asked() ? 'code' : route.params?.code ? 'adresse' : 'passe')), [viaCode, setViaCode] = useState(false);
  const [email, setEmail] = useState(() => asked()?.email ?? ''), [password, setPassword] = useState(''), [code, setCode] = useState(''), [invitation, setInvitation] = useState(() => asked()?.invitation ?? '');
  /** Création de compte : l'invitation est alors demandée d'abord, tant que la bêta est fermée. */
  const [fresh, setFresh] = useState(() => asked()?.fresh ?? false), beta = useBeta();
  const [say, setSay, run] = useSay();
  const [modes, setModes] = useState<Mode[]>([]), [swap, setSwap] = useState<{ go: Swap } | null>(null);
  useEffect(() => { getConfig().then((c) => setModes(c.login ?? [])).catch(() => {}); }, []);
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
  const send = async () => {
    await api('POST', '/auth/code', { email: email.trim(), lang: LANG, ...((fresh || swap) && invitation.trim() ? { invitation: inviteCode(invitation) } : {}) });
    if (!swap) save(ASKED, { email: email.trim(), fresh, invitation, at: Date.now() } satisfies Asked);
  };
  /** Bêta fermée : pas de compte sans invitation. */
  const needInvitation = () => { if (beta && !invitation.trim()) throw new Error(tr('Il manque ton invitation : colle le lien ou le code que tu as reçu. Tu ne l\'as pas ? Demande-le à la personne qui t\'invite.')); };
  const ask = () => run(async () => { if (fresh) needInvitation(); await send(); setCode(''); show('code'); });
  const toEmail = (create: boolean) => { setSwap(null); setFresh(create); show('adresse'); };
  const resend = () => run(async () => { await send(); setSay({ text: tr('C\'est renvoyé. Si deux messages arrivent, leur code est le même.') }); });
  /** Retour de Google ou d'Apple. Un code prouve d'abord à qui est le compte, quand eux ne le peuvent pas. Bêta fermée, l'invitation est demandée avant de créer un compte. */
  const arrive = (go: Swap, t: Ticket) => {
    if ('token' in t) { enter(t, false); return; }
    if (!('need' in t)) { leave(); return; }
    setSwap({ go }); setFresh(false);
    if (t.need === 'choix') show('deja'); else if (t.need === 'invitation') show('invitation'); else { setEmail(t.email); show('adresse'); }
  };
  const join = (go: Swap) => run(async () => { needInvitation(); arrive(go, await go({ create: true, invitation: inviteCode(invitation) })); });
  const byOther = (who: Outside) => run(async () => { const go = await outside(who); if (go) arrive(go, await go()); });
  const verify = (typed = code) => run(async () => swap ? arrive(swap.go, await swap.go({ email: email.trim(), code: typed })) : enter(await api<Entered>('POST', '/auth/verify', { email: email.trim(), code: typed, lang: LANG, device: DEVICE }), true));
  /** Collé avec du texte autour, seul le code est gardé. Complet, il part sans autre appui. */
  const type = (v: string) => { const n = sixDigits(v); setCode(n || v); if (n && n !== sixDigits(code)) void verify(n); };
  const address = <Field key="email" testID="email" label={modes.includes('telephone') ? tr('E-mail ou numéro de téléphone') : tr('Ton adresse e-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" />;
  const others = (['apple', 'google'] as Outside[]).filter((w) => modes.includes(w)).map((w) => <BoutonOfficiel key={w} who={w} onPress={() => byOther(w)} />);
  const byMail = email.includes('@');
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
  if (step === 'deja' && swap) return (
    <Page>
      <Titre text={tr('As-tu déjà un compte ?')} />
      <Text style={T.doux}>{tr('Apple masque ton adresse : on ne peut pas retrouver ton compte tout seul.')}</Text>
      <Button big label={tr('J\'ai déjà un compte')} onPress={() => { setEmail(''); show('adresse'); }} />
      <Text style={T.doux}>{tr('Sinon, continue pour en créer un.')}</Text>
      <Status say={say} />
      <Button kind="contour" label={tr('Continuer')} onPress={() => run(async () => arrive(swap.go, await swap.go({ create: true })))} />
    </Page>
  );
  if (step === 'invitation' && swap) return (
    <Page>
      <Titre text={tr('Créer mon compte')} />
      <ChampInvitation value={invitation} onChange={setInvitation} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={() => join(swap.go)} />
      <Link label={tr('J\'ai déjà un compte')} onPress={() => { setEmail(''); show('adresse'); }} />
    </Page>
  );
  if (step === 'code') return (
    <Page>
      <Titre text={tr('Ton code')} />
      <Text style={T.p}>{byMail ? tr`Un e-mail part vers ${email.trim()}. Le code à 6 chiffres est dans son objet. Tu peux quitter cette page pour le lire, puis revenir.` : tr`Un SMS part vers ${email.trim()}, avec un code à 6 chiffres.`}</Text>
      <Field key="code" testID="code" label={tr('Code à 6 chiffres')} value={code} onChangeText={type} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" autoFocus style={{ fontSize: 24, letterSpacing: 6 }} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={() => verify()} />
      <Text style={T.doux}>{byMail ? tr('Rien reçu ? Vérifie l\'adresse ci-dessus, puis les indésirables et l\'onglet « Promotions ». L\'e-mail peut mettre quelques minutes.') : tr('Rien reçu ? Vérifie le numéro ci-dessus. Le SMS peut mettre quelques minutes.')}</Text>
      <Button kind="contour" label={byMail ? tr('Renvoyer l\'e-mail') : tr('Renvoyer le SMS')} onPress={resend} />
      <Link label={byMail ? tr('Changer d\'adresse') : tr('Changer de numéro')} onPress={() => { forget(ASKED); show('adresse'); }} />
      {beta && !fresh && !swap ? <>
        <Text style={T.doux}>{tr('Pas encore de compte ? Il se crée avec ton invitation.')}</Text>
        <Link label={tr('Créer mon compte')} onPress={() => { forget(ASKED); toEmail(true); }} />
      </> : null}
    </Page>
  );
  if (step === 'adresse') return (
    <Page>
      {head}
      <Text style={T.doux}>{swap ? tr('Un code vérifie que ce compte est bien à toi. Il ne sera plus demandé ensuite.') : tr('On t\'envoie un code. Tu pourras ensuite choisir un mot de passe, à enregistrer sur ton appareil.')}</Text>
      {fresh ? <ChampInvitation value={invitation} onChange={setInvitation} /> : null}
      {address}
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={ask} />
      {fresh ? others : null}
      <Link label={fresh ? tr('J\'ai déjà un compte') : tr('J\'ai un mot de passe')} onPress={() => { setSwap(null); setFresh(false); show('passe'); }} />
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
      {others}
      {invite}
      <Link label={tr('Recevoir un code')} onPress={() => toEmail(false)} />
    </Page>
  );
}
