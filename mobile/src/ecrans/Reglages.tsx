import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Linking, Switch, Text, View } from 'react-native';
import { ALERT_M } from '../../../core/alertes.ts';
import type { Block } from '../../../core/types.ts';
import { Accord } from '../accord';
import { api } from '../api';
import { refreshMap } from '../carte';
import { forget, save, session } from '../stock';
import { newsOn, setNewsOn } from '../nouvelles';
import { alertsOn, allowNotifications, turnAlerts } from '../taches';
import { Button, C, Confirm, Link, Page, S, Status, T, useSay, useStock } from '../ui';

export function Reglages() {
  const { navigate } = useNavigation();
  useStock();
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [say, , run] = useSay(), [mine, , runMine] = useSay();
  const [terms, setTerms] = useState(true), [mail, setMail] = useState(false), [told, , runTold] = useSay();
  const token = session.get(), [blocks, setBlocks] = useState<Block[]>([]);
  const loadBlocks = async () => setBlocks((await api<{ blocks: Block[] }>('GET', '/blocks')).blocks);
  useEffect(() => { if (token) api<{ email: string; terms?: boolean; mail_news?: boolean }>('GET', '/me').then((m) => { setEmail(m.email); setMail(!!m.mail_news); setTerms(m.terms !== false); }).catch(() => {}); if (token) void loadBlocks().catch(() => {}); else setBlocks([]); }, [token]);
  const leave = () => { session.set(null); forget('miennes'); forget('nouvelles-vues'); forget('nouvelles-dites'); forget('passeport'); save('signature', ''); };
  return (
    <Page>
      <View style={S.bloc}>
        <View style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.h2, { flex: 1 }]}>Alertes de proximité</Text>
          <Switch testID="alertes" accessibilityLabel="Alertes de proximité" value={alertsOn()} disabled={busy} trackColor={{ true: C.nuit }}
            onValueChange={(v) => { setBusy(true); void run(() => turnAlerts(v)).finally(() => setBusy(false)); }} />
        </View>
        <Text style={T.doux}>Une notification quand tu passes à moins de {ALERT_M.exacte} m d'une bouteille, même si l'app est fermée. Le calcul se fait sur ton téléphone : ta position n'est envoyée à personne pour ces alertes.</Text>
        <Status say={say} />
        {say?.bad ? <Button kind="contour" label="Ouvrir les réglages du téléphone" onPress={() => Linking.openSettings()} /> : null}
      </View>
      {token ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>Nouvelles de mes bouteilles</Text>
        <View style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.p, { flex: 1 }]}>Une notification quand on en trouve une</Text>
          <Switch testID="nouvelles" accessibilityLabel="Notification quand on trouve une de mes bouteilles" value={newsOn()} trackColor={{ true: C.nuit }}
            onValueChange={(v) => void runTold(async () => { if (v) await allowNotifications(); setNewsOn(v); })} />
        </View>
        <View style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.p, { flex: 1 }]}>Un e-mail, au plus un par jour et par bouteille</Text>
          <Switch accessibilityLabel="E-mail quand on trouve une de mes bouteilles" value={mail} trackColor={{ true: C.nuit }}
            onValueChange={(v) => void runTold(async () => { await api('PATCH', '/me', { mail_news: v }); setMail(v); })} />
        </View>
        <Text style={T.doux}>Le téléphone vérifie de temps en temps, au moment qu'il choisit : la notification peut arriver plusieurs heures après.</Text>
        <Status say={told} />
      </View> : null}
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>Mon compte</Text>
        {token ? <>
          {email ? <Text style={T.doux}>{email}</Text> : null}
          {terms ? null : <Accord done={() => setTerms(true)} />}
          <Link label="Me déconnecter" onPress={async () => { await api('POST', '/logout').catch(() => {}); leave(); }} />
          <Confirm label="Supprimer mon compte" sure="Supprimer le compte et toutes ses bouteilles ?" act={() => runMine(async () => { await api('DELETE', '/me'); leave(); })} />
          <Status say={mine} />
        </> : <Button label="Me connecter" onPress={() => navigate('connexion')} />}
      </View>
      {blocks.length ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>Personnes bloquées</Text>
        {blocks.map((k) => <View key={k.id} style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[T.p, { flex: 1 }]}>{k.label}</Text>
          <Link label="Débloquer" onPress={() => runMine(async () => { await api('DELETE', `/blocks/${k.id}`); await loadBlocks(); void refreshMap().catch(() => {}); })} />
        </View>)}
      </View> : null}
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>À propos</Text>
        <Link label="Conditions d'utilisation" onPress={() => navigate('conditions')} />
        <Link label="Confidentialité" onPress={() => navigate('confidentialite')} />
        <Link label="Mentions légales" onPress={() => navigate('mentions')} />
        <Link label="Le site bouteilleocean.com" onPress={() => Linking.openURL('https://bouteilleocean.com')} />
      </View>
    </Page>
  );
}
