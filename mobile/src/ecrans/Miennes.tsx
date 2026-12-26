import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import { exportable, KML_FILE, myKml } from '../../../core/kml.ts';
import { motifLabel } from '../../../core/textes.ts';
import { trails } from '../../../core/parcours.ts';
import type { MyBottle } from '../../../core/types.ts';
import { api, SITE } from '../api';
import { myKnown, refreshMine } from '../carte';
import { freshNews, startNews } from '../nouvelles';
import { shareText } from '../fichiers';
import { sending, sendWaiting, takeBack, waiting } from '../envoi';
import { forgetPassage, forgetWord, passages, sendPassages, words } from '../passages';
import { save, session } from '../stock';
import { Affichette, Titre } from '../affiche';
import { Button, C, Confirm, day, Field, Link, moment, Page, S, Status, T, useSay, useStock } from '../ui';
import { tr } from '../../../core/langue.ts';

const STATUS = { brouillon: tr('Brouillon'), en_mer: tr('En mer'), arrivee: tr('Arrivée'), ouverte: tr('Ouverte'), finie: tr('Terminée') };
const state = (b: MyBottle) => (b.suspended ? tr`Signalée, retirée pour vérification. Motif : ${motifLabel(b.motif ?? '')}`
  : b.status === 'brouillon' ? STATUS.brouillon
  : b.held ? tr('En vérification avant de paraître sur la carte')
  : b.status === 'finie' ? tr`${STATUS.finie} le ${day(b.expires_at!)}`
  : tr`${b.visibility === 'publique' ? (b.found ? tr`Trouvée ${b.found} fois` : tr('Sur la carte')) : STATUS[b.status]}, jetée le ${day(b.thrown_at!)}`);

/** Fichier Google Earth, avec une liste relue à l'instant. Sur Android, le site le donne, comme la copie des données. */
async function exportKml(): Promise<void> {
  if (Platform.OS !== 'ios') { await Linking.openURL(`${SITE}/mes-bouteilles`); return; }
  await shareText(KML_FILE, myKml(await refreshMine()));
}

export function Miennes() {
  const { navigate } = useNavigation();
  useStock();
  const token = session.get(), queue = waiting(), stops = passages(), notes = words();
  const [bottles, setBottles] = useState(myKnown), [link, setLink] = useState(''), [say, setSay, run] = useSay(), [bad, , runLink] = useSay(), [told, , runEarth] = useSay();
  const fresh = token ? freshNews() : {};
  const paths = token ? trails(bottles) : [];
  const load = useCallback(() => run(async () => { setBottles(myKnown()); if (session.get()) { const list = await refreshMine(); startNews(list); setBottles(list); } }), [run]);
  // Relue quand une bouteille est partie, pas à chaque avancée d'un envoi.
  useFocusEffect(useCallback(() => { void load(); }, [load, token, queue.length]));
  const send = () => run(async () => { await Promise.all([sendWaiting(), sendPassages()]); setSay([...waiting(), ...passages(), ...words()].some((w) => !w.error) ? { text: tr('Pas encore de réseau suffisant. L\'envoi reprendra tout seul.') } : null); });
  const read = () => runLink(async () => {
    const secret = /(?:\/b\/|^)([A-Za-z0-9_-]{20,64})\/?$/.exec(link.trim())?.[1];
    if (!secret) throw new Error(tr('Ce lien ne ressemble pas à celui d\'une bouteille.'));
    setLink('');
    navigate('lettre', { secret });
  });
  return (
    <Page top>
      <View><Titre text={tr("Mes bouteilles")} max={56} /><Link label={tr("Réglages")} onPress={() => navigate('reglages')} /></View>
      {queue.length + stops.length + notes.length ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('En attente de réseau')}</Text>
        {queue.map((w) => <View key={w.draft.id} style={S.rangee}>
          <Text style={T.nom}>{w.draft.title || tr('Sans titre')}</Text>
          <Text style={w.error ? T.erreur : T.doux}>{w.error ? tr`Refusée : ${w.error}` : tr`${formatPos({ lat: w.draft.lat!, lon: w.draft.lon! })}, jetée le ${day(w.dropped_at)}`}</Text>
          {sending(w.draft.id) ? <Text accessibilityLiveRegion="polite" style={T.label}>{sending(w.draft.id)}</Text>
            : <Link label={tr("Reprendre")} onPress={() => { save('brouillon', takeBack(w.draft.id)); navigate('onglets', { screen: 'ecrire' }); }} />}
        </View>)}
        {stops.map((p) => <View key={`p${p.id}`} style={S.rangee}>
          <Text style={T.nom}>{p.title || tr('Une bouteille trouvée')}</Text>
          <Text style={p.error ? T.erreur : T.doux}>{p.error ? tr`Pas ouverte : ${p.error}` : tr`Trouvée sur place le ${moment(p.spots.at(-1)!.at)}, à ouvrir`}</Text>
          <Confirm label={tr("Oublier ce passage")} sure={tr("Oublier pour de bon ?")} act={() => forgetPassage(p.id)} />
        </View>)}
        {notes.map((w) => <View key={`m${w.id}`} style={S.rangee}>
          <Text style={T.nom}>{w.title ? tr`Ton mot pour « ${w.title} »` : tr('Ton mot pour une bouteille')}</Text>
          <Text style={w.error ? T.erreur : T.doux}>{w.error ? tr`Refusé : ${w.error}` : w.note || w.name}</Text>
          <Confirm label={tr("Retirer ce mot")} sure={tr("Retirer pour de bon ?")} act={() => forgetWord(w)} />
        </View>)}
        {queue.length && !token ? <Text style={T.erreur}>{tr('Connecte-toi pour que tes bouteilles partent.')}</Text> : null}
        {token || stops.length + notes.length ? <Button kind="contour" label={tr("Envoyer maintenant")} onPress={send} /> : null}
      </View> : null}
      <Status say={say} />
      {!token ? <View style={S.bloc}><Text style={T.p}>{tr('Connecte-toi pour jeter des bouteilles et les retrouver ici, comme sur le site.')}</Text><Button label={tr("Me connecter")} onPress={() => navigate('connexion')} /></View>
        : bottles.length ? <View>{bottles.map((b) => (
            <View key={b.id} style={S.rangee}>
              <Pressable accessibilityRole="button" onPress={() => navigate(b.status === 'brouillon' ? 'brouillon' : 'mienne', { id: b.id })} style={S.ligne}>
                <Affichette id={b.id} width={58} />
                <View style={{ flex: 1 }}><Text style={T.nom}>{b.title || (b.num ? tr`Bouteille n° ${b.num}` : tr('Sans titre'))}</Text><Text style={T.doux}>{state(b)}</Text>{fresh[b.id] ? <Text style={[T.label, { alignSelf: 'flex-start', paddingHorizontal: 8, backgroundColor: C.nuit, color: C.blanc, fontSize: 14 }]}>{tr('Nouveau')}</Text> : null}</View>
              </Pressable>
              {b.suspended ? null : <Confirm label={tr("Supprimer")} sure={tr("Supprimer pour toujours ?")} act={() => run(async () => { await api('DELETE', `/bottles/${b.id}`); setBottles(await refreshMine()); })} />}
            </View>))}</View>
        : <View style={[S.bloc, { alignItems: 'flex-start' }]}><Text style={T.p}>{tr('Aucune bouteille pour l\'instant.')}</Text><Button label={tr("Écrire la première")} onPress={() => navigate('onglets', { screen: 'ecrire' })} /></View>}
      {paths.length ? <View>
        <Text accessibilityRole="header" style={T.h2}>{tr('Mes parcours')}</Text>
        {paths.map((t) => <Pressable key={t[0].b.id} accessibilityRole="button" onPress={() => navigate('parcours', { id: t[0].b.id })} style={S.rangee}>
          <Text style={T.nom}>{t[0].b.title || tr`Bouteille n° ${t[0].b.num}`}</Text><Text style={T.doux}>{t.length}{tr` étapes, ${t[0].b.found} départ${t[0].b.found > 1 ? 's' : ''}`}</Text>
        </Pressable>)}
      </View> : null}
      {token && exportable(bottles).length ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Mes bouteilles dans Google Earth')}</Text>
        <Text style={T.doux}>{tr('Un fichier avec le titre, la date et la position exacte de tes bouteilles jetées, privées comprises : garde-le pour toi. Dans Google Earth, retire l\'import précédent avant d\'importer ce fichier.')}</Text>
        <Status say={told} />
        <Button kind="contour" label={tr("Exporter mes bouteilles")} onPress={() => runEarth(exportKml)} />
      </View> : null}
      <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('On t\'a envoyé un lien ?')}</Text>
        <Field label={tr("Colle-le ici")} value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} placeholder="https://bouteilleocean.com/b/…" onSubmitEditing={read} />
        <Status say={bad} />
        <Button kind="contour" label={tr("Ouvrir la bouteille")} disabled={!link.trim()} onPress={read} />
      </View>
    </Page>
  );
}
