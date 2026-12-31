import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Linking, Platform, Switch, Text, View } from 'react-native';
import { ALERT_M } from '../../../core/alertes.ts';
import type { Block } from '../../../core/types.ts';
import { INSTAGRAM, instagramUrl, MAIL, SITE_URL } from '../../../core/liens.ts';
import { SENDS } from '../envoyer';
import { Accord } from '../accord';
import { Appareils } from '../appareils';
import { MonInvitation } from '../invitation';
import { MonMotDePasse } from '../motdepasse';
import { api, SITE } from '../api';
import { refreshMap } from '../carte';
import { shareText } from '../fichiers';
import { forget, save, session } from '../stock';
import { newsOn, pushed, setNewsOn } from '../nouvelles';
import { forgetTrace } from '../trace';
import { forgetTrajet } from '../trajet';
import { MaTrace } from '../tracevue';
import { resetTips } from '../bulles';
import { alertsOn, allowNotifications, turnAlerts } from '../taches';
import { Button, Confirm, Link, Page, S, Status, useSay, useStock, useLook } from '../ui';
import { tr } from '../../../core/langue.ts';

/** Copie des données du compte, dans un fichier à garder ou à envoyer. Android ne partage pas un fichier ainsi : le site le donne. */
async function copyData(): Promise<void> {
  if (Platform.OS !== 'ios') { await Linking.openURL(`${SITE}/mes-bouteilles`); return; }
  await shareText('bouteille-ocean-mes-donnees.json', JSON.stringify(await api<object>('GET', '/me/export'), null, 2));
}

export function Reglages() {
  const { P, T } = useLook();
  const { navigate } = useNavigation();
  useStock();
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [say, , run] = useSay(), [mine, , runMine] = useSay();
  const [terms, setTerms] = useState(true), [mail, setMail] = useState(false), [secret, setSecret] = useState(false), [simple, setSimple] = useState(false), [proof, setProof] = useState(''), [chief, setChief] = useState(false), [told, , runTold] = useSay();
  const token = session.get(), [blocks, setBlocks] = useState<Block[]>([]);
  const loadBlocks = async () => setBlocks((await api<{ blocks: Block[] }>('GET', '/blocks')).blocks);
  useEffect(() => { if (token) api<{ email: string; moderator?: boolean; terms?: boolean; mail_news?: boolean; password?: boolean; simple?: boolean; proof?: string }>('GET', '/me').then((m) => { setEmail(m.email); setChief(!!m.moderator); setSecret(!!m.password); setSimple(!!m.simple); setProof(m.proof ?? ''); setMail(!!m.mail_news); setTerms(m.terms !== false); }).catch(() => {}); if (token) void loadBlocks().catch(() => {}); else setBlocks([]); }, [token]);
  const leave = () => { session.set(null); forget('miennes'); forget('nouvelles-vues'); forget('nouvelles-dites'); forget('nouvelles-serveur'); forget(SENDS); forget('passeport'); forgetTrace(); forgetTrajet(); save('signature', ''); };
  return (
    <Page>
      <View style={S.bloc}>
        <View style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.h2, { flex: 1 }]}>{tr('Alertes de proximité')}</Text>
          <Switch testID="alertes" accessibilityLabel={tr("Alertes de proximité")} value={alertsOn()} disabled={busy} trackColor={{ true: P.plein }}
            onValueChange={(v) => { setBusy(true); void run(() => turnAlerts(v)).finally(() => setBusy(false)); }} />
        </View>
        <Text style={T.doux}>{tr`Une notification quand tu passes à moins de ${ALERT_M} m d'une bouteille, ou de plus loin si elle s'ouvre de plus loin, même si l'app est fermée. Le calcul se fait sur ton téléphone : ta position n'est envoyée à personne pour ces alertes.`}</Text>
        <Status say={say} />
        {say?.bad ? <Button kind="contour" label={tr("Ouvrir les réglages du téléphone")} onPress={() => Linking.openSettings()} /> : null}
      </View>
      {token ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Nouvelles de mes bouteilles')}</Text>
        <View style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.p, { flex: 1 }]}>{tr('Une notification quand on en trouve une')}</Text>
          <Switch testID="nouvelles" accessibilityLabel={tr("Notification quand on trouve une de mes bouteilles")} value={newsOn()} trackColor={{ true: P.plein }}
            onValueChange={(v) => void runTold(async () => { if (v) await allowNotifications(); setNewsOn(v); })} />
        </View>
        {email && !email.includes('@') ? null : <View style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.p, { flex: 1 }]}>{tr('Un e-mail, au plus un par jour et par bouteille')}</Text>
          <Switch accessibilityLabel={tr("E-mail quand on trouve une de mes bouteilles")} value={mail} trackColor={{ true: P.plein }}
            onValueChange={(v) => void runTold(async () => { await api('PATCH', '/me', { mail_news: v }); setMail(v); })} />
        </View>}
        <Text style={T.doux}>{pushed() ? tr('La notification arrive aussitôt, si le téléphone a du réseau.') : tr('Le téléphone vérifie de temps en temps, au moment qu\'il choisit : la notification peut arriver plusieurs heures après.')}</Text>
        <Status say={told} />
      </View> : null}
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Mon compte')}</Text>
        {token ? <>
          {email ? <Text style={T.doux}>{email}</Text> : null}
          {terms ? null : <Accord done={() => setTerms(true)} />}
          {email ? <MonMotDePasse email={email} has={secret} simple={simple && proof !== 'code'} /> : null}
          <Appareils />
          <Link label={tr("Me déconnecter")} onPress={async () => { await api('POST', '/logout').catch(() => {}); leave(); }} />
          <Link label={tr("Télécharger mes données")} onPress={() => runMine(copyData)} />
          {proof === 'code' ? <Link label={tr('Supprimer mon compte : confirme d\'abord ton e-mail')} onPress={() => navigate('connexion', { code: true })} /> : <Confirm label={tr("Supprimer mon compte")} sure={tr("Supprimer le compte et toutes ses bouteilles ?")} act={() => runMine(async () => { await api('DELETE', '/me'); leave(); })} />}
          <Status say={mine} />
        </> : <Button label={tr("Me connecter")} onPress={() => navigate('connexion')} />}
      </View>
      {token && chief ? <MonInvitation /> : null}
      {token ? <MaTrace /> : null}
      {blocks.length ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Personnes bloquées')}</Text>
        {blocks.map((k) => <View key={k.id} style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.p, { flex: 1 }]}>{k.label}</Text>
          <Link label={tr("Débloquer")} onPress={() => runMine(async () => { await api('DELETE', `/blocks/${k.id}`); await loadBlocks(); void refreshMap().catch(() => {}); })} />
        </View>)}
      </View> : null}
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('À propos')}</Text>
        <Link label={tr('Comment ça marche')} onPress={() => { resetTips(); navigate('presentation'); }} />
        <Link label={tr("Conditions d'utilisation")} onPress={() => navigate('conditions')} />
        <Link label={tr("Confidentialité")} onPress={() => navigate('confidentialite')} />
        <Link label={tr("Mentions légales")} onPress={() => navigate('mentions')} />
        <Link label={tr("Le site bouteilleocean.com")} onPress={() => Linking.openURL(SITE_URL)} />
        <Link label={tr('Nous écrire')} onPress={() => Linking.openURL(`mailto:${MAIL}`).catch(() => {})} />
        {INSTAGRAM ? <Link label={tr('Instagram')} onPress={() => Linking.openURL(instagramUrl(INSTAGRAM))} /> : null}
      </View>
    </Page>
  );
}
