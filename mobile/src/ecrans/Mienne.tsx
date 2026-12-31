import { randomUUID } from 'expo-crypto';
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import { motifLabel } from '../../../core/textes.ts';
import { PLACES, toFind, upToDate } from '../../../core/recap.ts';
import type { Attached, Draft, MyBottle, Place } from '../../../core/types.ts';
import { Signaler } from '../accord';
import { api, fileUrl, LINKS } from '../api';
import { block } from '../blocage';
import { Garder } from '../garder';
import { myKnown, refreshMine } from '../carte';
import { GuideAuteur } from '../guide';
import { EcrirePhrase } from '../papier';
import { Feuille, Files } from '../lettre';
import { sawNews } from '../nouvelles';
import { PhotoLieu, placeText } from '../lieu';
import type { Props } from '../nav';
import { Depart } from '../affiche';
import { Envoyer } from '../envoyer';
import { Prevenir } from '../prevenir';
import { Partager } from '../partager';
import { bottleThing } from '../../../core/partage.ts';
import { dropFiles, sendFiles } from '../envoi';
import { Voiles } from '../voile';
import { load, SIGN } from '../stock';
import { Cover, Indices, Moment, SurGoogle, Voyager } from './Ecrire';
import { Button, Confirm, day, Field, Link, Options, Page, Paper, S, Status, useSay, useLook, Nom } from '../ui';
import { tr } from '../../../core/langue.ts';

type Entry = { id: string; name: string; note: string; photo: string | null; found_at: string; account: boolean };

/** Mots de ceux qui ont trouvé la bouteille, lus par l'auteur seulement. */
function LogBook({ id, letter }: { id: string; letter: boolean }) {
  const { P, T, L } = useLook();
  const [log, setLog] = useState<Entry[]>([]), [say, , run] = useSay();
  const load = () => run(async () => setLog((await api<{ log: Entry[] }>('GET', `/bottles/${id}/log`)).log));
  useEffect(() => { void load(); }, [id]);
  return (
    <View>
      <Text accessibilityRole="header" style={T.h2}>{letter ? tr('Réponses') : tr('Qui l\'a trouvée')}</Text><Status say={say} />
      {log.map((e) => <View key={e.id} style={L.rangee}>
        <Nom said={e.name} or={tr('Quelqu\'un')} />{e.note ? <Text style={T.lettre}>{e.note}</Text> : null}
        {e.photo ? <Image source={{ uri: fileUrl(e.photo) }} accessibilityLabel={tr("Photo laissée dans la bouteille")} resizeMode="cover" style={{ width: 220, height: 165, borderRadius: 14, backgroundColor: P.trait }} /> : null}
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

/** Ce qui se corrige encore après le jet : tout ce qui entoure la bouteille, jamais son message ni son vrai point. */
function Corriger({ b, done }: { b: MyBottle; done: () => Promise<void> }) {
  const [on, setOn] = useState(false);
  return on ? <Correction b={b} done={done} close={() => setOn(false)} /> : <Link label={tr("Corriger cette bouteille")} onPress={() => setOn(true)} />;
}

function Correction({ b, done, close }: { b: MyBottle; done: () => Promise<void>; close: () => void }) {
  const { T } = useLook();
  const pub = b.visibility === 'publique', [say, setSay, run] = useSay();
  const [d, setD] = useState<Draft>(() => upToDate(b));
  const [media, setMedia] = useState<Attached[]>([]), [cover, setCover] = useState(b.cover ?? null);
  const put = (more: Partial<Draft>) => setD((x) => ({ ...x, ...more }));
  const save = () => run(async () => {
    // Le message et le vrai point n'y sont pas : ils ne changent plus.
    const { preview, shown, parts, files_shown, place, spot, city, expires_at, hints, phrase, google, relay } = d;
    await api('PATCH', `/bottles/${b.id}`, { preview, shown, parts, files_shown, place, spot, city, expires_at, ...(toFind(b) ? { hints, phrase } : {}), ...(pub ? { google, relay } : {}) });
    await sendFiles({ id: b.id, media }, (text) => setSay({ text }));
    dropFiles({ media });
    await done();
    close();
  });
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Corriger cette bouteille')}</Text>
      <Text style={T.doux}>{tr('Son message et son vrai point ne changent plus.')}</Text>
      <Text style={T.label}>{tr('Visible ou caché')}</Text>
      <Voiles d={d} put={put} name={load(SIGN, '')} cover={!!cover || media.some((a) => a.cover)} files={b.files ?? []} />
      <Text style={T.label}>{tr('Position montrée')}</Text>
      <Options<Place> value={d.place!} onPick={(place) => put({ place })} list={PLACES} />
      {b.place === 'exacte' && d.place !== 'exacte' ? <Text style={T.p}>{tr('Le point exact était visible jusqu\'ici : quelqu\'un a pu le garder.')}</Text> : null}
      <Field ecrit label={tr("Nom du lieu (facultatif)")} maxLength={80} value={d.spot} onChangeText={(spot) => put({ spot })} />
      <Field ecrit label={tr("Ville (facultatif)")} maxLength={80} value={d.city} onChangeText={(city) => put({ city })} />
      <Cover bottle={b.id} media={media} setMedia={setMedia} sent={cover} setSent={setCover} />
      {toFind(b) ? <><EcrirePhrase phrase={d.phrase} onChange={(phrase) => put({ phrase })} /><Text style={T.label}>{tr('Indices')}</Text><Indices hints={d.hints} onChange={(hints) => put({ hints })} /></> : null}
      {d.expires_at ? <Moment label={tr("Disparaît")} value={new Date(d.expires_at)} onChange={(t) => put({ expires_at: t?.toISOString() ?? null })} /> : null}
      {pub ? <Voyager on={d.relay} onChange={(relay) => put({ relay })} /> : null}
      {pub ? <SurGoogle on={d.google} onChange={(google) => put({ google })} /> : null}
      <Status say={say} />
      <Button kind="contour" label={tr("Enregistrer")} onPress={save} />
      <Link label={tr("Annuler")} onPress={() => { dropFiles({ media }); close(); }} />
    </View>
  );
}

export function Mienne({ route, navigation }: Props<'mienne'>) {
  const { T } = useLook();
  const { id, just } = route.params;
  const [b, setB] = useState(() => myKnown().find((q) => q.id === id)), [say, , run] = useSay();
  const reload = async () => { const next = (await refreshMine()).find((q) => q.id === id); setB(next); if (next) sawNews(next); };
  useEffect(() => { void run(reload); }, [id]);
  if (!b) return <Page><Status say={say ?? { text: tr('Chargement…') }} /></Page>;
  const pub = b.visibility === 'publique', open = Date.parse(b.arrives_at!) <= Date.now();
  const url = `${LINKS}/carte/${b.id}`;
  const again = () => run(async () => { const next = randomUUID(); await api('POST', `/bottles/${b.id}/again`, { id: next }); navigation.navigate('brouillon', { id: next }); });
  return (
    <Page head={just ? <Depart text={tr('Partie')} label={tr("Elle est partie.")} /> : undefined}>
      {just ? null : <Text accessibilityRole="header" style={T.h1}>{b.title || tr`Bouteille n° ${b.num}`}</Text>}
      {b.suspended ? <Text style={T.erreur}>{tr`Cette bouteille a été signalée. Elle est retirée en attendant une vérification. Motif : ${motifLabel(b.motif ?? '')}.`}</Text> : null}
      <Text style={T.p}>{b.held ? tr('Elle est bien arrivée') : pub ? tr('Elle est sur la carte') : b.onsite ? tr('Elle s\'ouvre sur place, avec son lien') : tr('Elle se lit avec son lien')}. {b.held ? tr('Elle contient un fichier : elle paraîtra sur la carte après une vérification.') : open ? tr('Elle peut déjà être ouverte.') : tr`Elle s'ouvrira le ${day(b.arrives_at!)}.`}</Text>
      {pub ? <><Partager big thing={bottleThing(LINKS, { id: b.id, lat: b.lat!, lon: b.lon!, place: b.place ?? '' })} /><Text selectable numberOfLines={1} style={T.doux}>{url}</Text></>
        : b.suspended || b.status === 'finie' ? null : <Envoyer b={b} />}
      {b.suspended || b.status === 'finie' ? null : <Prevenir />}
      {b.body || b.files?.length || (just && b.title) ? <Paper paper={b.paper}>{just && b.title ? <Nom said={b.title} or="" /> : null}<Feuille o={b} /><Files files={b.files} /></Paper> : null}
      {placeText(b) ? <Text style={T.signature}>{placeText(b)}</Text> : null}
      {b.cover ? <PhotoLieu uri={fileUrl(b.cover.url)} /> : null}
      {b.expires_at ? <Text style={T.p}>{b.status === 'finie' ? tr('Elle a disparu') : tr('Elle disparaît')}{tr` le ${day(b.expires_at)}.`}</Text> : null}
      <Text style={T.doux}>{formatPos({ lat: b.lat!, lon: b.lon! })}. {pub ? (b.found ? tr`Trouvée ${b.found} fois.` : tr('Pas encore trouvée.')) : b.onsite ? (b.found ? tr('Déjà ouverte sur place.') : tr('Pas encore ouverte.')) : b.status === 'ouverte' ? tr('Déjà lue.') : tr('Pas encore lue.')}</Text>
      {!pub && b.onsite && !b.suspended && b.status !== 'finie' ? <GuideAuteur b={b} /> : null}
      {(pub || b.onsite ? b.found : b.words) ? <LogBook id={b.id} letter={!pub && !b.onsite} /> : null}
      {b.trips?.length ? <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Elle voyage')}</Text>
        <Text style={T.p}>{b.trips.length > 1 ? tr`${b.trips.length} personnes l'ont rejetée ailleurs, avec leur mot.` : tr('Une personne l\'a rejetée ailleurs, avec son mot.')}</Text>
        {b.trips.map((t, i) => <Button key={t} kind="contour" label={b.trips!.length > 1 ? tr`Voir sur la carte (${i + 1})` : tr('Voir sur la carte')} onPress={() => navigation.navigate('bouteille', { id: t })} />)}
      </View> : null}
      {b.suspended || b.held ? null : <View style={S.bloc}>
        <Text accessibilityRole="header" style={T.h2}>{tr('Donne-lui une suite')}</Text>
        <Text style={T.doux}>{tr('Reprends son message et ses fichiers, complète-les, puis jette-la au même endroit ou ailleurs. Celle-ci ne bouge pas.')}</Text>
        <Status say={say} />
        <Button kind="contour" label={tr('La jeter à nouveau')} onPress={again} />
      </View>}
      {b.suspended || b.status === 'finie' ? null : <Corriger b={b} done={reload} />}
      {b.suspended ? null : <Garder what={{ id: b.id }} ask={just} />}
      <Button kind="contour" label={tr("En écrire une autre")} onPress={() => navigation.navigate('onglets', { screen: 'ecrire' })} />
    </Page>
  );
}
