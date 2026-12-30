import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from './api';
import { Button, Field, Link, Status, useSay, useLook } from './ui';
import { tr } from '../../core/langue.ts';

const MIN = 10;

/** Choix d'un mot de passe. L'adresse est à l'écran pour que le téléphone enregistre les deux ensemble. `old` : demander aussi l'actuel. */
export function MotDePasse({ email, old = false, done }: { email: string; old?: boolean; done: () => void }) {
  const [now, setNow] = useState(''), [next, setNext] = useState(''), [say, , run] = useSay();
  const save = () => run(async () => { await api('PUT', '/me/password', { password: next, ...(old ? { old: now } : {}) }); done(); });
  return (
    <View style={{ gap: 14 }}>
      <Field label={tr('E-mail ou numéro de téléphone')} value={email} editable={false} textContentType="username" autoComplete="username" />
      {old ? <Field label={tr('Mot de passe actuel')} value={now} onChangeText={setNow} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" /> : null}
      <Field testID="nouveau-mot-de-passe" label={tr`Nouveau mot de passe, ${MIN} caractères au moins`} value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" autoComplete="new-password" passwordRules={`minlength: ${MIN};`} />
      <Status say={say} />
      <Button label={tr('Enregistrer le mot de passe')} onPress={save} />
    </View>
  );
}

/** Dans les réglages. Un compte simple choisit tout de suite son mot de passe ; sinon, ou s'il est oublié, un code par e-mail le permet. */
export function MonMotDePasse({ email, has, simple }: { email: string; has: boolean; simple: boolean }) {
  const { T } = useLook();
  const { navigate } = useNavigation();
  const [open, setOpen] = useState(false), [changed, setChanged] = useState(false);
  const phone = !email.includes('@'), byCode = phone ? null : <Link label={has ? tr('Mot de passe oublié') : tr('Choisir un mot de passe')} onPress={() => navigate('connexion', { code: true })} />;
  if (changed) return <Text style={T.p}>{tr('Mot de passe enregistré. Tes autres appareils sont déconnectés.')}</Text>;
  if (!has && !simple) return byCode;
  if (open) return <>{phone ? <Text style={T.doux}>{tr('Avec un numéro seul, un mot de passe oublié ne se retrouve pas : note-le bien.')}</Text> : null}<MotDePasse email={email} old={has} done={() => setChanged(true)} />{has ? byCode : null}</>;
  return (
    <>
      {has ? null : <Text style={T.doux}>{tr('Ton compte s\'ouvre avec ton e-mail ou ton numéro, sans rien d\'autre. Un mot de passe le protège.')}</Text>}
      <Link label={has ? tr('Changer de mot de passe') : tr('Ajouter un mot de passe')} onPress={() => setOpen(true)} />
    </>
  );
}
