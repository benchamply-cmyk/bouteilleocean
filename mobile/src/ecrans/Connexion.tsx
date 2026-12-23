import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api';
import { sendWaiting } from '../envoi';
import type { Props } from '../nav';
import { session } from '../stock';
import { claimFinds } from '../trouvailles';
import { Timbre } from '../timbres';
import { Button, Field, Link, Page, S, Status, T, useSay } from '../ui';

export function Connexion({ navigation }: Props<'connexion'>) {
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(false);
  const [say, , run] = useSay();
  const ask = () => run(async () => { await api('POST', '/auth/code', { email: email.trim() }); setSent(true); });
  const verify = () => run(async () => {
    const r = await api<{ token: string }>('POST', '/auth/verify', { email: email.trim(), code });
    session.set(r.token);
    void sendWaiting().catch(() => {});
    void claimFinds().catch(() => {});
    navigation.goBack();
  });
  return sent ? (
    <Page>
      <Text accessibilityRole="header" style={T.h1}>Ton code</Text>
      <Text style={T.doux}>Si {email.trim()} fait partie des testeurs, un code à 6 chiffres vient d'arriver. Regarde aussi dans les indésirables.</Text>
      <Field key="code" testID="code" label="Code à 6 chiffres" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={7} autoFocus style={{ fontSize: 24, letterSpacing: 6 }} />
      <Status say={say} />
      <Button big label="Continuer" onPress={verify} />
      <Link label="Changer d'adresse ou recevoir un autre code" onPress={() => { setSent(false); setCode(''); }} />
    </Page>
  ) : (
    <Page>
      <View style={S.ligne}>
        <Text accessibilityRole="header" style={[T.h1, { flex: 1 }]}>Connexion</Text>
        <Timbre b={{ id: '', title: 'phare' }} width={64} tilt={3} />
      </View>
      <Text style={T.doux}>On t'envoie un code par e-mail. Pas de mot de passe à retenir. Ton compte est le même que sur bouteilleocean.com.</Text>
      <Field key="email" testID="email" label="Ton adresse e-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" onSubmitEditing={ask} />
      <Status say={say} />
      <Button big label="Continuer" onPress={ask} />
    </Page>
  );
}
