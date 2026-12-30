import { useState } from 'react';
import { Text } from 'react-native';
import { Accord } from '../accord';
import { DEVICE } from '../appareils';
import { api } from '../api';
import { sendWaiting } from '../envoi';
import type { Props } from '../nav';
import { session } from '../stock';
import { claimFinds } from '../trouvailles';
import { Bandeau, Titre } from '../affiche';
import { Button, C, Field, Link, Page, Status, T, useSay } from '../ui';
import { LANG, tr } from '../../../core/langue.ts';

export function Connexion({ navigation }: Props<'connexion'>) {
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(false), [accord, setAccord] = useState(false);
  const [say, , run] = useSay();
  const ask = () => run(async () => { await api('POST', '/auth/code', { email: email.trim(), lang: LANG }); setSent(true); });
  const verify = () => run(async () => {
    const r = await api<{ token: string; terms?: boolean }>('POST', '/auth/verify', { email: email.trim(), code, lang: LANG, device: DEVICE });
    session.set(r.token);
    void sendWaiting().catch(() => {});
    void claimFinds().catch(() => {});
    if (r.terms === false) setAccord(true); else navigation.goBack();
  });
  if (accord) return <Page><Titre text={tr("Avant de commencer")} /><Accord done={() => navigation.goBack()} /></Page>;
  return sent ? (
    <Page>
      <Titre text={tr("Ton code")} />
      <Text style={T.doux}>{tr`Si ${email.trim()} fait partie des testeurs, un code à 6 chiffres vient d'arriver. Regarde aussi dans les indésirables.`}</Text>
      <Field key="code" testID="code" label={tr("Code à 6 chiffres")} value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={7} autoFocus style={{ fontSize: 24, letterSpacing: 6 }} />
      <Status say={say} />
      <Button big label={tr("Continuer")} onPress={verify} />
      <Link label={tr("Changer d'adresse ou recevoir un autre code")} onPress={() => { setSent(false); setCode(''); }} />
    </Page>
  ) : (
    <Page>
      <Bandeau photo="houle" height={150}><Titre text={tr("Connexion")} color={C.jaune} /></Bandeau>
      <Text style={T.doux}>{tr('On t\'envoie un code par e-mail. Pas de mot de passe à retenir. Ton compte est le même que sur bouteilleocean.com.')} {tr('Cet appareil reste ensuite connecté, sauf si tu ne l\'utilises pas pendant 6 mois.')}</Text>
      <Field key="email" testID="email" label={tr("Ton adresse e-mail")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" onSubmitEditing={ask} />
      <Status say={say} />
      <Button big label={tr("Continuer")} onPress={ask} />
    </Page>
  );
}
