import { memo, useEffect } from 'react';
import { Text, View } from 'react-native';
import { Polyline } from 'react-native-maps';
import { DELAY, type TraceLine } from '../../core/trace.ts';
import { tr } from '../../core/langue.ts';
import { api, LINKS } from './api';
import { traceThing } from '../../core/partage.ts';
import { Partager } from './partager';
import { knownTrace, refreshTrace } from './trace';
import { addHere, forgetTrajet, startTrajet, stopTrajet, trajet } from './trajet';
import { Button, C, Confirm, day, Link, S, Status, useSay, useStock, useLook } from './ui';

/** Trait blanc bordé de nuit : lisible sur la mer, la terre et le satellite. Pointillé : trajet estimé. */
export const Trajet = memo(function Trajet({ lines }: { lines: TraceLine[] }) {
  return <>{lines.flatMap((l, i) => {
    const at = l.points.map(([latitude, longitude]) => ({ latitude, longitude })), dash = l.estimated ? [10, 8] : undefined;
    return [
      <Polyline key={`${i} bord ${at.length}`} coordinates={at} strokeColor={C.nuit} strokeWidth={6} lineDashPattern={dash} zIndex={4} />,
      <Polyline key={`${i} ${at.length}`} coordinates={at} strokeColor={C.blanc} strokeWidth={3} lineDashPattern={dash} zIndex={5} />,
    ];
  })}</>;
});

/** Trajet du bateau : l'enregistrer depuis l'app, le partager, le retirer. */
export function MaTrace() {
  const { T } = useLook();
  useStock();
  const [say, setSay, run] = useSay(), t = knownTrace(), { on, wait } = trajet();
  useEffect(() => { void refreshTrace(true).catch(() => {}); }, []);
  const note = (go: () => Promise<void>, done: string) => run(async () => { setSay({ text: tr('Recherche de ta position…') }); await go(); setSay({ text: trajet().wait.length ? tr('Position gardée sur le téléphone. Elle partira au retour du réseau.') : done }); });
  const record = <>
    <Text style={T.doux}>{on ? tr('Un point est noté à chaque ouverture de l\'app, si le bateau a bougé. Sans réseau, il attend sur le téléphone.') : tr('L\'app peut noter ta position à chaque ouverture, avec ou sans réseau, et dessiner ton trajet sur la carte. Rien en arrière-plan.')}</Text>
    {on ? <>
      <Button label={tr('Ajouter ma position')} onPress={() => note(addHere, tr('Position ajoutée à ton trajet.'))} />
      {wait.length ? <Text style={T.doux}>{wait.length > 1 ? tr`${wait.length} positions attendent le réseau.` : tr('1 position attend le réseau.')}</Text> : null}
      <Link label={tr('Ne plus noter mes positions')} onPress={stopTrajet} />
    </> : <Button label={tr('Enregistrer mon trajet')} onPress={() => note(startTrajet, tr('Ton trajet commence ici.'))} />}
  </>;
  if (!t) return <View style={S.bloc}><Text accessibilityRole="header" style={T.h2}>{tr('La trace de mon bateau')}</Text>{record}<Status say={say} /></View>;
  const act = (method: string, path: string, body?: unknown) => run(async () => { await api(method, path, body); await refreshTrace(true); });
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('La trace de mon bateau')}</Text>
      <Text style={T.doux}>{tr`Mise à jour le ${day(t.updated_at)}. ${t.secret ? tr('Toute personne qui a le lien peut la voir.') : tr('Toi seul la vois, sur la carte, une fois ton compte connecté.')}`}</Text>
      {record}
      {t.secret ? <>
        <Text style={T.doux}>{t.delay ? tr`Le lien ne montre pas les ${t.delay} derniers jours.` : tr('Le lien montre aussi ta dernière position.')}</Text>
        <Partager kind="contour" thing={traceThing(LINKS, t.secret)} />
        <Button kind="contour" label={tr('Arrêter le partage')} onPress={() => act('DELETE', '/trace/partage')} />
      </> : <>
        <Button kind="contour" label={tr`Créer un lien, avec ${DELAY} jours de retard`} onPress={() => act('POST', '/trace/partage', { delay: DELAY })} />
        <Button kind="contour" label={tr('Créer un lien, sans retard')} onPress={() => act('POST', '/trace/partage', { delay: 0 })} />
      </>}
      <Confirm label={tr('Retirer ma trace')} sure={tr('Effacer la trace et son lien ?')} act={() => { forgetTrajet(); return act('DELETE', '/trace'); }} />
      <Status say={say} />
    </View>
  );
}
