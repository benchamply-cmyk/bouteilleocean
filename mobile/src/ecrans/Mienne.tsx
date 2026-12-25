import { useEffect, useState } from 'react';
import { Image, Share, Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import { motifLabel } from '../../../core/textes.ts';
import type { MyBottle } from '../../../core/types.ts';
import { Signaler } from '../accord';
import { api, fileUrl, SITE } from '../api';
import { block } from '../blocage';
import { myKnown, refreshMine } from '../carte';
import { Files } from '../lettre';
import { sawNews } from '../nouvelles';
import { PhotoLieu, placeText } from '../lieu';
import type { Props } from '../nav';
import { Depart } from '../affiche';
import { Moment } from './Ecrire';
import { Button, C, Confirm, day, Field, Link, Page, Paper, S, Status, T, useSay } from '../ui';
import { tr } from '../../../core/langue.ts';

type Entry = { id: string; name: string; note: string; photo: string | null; found_at: string; account: boolean };

/** Mots de ceux qui ont trouvé la bouteille, lus par l'auteur seulement. */
function LogBook({ id }: { id: string }) {
  const [log, setLog] = useState<Entry[]>([]), [say, , run] = useSay();
  const load = () => run(async () => setLog((await api<{ log: Entry[] }>('GET', `/bottles/${id}/log`)).log));
  useEffect(() => { void load(); }, [id]);
  return (
    <View>
      <Text accessibilityRole="header" style={T.h2}>{tr('Qui l\'a trouvée')}</Text><Status say={say} />
      {log.map((e) => <View key={e.id} style={S.rangee}>
        <Text style={T.nom}>{e.name || tr('Quelqu\'un')}</Text>{e.note ? <Text style={T.lettre}>{e.note}</Text> : null}
        {e.photo ? <Image source={{ uri: fileUrl(e.photo) }} accessibilityLabel={tr("Photo laissée dans la bouteille")} resizeMode="cover" style={{ width: 220, height: 165, backgroundColor: C.trait }} /> : null}
        <Text style={T.doux}>{tr`Le ${day(e.found_at)}`}</Text>
        {e.name || e.note || e.photo ? <View style={[S.ligne, { flexWrap: 'wrap' }]}>
          <Link label={tr("Retirer ce mot")} onPress={() => run(async () => { await api('DELETE', `/bottles/${id}/log/${e.id}`); await load(); })} />
          {e.account ? <Confirm label={tr("Bloquer")} sure={tr("Bloquer cette personne ?")} act={() => run(async () => { await block({ find_id: e.id }); await load(); })} /> : null}
        </View> : null}
        {e.name || e.note || e.photo ? <Signaler label={tr("Signaler")} what="mot" send={(r) => api('POST', `/bottles/${id}/log/${e.id}/report`, r)} sent={load} /> : null}
      </View>)}
    </View>
  );
}

/** Aperçu et date de fin d'une bouteille déjà jetée. */
function Corriger({ b, done }: { b: MyBottle; done: () => Promise<void> }) {
  const [on, setOn] = useState(false), [preview, setPreview] = useState(b.preview), [ends, setEnds] = useState(b.expires_at), [say, , run] = useSay();
  if (!on) return <Link label={tr("Corriger cette bouteille")} onPress={() => { setPreview(b.preview); setEnds(b.expires_at); setOn(true); }} />;
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Corriger cette bouteille')}</Text>
      <Text style={T.doux}>{tr('Son message ne change plus.')}</Text>
      {b.visibility === 'publique' ? <Field label={tr("Aperçu sur la carte")} multiline maxLength={280} value={preview} onChangeText={setPreview} /> : null}
      <Moment label={tr("Disparaît")} empty={tr("Jamais. Choisir une date")} value={ends ? new Date(ends) : null} onChange={(t) => setEnds(t?.toISOString() ?? null)} />
      <Status say={say} />
      <Button kind="contour" label={tr("Enregistrer")} onPress={() => run(async () => { await api('PATCH', `/bottles/${b.id}`, { ...(b.visibility === 'publique' ? { preview } : {}), expires_at: ends }); await done(); setOn(false); })} />
      <Link label={tr("Annuler")} onPress={() => setOn(false)} />
    </View>
  );
}

export function Mienne({ route, navigation }: Props<'mienne'>) {
  const { id, just } = route.params;
  const [b, setB] = useState(() => myKnown().find((q) => q.id === id)), [say, , run] = useSay();
  const reload = async () => { const next = (await refreshMine()).find((q) => q.id === id); setB(next); if (next) sawNews(next); };
  useEffect(() => { void run(reload); }, [id]);
  if (!b) return <Page><Status say={say ?? { text: tr('Chargement…') }} /></Page>;
  const pub = b.visibility === 'publique', open = Date.parse(b.arrives_at!) <= Date.now();
  const url = `${SITE}${pub ? `/carte/${b.id}` : `/b/${b.secret}`}`;
  return (
    <Page>
      {just ? <Depart text={tr('Par\ntie')} label={tr("Elle est partie.")} /> : <Depart text={b.title || tr`Bouteille n° ${b.num}`} max={76} />}
      {b.suspended ? <Text style={T.erreur}>{tr`Cette bouteille a été signalée. Elle est retirée en attendant une vérification. Motif : ${motifLabel(b.motif ?? '')}.`}</Text> : null}
      <Text style={T.p}>{b.held ? tr('Elle est bien arrivée') : pub ? tr('Elle est sur la carte') : tr`Envoie ce lien ${b.recipient ? tr`à ${b.recipient}` : tr('à la personne de ton choix')}`}. {b.held ? tr('Elle contient un fichier : elle paraîtra sur la carte après une vérification.') : open ? tr('Elle peut déjà être ouverte.') : tr`Elle s'ouvrira le ${day(b.arrives_at!)}.`}</Text>
      <Button big label={tr("Partager le lien")} onPress={() => Share.share({ message: url }).catch(() => {})} />
      <Text selectable numberOfLines={1} style={T.doux}>{url}</Text>
      {b.body || b.files?.length || (just && b.title) ? <Paper>{just && b.title ? <Text style={T.h2}>{b.title}</Text> : null}{b.body ? <Text style={T.lettre}>{b.body}</Text> : null}<Files files={b.files} /></Paper> : null}
      {placeText(b) ? <Text style={T.fort}>{placeText(b)}</Text> : null}
      {b.cover ? <PhotoLieu uri={fileUrl(b.cover.url)} /> : null}
      {b.expires_at ? <Text style={T.p}>{b.status === 'finie' ? tr('Elle a disparu') : tr('Elle disparaît')}{tr` le ${day(b.expires_at)}.`}</Text> : null}
      <Text style={T.doux}>{formatPos({ lat: b.lat!, lon: b.lon! })}. {pub ? (b.found ? tr`Trouvée ${b.found} fois.` : tr('Pas encore trouvée.')) : b.status === 'ouverte' ? tr('Déjà lue.') : tr('Pas encore lue.')}</Text>
      {pub && b.found ? <LogBook id={b.id} /> : null}
      {b.suspended || b.status === 'finie' ? null : <Corriger b={b} done={reload} />}
      <Button kind="contour" label={tr("En écrire une autre")} onPress={() => navigation.navigate('onglets', { screen: 'ecrire' })} />
    </Page>
  );
}
