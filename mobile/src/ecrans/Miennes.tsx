import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import type { MyBottle } from '../../../core/types.ts';
import { api } from '../api';
import { myKnown, refreshMine } from '../carte';
import { sendWaiting, takeBack, waiting } from '../envoi';
import { save, session } from '../stock';
import { Timbre } from '../timbres';
import { Button, Confirm, day, Field, Link, Page, S, Status, T, useSay, useStock } from '../ui';

const STATUS = { brouillon: 'Brouillon', en_mer: 'En mer', arrivee: 'Arrivée', ouverte: 'Ouverte', finie: 'Terminée' };
const state = (b: MyBottle) => (b.suspended ? 'Signalée, retirée pour vérification'
  : b.status === 'brouillon' ? STATUS.brouillon
  : b.status === 'finie' ? `${STATUS.finie} le ${day(b.expires_at!)}`
  : `${b.visibility === 'publique' ? (b.found ? `Trouvée ${b.found} fois` : 'Sur la carte') : STATUS[b.status]}, jetée le ${day(b.thrown_at!)}`);

export function Miennes() {
  const { navigate } = useNavigation();
  const stock = useStock(), token = session.get(), queue = waiting();
  const [bottles, setBottles] = useState(myKnown), [link, setLink] = useState(''), [say, setSay, run] = useSay(), [bad, , runLink] = useSay();
  const load = useCallback(() => run(async () => { setBottles(myKnown()); if (session.get()) setBottles(await refreshMine()); }), [run]);
  useFocusEffect(useCallback(() => { void load(); }, [load, token, stock]));
  const send = () => run(async () => { await sendWaiting(); setSay(waiting().some((w) => !w.error) ? { text: 'Pas encore de réseau suffisant. L\'envoi reprendra tout seul.' } : null); });
  const read = () => runLink(async () => {
    const secret = /(?:\/b\/|^)([A-Za-z0-9_-]{20,64})\/?$/.exec(link.trim())?.[1];
    if (!secret) throw new Error('Ce lien ne ressemble pas à celui d\'une bouteille.');
    setLink('');
    navigate('lettre', { secret });
  });
  return (
    <Page top>
      <View style={[S.ligne, { justifyContent: 'space-between' }]}><Text accessibilityRole="header" style={[T.h1, { flex: 1 }]}>Mes bouteilles</Text><Link label="Réglages" onPress={() => navigate('reglages')} /></View>
      {queue.length ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>En attente de réseau</Text>
        {queue.map((w) => <View key={w.draft.id} style={S.rangee}>
          <Text style={T.nom}>{w.draft.title || 'Sans titre'}</Text>
          <Text style={w.error ? T.erreur : T.doux}>{w.error ? `Refusée : ${w.error}` : `${formatPos({ lat: w.draft.lat!, lon: w.draft.lon! })}, jetée le ${day(w.dropped_at)}`}</Text>
          <Link label="Reprendre" onPress={() => { save('brouillon', takeBack(w.draft.id)); navigate('onglets', { screen: 'ecrire' }); }} />
        </View>)}
        {token ? <Button kind="contour" label="Envoyer maintenant" onPress={send} /> : <Text style={T.erreur}>Connecte-toi pour qu'elles partent.</Text>}
      </View> : null}
      <Status say={say} />
      {!token ? <View style={S.bloc}><Text style={T.p}>Connecte-toi pour jeter des bouteilles et les retrouver ici, comme sur le site.</Text><Button label="Me connecter" onPress={() => navigate('connexion')} /></View>
        : bottles.length ? <View>{bottles.map((b) => (
            <View key={b.id} style={S.rangee}>
              <Pressable accessibilityRole="button" onPress={() => navigate(b.status === 'brouillon' ? 'brouillon' : 'mienne', { id: b.id })} style={S.ligne}>
                <Timbre b={b} width={56} thrown={b.status !== 'brouillon'} />
                <View style={{ flex: 1 }}><Text style={T.nom}>{b.title || (b.num ? `Bouteille n° ${b.num}` : 'Sans titre')}</Text><Text style={T.doux}>{state(b)}</Text></View>
              </Pressable>
              {b.suspended ? null : <Confirm label="Supprimer" sure="Supprimer pour toujours ?" act={() => run(async () => { await api('DELETE', `/bottles/${b.id}`); setBottles(await refreshMine()); })} />}
            </View>))}</View>
        : <View style={[S.bloc, { alignItems: 'flex-start' }]}><Text style={T.p}>Aucune bouteille pour l'instant.</Text><Button label="Écrire la première" onPress={() => navigate('onglets', { screen: 'ecrire' })} /></View>}
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>On t'a envoyé un lien ?</Text>
        <Field label="Colle-le ici" value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} placeholder="https://bouteilleocean.com/b/…" onSubmitEditing={read} />
        <Status say={bad} />
        <Button kind="contour" label="Ouvrir la bouteille" disabled={!link.trim()} onPress={read} />
      </View>
    </Page>
  );
}
