import { useState } from 'react';
import { Text } from 'react-native';
import type { Entered } from '../../../core/types.ts';
import { Accord } from '../accord';
import { DEVICE } from '../appareils';
import { api } from '../api';
import { sendWaiting } from '../envoi';
import { Invitation } from '../invitation';
import { MotDePasse } from '../motdepasse';
import type { Props } from '../nav';
import { load, save, session } from '../stock';
import { claimFinds } from '../trouvailles';
import { Bandeau, Titre } from '../affiche';
import { Button, C, Field, Link, Page, Status, T, useSay } from '../ui';
import { LANG, tr } from '../../../core/langue.ts';

/** La personne préfère le code : on ne lui repropose plus de mot de passe sur ce téléphone. */
const NO_PASSWORD = 'sans-mot-de-passe';

/** Mot de passe, rempli par le téléphone avec Face ID. Le code par e-mail sert la première fois et en cas d'oubli. */
type Step = 'passe' | 'adresse' | 'code' | 'accord' | 'choix';

export function Connexion({ navigation, route }: Props<'connexion'>) {
  const [step, setStep] = useState<Step>(route.params?.code ? 'adresse' : 'passe'), [viaCode, setViaCode] = useState(false);
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [code, setCode] = useState('');
  const [say, setSay, run] = useSay();
  const show = (s: Step) => { setSay(null); setStep(s); };
  const leave = () => navigation.goBack();
  const afterCode = () => (route.params?.code || !load(NO_PASSWORD, false) ? show('choix') : leave());
  const enter = (r: Entered, coded: boolean) => {
    session.set(r.token);
    void sendWaiting().catch(() => {});
    void claimFinds().catch(() => {});
    setViaCode(coded);
    if (r.terms === false) show('accord'); else if (coded) afterCode(); else leave();
  };
  const signIn = () => run(async () => enter(await api<Entered>('POST', '/auth/password', { email: email.trim(), password, lang: LANG, device: DEVICE }), false));
  const ask = () => run(async () => { await api('POST', '/auth/code', { email: email.trim(), lang: LANG }); setCode(''); show('code'); });
  const verify = () => run(async () => enter(await api<Entered>('POST', '/auth/verify', { email: email.trim(), code, lang: LANG, device: DEVICE }), true));
  const address = <Field key="email" testID="email" label={tr('Ton adresse e-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" />;
  const invite = <Invitation text={tr('Pendant la bêta, les comptes sont ouverts sur invitation.')} />;
  const head = <Bandeau photo="houle" height={150}><Titre text={tr('Connexion')} color={C.jaune} /></Bandeau>;

  if (step === 'accord') return <Page><Titre text={tr('Avant de commencer')} /><Accord done={() => (viaCode ? afterCode() : leave())} /></Page>;
  if (step === 'choix') return (
    <Page>
      <Titre text={tr('Mot de passe')} />
      <Text style={T.doux}>{tr('Accepte de l\'enregistrer quand ton appareil le propose : il se remplira tout seul la prochaine fois.')}</Text>
      <MotDePasse email={email.trim()} done={leave} />
      <Link label={tr('Continuer sans mot de passe')} onPress={() => { save(NO_PASSWORD, true); leave(); }} />
    </Page>
  );
  if (step === 'code') return (
    <Page>
      <Titre text={tr('Ton code')} />
      <Text style={T.doux}>{tr`Si ${email.trim()} fait partie des testeurs, un code à 6 chiffres vient d'arriver. Regarde aussi dans les indésirables.`}</Text>
      <Field key="code" testID="code" label={tr('Code à 6 chiffres')} value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={7} autoFocus style={{ fontSize: 24, letterSpacing: 6 }} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={verify} />
      <Link label={tr('Changer d\'adresse ou recevoir un autre code')} onPress={() => show('adresse')} />
      {invite}
    </Page>
  );
  if (step === 'adresse') return (
    <Page>
      {head}
      <Text style={T.doux}>{tr('On t\'envoie un code par e-mail. Tu pourras ensuite choisir un mot de passe, à enregistrer sur ton appareil.')}</Text>
      {address}
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={ask} />
      <Link label={tr('J\'ai un mot de passe')} onPress={() => show('passe')} />
      {invite}
    </Page>
  );
  return (
    <Page>
      {head}
      <Text style={T.fort}>{tr('Un compte sert à jeter des bouteilles et à garder ton carnet de bord. Pour chercher, tu n\'en as pas besoin.')}</Text>
      <Text style={T.doux}>{tr('Ton compte est le même que sur bouteilleocean.com.')} {tr('Cet appareil reste ensuite connecté, sauf si tu ne l\'utilises pas pendant 6 mois.')}</Text>
      {address}
      <Field key="passe" testID="mot-de-passe" label={tr('Mot de passe')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" onSubmitEditing={signIn} />
      <Status say={say} />
      <Button big label={tr('Continuer')} onPress={signIn} />
      <Text style={T.doux}>{tr('Première fois, mot de passe oublié, ou pas envie d\'en avoir un ?')}</Text>
      <Button kind="contour" label={tr('Recevoir un code par e-mail')} onPress={() => show('adresse')} />
      {invite}
    </Page>
  );
}
