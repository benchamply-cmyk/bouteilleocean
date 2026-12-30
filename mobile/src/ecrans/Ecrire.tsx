import { PLACE_ADVICE } from '../../../core/textes.ts';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { randomUUID } from 'expo-crypto';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActionSheetIOS, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import type MapView from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatPos, plusCode, type Point } from '../../../core/geo.ts';
import { enqueue, publish, type Waiting } from '../../../core/outbox.ts';
import { baseOf, hold, release, restore, resume } from '../../../core/reprise.ts';
import { rewrite } from '../../../core/apercu.ts';
import { endOf, ENDS, HINT_M, metres, missing, PLACES, REACH, recap, setEnd, upToDate, warnings, type Ligne } from '../../../core/recap.ts';
import type { Attached, Draft, FileView, Hint, Kind, MyBottle, Place, Shown } from '../../../core/types.ts';
import { Adresse } from '../adresse';
import { api, ApiError, fileUrl } from '../api';
import { myKnown, refreshMine } from '../carte';
import { dropFiles, sendFiles, waiting } from '../envoi';
import { dropFile, keepFile, localFile, shrinkPhoto } from '../fichiers';
import { Invitation } from '../invitation';
import { FileItem } from '../lettre';
import type { Props } from '../nav';
import { PhotoLieu, placeText } from '../lieu';
import { around, Plan, span } from '../plan';
import { locate } from '../position';
import { changed, forget, load, save, session, store } from '../stock';
import { Bandeau, Depart, Titre } from '../affiche';
import { Button, C, Check, day, Field, Link, Options, Page, Paper, S, Status, SurNuit, T_NUIT, useSay, useLook, themed } from '../ui';
import { Surligner } from '../surligner';
import { RollUp, SMALL_BOTTLE, useSheet, SmallBottle, ThrowAway, useCalm, type Box } from '../voyage';
import { ContactField } from '../envoyer';
import { LOCALE, tr } from '../../../core/langue.ts';

const LOCAL = 'brouillon', SIGN = 'signature', VOICE_MAX = 180;
const blank = (): Draft => ({ id: randomUUID(), title: '', body: '', preview: '', shown: ['title', 'from'], recipient: '', lat: null, lon: null, visibility: null, place: null, once: false, hints: [], after_id: '', media: [], spot: '', city: '', opens_at: null, expires_at: null, google: true, reach: REACH[0] });

/** Date choisie. L'iPhone montre son sélecteur dans la page, Android ouvre le sien. */
export function Moment({ label, value, onChange }: { label: string; value: Date; onChange: (d: Date | null) => void }) {
  const { P, T } = useLook();
  const change = () => {
    DateTimePickerAndroid.open({ value, mode: 'date', onChange: (e, d) => {
      if (e.type === 'set' && d) DateTimePickerAndroid.open({ value: d, mode: 'time', is24Hour: true, onChange: (f, t) => { if (f.type === 'set' && t) onChange(t); } });
    } });
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      <View style={[S.ligne, { flexWrap: 'wrap' }]}>
        {Platform.OS === 'ios' ? <DateTimePicker value={value} mode="datetime" display="compact" locale={LOCALE} accentColor={P.plein} onChange={(_, d) => d && onChange(d)} style={{ marginLeft: -10 }} />
              : <Button kind="contour" label={value.toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' })} onPress={change} />}
        <Link label={tr("Retirer")} onPress={() => onChange(null)} />
      </View>
    </View>
  );
}

function Recorder({ done, say }: { done: (uri: string) => Promise<void>; say: (t: string) => void }) {
  const rec = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000 }), state = useAudioRecorderState(rec, 500);
  const on = useRef(false);
  const stop = useCallback(async () => {
    if (!on.current) return;
    on.current = false;
    await rec.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (rec.uri) await done(rec.uri);
  }, [rec, done]);
  const left = Math.max(0, VOICE_MAX - Math.floor(state.durationMillis / 1000));
  useEffect(() => { if (state.isRecording && left === 0) void stop(); }, [left, state.isRecording, stop]);
  // Page quittée : le micro ne reste jamais ouvert.
  useEffect(() => () => { if (on.current) { on.current = false; void setAudioModeAsync({ allowsRecording: false }).catch(() => {}); } }, []);
  const start = async () => {
    if (!(await requestRecordingPermissionsAsync()).granted) return say(tr('Le micro est refusé. Autorise-le pour Bouteille Ocean dans les réglages du téléphone.'));
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await rec.prepareToRecordAsync();
    rec.record();
    on.current = true;
  };
  return <Button kind={state.isRecording ? 'plein' : 'contour'} onPress={state.isRecording ? stop : start} label={state.isRecording ? tr`Arrêter (${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')})` : tr('Enregistrer ma voix')} />;
}

function Picker({ bottle, media, setMedia, sent, setSent }: { bottle: string; media: Attached[]; setMedia: (m: Attached[]) => void; sent: FileView[]; setSent: (s: FileView[]) => void }) {
  const { T } = useLook();
  const [say, setSay, run] = useSay();
  const latest = useRef(media);
  latest.current = media;
  const add = useCallback((kind: Kind, uri: string) => run(async () => { setMedia([...latest.current, await keepFile(kind, uri)]); }), [run, setMedia]);
  const pick = (camera: boolean, kind: 'photo' | 'video') => run(async () => {
    const o: ImagePicker.ImagePickerOptions = { mediaTypes: [kind === 'photo' ? 'images' : 'videos'], videoMaxDuration: 60, videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720 };
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error(tr('L\'appareil photo est refusé. Autorise-le pour Bouteille Ocean dans les réglages du téléphone.'));
    const a = (camera ? await ImagePicker.launchCameraAsync(o) : await ImagePicker.launchImageLibraryAsync(o)).assets?.[0];
    if (!a) return;
    setSay({ text: tr('Préparation…') });
    await add(kind, kind === 'photo' ? await shrinkPhoto(a.uri, a.width, a.height) : a.uri);
    setSay(null);
  });
  const ask = (kind: 'photo' | 'video') => {
    if (Platform.OS !== 'ios') return pick(false, kind);
    return new Promise<void>((ok) => ActionSheetIOS.showActionSheetWithOptions({ options: [kind === 'photo' ? tr('Prendre une photo') : tr('Filmer'), tr('Choisir dans mes photos'), tr('Annuler')], cancelButtonIndex: 2 },
      (i) => { ok(); if (i < 2) void pick(i === 0, kind); }));
  };
  const remove = (a: Attached) => {
    dropFile(a);
    setMedia(latest.current.filter((x) => x.id !== a.id));
    if (session.get()) void api('DELETE', `/bottles/${bottle}/media/${a.id}`).catch(() => {});
  };
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Photo, voix, vidéo')}</Text>
      <Text style={T.doux}>{tr('Cinq fichiers au plus, cachés avec le message. Le lieu de prise de vue est retiré.')}</Text>
      {sent.map((f) => <View key={f.id}><FileItem kind={f.kind} uri={fileUrl(f.url)} /><Link label={tr("Retirer")} onPress={() => run(async () => { await api('DELETE', `/bottles/${bottle}/media/${f.id}`); setSent(sent.filter((x) => x.id !== f.id)); })} /></View>)}
      {media.map((a) => <View key={a.id}><FileItem kind={a.kind} uri={localFile(a).uri} /><Link label={tr("Retirer")} onPress={() => remove(a)} /></View>)}
      {media.length + sent.length < 5 ? <View style={S.actions}>
        <Button kind="contour" label={tr("Ajouter une photo")} onPress={() => ask('photo')} />
        <Recorder done={(uri) => add('voix', uri)} say={(text) => setSay({ text, bad: true })} />
        <Button kind="contour" label={tr("Ajouter une vidéo")} onPress={() => ask('video')} />
      </View> : null}
      <Status say={say} />
    </View>
  );
}

/** Photo du lieu, facultative et unique. Elle attend le réseau avec les autres fichiers. */
export function Cover({ bottle, media, setMedia, sent, setSent }: { bottle: string; media: Attached[]; setMedia: (m: Attached[]) => void; sent: FileView | null; setSent: (s: FileView | null) => void }) {
  const [say, , run] = useSay();
  const mine = media.find((a) => a.cover), uri = mine ? localFile(mine).uri : sent ? fileUrl(sent.url) : null;
  const without = () => {
    if (mine) { dropFile(mine); if (session.get()) void api('DELETE', `/bottles/${bottle}/media/${mine.id}`).catch(() => {}); }
    return media.filter((a) => !a.cover);
  };
  const pick = () => run(async () => {
    const a = (await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] })).assets?.[0];
    if (!a) return;
    const kept = await keepFile('photo', await shrinkPhoto(a.uri, a.width, a.height));
    setMedia([...without(), { ...kept, cover: true }]);
  });
  const remove = () => run(async () => {
    if (mine) return setMedia(without());
    await api('DELETE', `/bottles/${bottle}/media/${sent!.id}`);
    setSent(null);
  });
  return (
    <View style={S.bloc}>
      {uri ? <><PhotoLieu uri={uri} /><Link label={tr("Retirer la photo du lieu")} onPress={remove} /></> : null}
      <Button kind="contour" label={uri ? tr('Changer la photo du lieu') : tr('Ajouter une photo du lieu')} onPress={pick} />
      <Status say={say} />
    </View>
  );
}

/** Indices, avec leur distance. */
export function Indices({ hints, onChange }: { hints: Hint[]; onChange: (h: Hint[]) => void }) {
  const { T } = useLook();
  const E = useE();
  return <>
    {hints.map((x, i) => {
      const change = (more: Partial<Hint>) => onChange(hints.map((y, j) => (j === i ? { ...y, ...more } : y)));
      const turn = (by: number) => change({ m: HINT_M[(HINT_M.indexOf(x.m) + by + HINT_M.length) % HINT_M.length] });
      return <View key={i} style={[E.apercu, { gap: 8 }]}>
        <View style={[S.ligne, { justifyContent: 'space-between' }]}>
          <Text style={T.label}>{tr`À moins de ${metres(x.m)}`}</Text>
          <View style={S.ligne}>{([[tr('Plus loin'), '+', -1], [tr('Plus près'), '−', 1]] as const).map(([label, sign, by]) =>
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={x.m === HINT_M.at(by === 1 ? -1 : 0)} onPress={() => turn(by)} style={E.rond}><Text style={T.h2}>{sign}</Text></Pressable>)}</View>
        </View>
        <Field label={tr`Indice ${i + 1}`} maxLength={280} value={x.text} onChangeText={(text) => change({ text })} />
        <Link label={tr("Retirer cet indice")} onPress={() => onChange(hints.filter((_, j) => j !== i))} />
      </View>;
    })}
    {hints.length < 5 ? <Button kind="contour" label={hints.length ? tr('Ajouter un indice') : tr('Ajouter un indice qui se dévoile en approchant')}
      onPress={() => { const nearest = Math.min(...hints.map((x) => x.m), HINT_M[0] + 1); onChange([...hints, { m: HINT_M.find((v) => v < nearest) ?? HINT_M.at(-1)!, text: '' }]); }} /> : null}
  </>;
}

/** Photo du lieu : cachée jusqu'à l'ouverture, sauf si l'auteur coche. */
export function OeilPhoto({ shown, onChange }: { shown: Shown[]; onChange: (s: Shown[]) => void }) {
  const { T } = useLook();
  const on = shown.includes('cover');
  return <View>
    <Check label={tr('Montrer la photo du lieu avant l\'ouverture')} on={on} onPress={() => onChange(on ? shown.filter((k) => k !== 'cover') : [...shown, 'cover'])} />
    <Text style={T.doux}>{tr('Sinon, elle se découvre en ouvrant la bouteille.')}</Text>
  </View>;
}

/** Présence sur Google, avec ce qu'elle change. */
export function SurGoogle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { T } = useLook();
  return <View>
    <Check label={tr("Visible aussi sur Google")} on={on} onPress={() => onChange(!on)} />
    <Text style={T.doux}>{tr('Dans la recherche et dans Google Earth. Si tu l\'éteins plus tard, Google peut la montrer encore quelque temps.')}</Text>
  </View>;
}

function Editor({ start, fresh, base, reset }: { start: Draft & { files?: FileView[]; cover?: FileView | null }; fresh: boolean; /** Contenu enregistré au serveur, pour un brouillon repris. */ base?: string; reset: () => void }) {
  const { P, T } = useLook();
  const E = useE();
  const SHEET = useSheet();
  const { navigate } = useNavigation(), map = useRef<MapView>(null);
  const [d, setD] = useState<Draft>(() => upToDate({ ...blank(), ...start })), [sent, setSent] = useState(start.files ?? []), [cover, setCover] = useState(start.cover ?? null);
  const [name, setName] = useState(() => load(SIGN, ''));
  // Titre et signature sont facultatifs : chacun arrive sur la feuille quand on le demande.
  const [titled, setTitled] = useState(!!d.title), [signed, setSigned] = useState(!!name);
  const opens = d.opens_at ? new Date(d.opens_at) : null, [dated] = useState(d.expires_at);
  // App fermée par le téléphone pendant qu'on était dans Maps : l'étape et la recherche en cours sont gardées avec le reste.
  const [left] = useState(() => resume(store, d.id)), [asked, setAsked] = useState(left?.asked ?? '');
  const [kept, setKept] = useState<Waiting<Draft> | null>(null);
  const [say, setSay, run] = useSay(), [where, setWhere, runWhere] = useSay();
  const put = useCallback((more: Partial<Draft>) => setD((x) => ({ ...x, ...more })), []);
  const done = useRef(false);
  useEffect(() => { if (fresh && !done.current) save(LOCAL, d); }, [d, fresh]);
  useEffect(() => { save(SIGN, name); }, [name]);
  useEffect(() => {
    if (!session.get()) return;
    if (!load(SIGN, '')) api<{ name: string }>('GET', '/me').then((m) => { setName((n) => n || m.name); if (m.name) setSigned(true); }).catch(() => {});
    void refreshMine().catch(() => {});
  }, []);

  const pub = d.visibility === 'publique', shows = (k: Shown) => d.shown.includes(k);
  const point = d.lat === null || d.lon === null ? null : { lat: d.lat, lon: d.lon };
  const setPoint = (p: Point, km = 0) => {
    const lat = Number(p.lat.toFixed(6)), lon = Number(p.lon.toFixed(6));
    put({ lat, lon });
    if (km) map.current?.animateToRegion(around(p, Math.max(km, span(d.place))));
  };
  const seenPlace = placeText({ spot: d.place === 'exacte' ? d.spot : '', city: d.place === 'exacte' || d.place === 'quartier' ? d.city : '' });
  const here = () => runWhere(async () => { setWhere({ text: tr('Recherche de ta position…') }); const f = await locate(); setAsked(''); setPoint(f, 1); setWhere({ text: tr`Position trouvée, à ${Math.round(f.accuracy)} m près.` }); });

  /** Étapes possibles avant celle-ci : mes bouteilles publiques, même encore en attente de réseau. */
  const before: [string, string, boolean][] = [
    ...myKnown().filter((b) => b.visibility === 'publique' && b.thrown_at && b.status !== 'finie').map((b): [string, string, boolean] => [b.id, b.title || tr`Bouteille n° ${b.num}`, b.once]),
    ...waiting().filter((w) => w.draft.visibility === 'publique').map((w): [string, string, boolean] => [w.draft.id, w.draft.title || tr('Sans titre'), w.draft.once])].filter(([id]) => id !== d.id);

  const filled = d.media.some((m) => !m.cover) || sent.length > 0, hasCover = !!cover || d.media.some((m) => m.cover);
  const [row, setRow] = useState<Ligne | null>(d.visibility ? null : 'qui');
  const alerts = warnings(d, { afterOnce: before.some(([id, , once]) => id === d.after_id && once) });

  // Trois temps : la feuille, l'endroit, puis le récapitulatif. `rolling` est la place de la feuille pendant qu'elle se roule.
  const [part, setPart] = useState<1 | 2 | 3>(left?.step ?? 1), [rolling, setRolling] = useState<Box | null>(null), [landed, setLanded] = useState<(() => void) | null>(null);
  const calm = useCalm(), inset = useSafeAreaInsets(), root = useRef<ComponentRef<typeof View>>(null), sheet = useRef<ComponentRef<typeof View>>(null), head = fresh ? inset.top + 16 : 20, under = fresh ? inset.top : 0;
  // Photo sous la barre d'état : l'heure et la batterie passent en blanc.
  const light = useIsFocused() && fresh ? <StatusBar style="light" /> : null, { width: wide } = useWindowDimensions();
  const turn = (to: 1 | 2 | 3) => { setSay(null); setPart(to); };
  const count = <Text style={T.label}>{tr`${part} sur 3`}</Text>;
  const roll = () => {
    if (!d.body.trim() && !filled) return setSay({ text: tr('Écris un mot, ou ajoute un fichier, avant de rouler la feuille.'), bad: true });
    if (calm) return turn(2);
    root.current?.measureInWindow((x0, y0) => sheet.current?.measureInWindow((x, y, width, height) => setRolling({ x: x - x0, y: y - y0, width, height })));
  };
  const next = () => {
    if (!point) return setSay({ text: tr('Choisis un endroit sur la carte.'), bad: true });
    if (!d.place) return setSay({ text: tr('Choisis la position montrée.'), bad: true });
    turn(3);
  };
  const launch = () => (calm ? Promise.resolve() : new Promise<void>((ok) => setLanded(() => ok)));

  useEffect(() => { if (!done.current) hold(store, { id: d.id, step: part, asked, ...(fresh ? {} : { base, draft: d }) }); }, [d, part, asked, fresh, base]);
  const finish = () => { done.current = true; release(store); if (fresh) forget(LOCAL); };
  const cast = () => run(async () => {
    const wrong = missing(d, filled);
    if (wrong) { if (!d.visibility) setRow('qui'); throw new Error(wrong); }
    // Le lieu et l'heure sont ceux du dépôt, même si l'envoi attend le réseau.
    const w: Waiting<Draft> = { draft: d, opens_at: d.opens_at, expires_at: d.expires_at, name, dropped_at: new Date().toISOString() };
    try {
      if (!session.get()) throw new ApiError(0, '');
      setSay({ text: tr('La bouteille part…') });
      const b = await publish(api, w, () => sendFiles(d, (text) => setSay({ text }))) as MyBottle;
      finish();
      dropFiles(d);
      setSay(null);
      await launch();
      void refreshMine().catch(() => {});
      reset();
      navigate('mienne', { id: b.id, just: true });
    } catch (e) {
      if (!(e instanceof ApiError) || (e.status !== 0 && e.status !== 401)) throw e;
      enqueue(store, w);
      finish();
      changed();
      await launch();
      setKept(w);
    }
  });
  const later = () => run(async () => {
    if (!session.get()) return navigate('connexion');
    if (name.trim()) await api('PATCH', '/me', { name });
    await api('PUT', `/bottles/${d.id}`, d);
    await sendFiles(d, (text) => setSay({ text }));
    finish();
    dropFiles(d);
    reset();
    navigate('onglets', { screen: 'carnet', params: { part: 'jetees' } });
  });

  /** Réglages de chaque ligne du récapitulatif. L'endroit se change à l'étape d'avant. */
  const edit: Partial<Record<Ligne, () => ReactNode>> = {
    qui: () => <>
      <Options value={d.visibility} onPick={(visibility) => { put({ visibility }); if (visibility === 'publique') setRow(null); }} list={[['publique', tr('À trouver sur la carte'), tr('Visible de tous. Il faut aller sur place pour l\'ouvrir.')], ['privee', tr('Pour quelqu\'un, par un lien'), tr('Absente de la carte. Seul le lien permet de la lire.')]]} />
      {d.visibility === 'privee' ? <Field label={tr("Son prénom")} maxLength={60} value={d.recipient} onChangeText={(recipient) => put({ recipient })} /> : null}
      {d.visibility === 'privee' ? <ContactField id={d.id} recipient={d.recipient} onRecipient={(recipient) => put({ recipient })} /> : null}
    </>,
    vu: () => <>
      <Surligner d={d} put={put} />
      {([['title', tr('Montrer le titre')], ['from', tr('Montrer ma signature')]] as [Shown, string][]).filter(([k]) => (k === 'title' ? d.title : name).trim()).map(([k, label]) =>
        <Check key={k} label={label} on={shows(k)} onPress={() => put({ shown: shows(k) ? d.shown.filter((x) => x !== k) : [...d.shown, k] })} />)}
      <Text style={T.label}>{tr('Sur la carte')}</Text>
      <SurNuit.Provider value><View style={[E.apercu, { backgroundColor: C.nuit }]}>
          <Text style={T_NUIT.nom}>{(shows('title') && d.title) || tr('Bouteille n° …')}</Text>
          {seenPlace ? <Text style={T_NUIT.label}>{seenPlace}</Text> : null}
          {shows('from') && name ? <Text style={T_NUIT.doux}>{tr`Par ${name}`}</Text> : null}
          <Text numberOfLines={6} style={[T.lettre, { color: C.blanc }]}>{(shows('body') ? d.body : d.preview) || tr('Aucun aperçu')}</Text>
          {shows('body') ? null : <Text style={T_NUIT.doux}>{tr('La suite se lit sur place.')}</Text>}
      </View></SurNuit.Provider>
    </>,
    ouverture: () => <>
      {pub ? <Options value={String(d.reach)} onPick={(m) => put({ reach: Number(m) })} list={REACH.map((m): [string, string] => [String(m), tr`À moins de ${metres(m)}`])} /> : null}
      <Options value={opens ? 'date' : 'maintenant'} list={[['maintenant', tr('S\'ouvre tout de suite')], ['date', tr('S\'ouvre à une date')]]}
        onPick={(v) => put({ opens_at: v === 'maintenant' ? null : d.opens_at ?? new Date(Date.now() + 86_400_000).toISOString() })} />
      {opens ? <Moment label={tr('Date et heure d\'ouverture')} value={opens} onChange={(t) => put({ opens_at: t?.toISOString() ?? null })} /> : null}
    </>,
    // Une date de fin ne se choisit plus : un brouillon qui en a une la garde tant qu'on ne choisit pas autre chose.
    fin: () => <Options value={endOf(d)} onPick={(e) => put(setEnd(e, dated))} list={[...ENDS, ...(dated ? [['date', tr`Le ${day(dated)}`] as ['date', string]] : [])]} />,
    jeu: () => <>
      <Indices hints={d.hints} onChange={(hints) => put({ hints })} />
      {d.place !== 'exacte' && d.hints.length ? <Text style={T.doux}>{tr('La carte montre une zone : les distances des indices se comptent depuis son bord, et tous sont dévoilés à l\'intérieur.')}</Text> : null}
      {before.length ? <><Text style={T.label}>{tr('Elle apparaît')}</Text>
        <Options value={before.some(([id]) => id === d.after_id) ? d.after_id : ''} onPick={(after_id) => put({ after_id })} list={[['', tr('Tout de suite, sur la carte')], ...before.map(([id, t]): [string, string] => [id, tr`Seulement après avoir ouvert « ${t} »`])]} /></> : null}
    </>,
    lieu: () => <>
      <Field label={tr("Nom du lieu (facultatif)")} maxLength={80} placeholder={tr("Plage du Moulin Blanc")} value={d.spot} onChangeText={(spot) => put({ spot })} />
      <Field label={tr("Ville (facultatif)")} maxLength={80} placeholder={tr("Brest")} value={d.city} onChangeText={(city) => put({ city })} />
      <Text style={T.doux}>{!pub ? tr('La personne qui reçoit le lien les verra en ouvrant la bouteille.')
        : d.place === 'exacte' ? !d.google ? tr('Le nom et la ville sont visibles de tous sur la carte.') : tr('Le nom et la ville sont visibles de tous sur la carte. Google peut aussi les montrer dans ses résultats.')
        : d.place === 'quartier' ? tr('La carte montre une zone : seule la ville est visible de tous. Le nom et la photo se découvrent à l\'ouverture.')
        : tr('La carte montre une grande zone : le nom, la ville et la photo se découvrent à l\'ouverture.')}</Text>
      <Cover bottle={d.id} media={d.media} setMedia={(media) => put({ media })} sent={cover} setSent={setCover} />
      {pub && d.place === 'exacte' && hasCover ? <OeilPhoto shown={d.shown} onChange={(shown) => put({ shown })} /> : null}
    </>,
    google: () => <SurGoogle on={d.google} onChange={(google) => put({ google })} />,
  };

  if (kept) return (
    <Page top={fresh}>
      {light}
      <Depart text={session.get() ? tr('Jetée') : tr('Elle attend ta connexion')} max={70} under={under} />
      <Text style={T.p}>{tr`Ta bouteille est gardée sur ce téléphone, avec l'endroit et l'heure où tu l'as jetée. ${session.get() ? tr('Elle partira au retour du réseau.') : tr('Elle partira dès que tu seras connecté à ton compte.')}`}</Text>
      <Text style={T.doux}>{tr`${formatPos({ lat: kept.draft.lat!, lon: kept.draft.lon! })}. App fermée, c'est le téléphone qui choisit le moment de l'envoi. Ouvre l'app pour l'envoyer tout de suite.`}</Text>
      {session.get() ? null : <Button label={tr("Me connecter")} onPress={() => navigate('connexion')} />}
      <Button kind="contour" label={tr("En écrire une autre")} onPress={reset} />
      <Button kind="contour" label={tr("Voir mes bouteilles jetées")} onPress={() => { reset(); navigate('onglets', { screen: 'carnet', params: { part: 'jetees' } }); }} />
    </Page>
  );

  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }}>
    {part === 1 ? <Page key="feuille" top={fresh}>
      {light}
      <Bandeau photo="houle" height={264} under={under}><Text style={T_NUIT.label}>{tr`${1} sur 3`}</Text><Titre text={tr("Écris ici")} max={100} color={C.jaune} />
        <Invitation covered={70} text={tr('Pendant la bêta, jeter une bouteille est réservé aux invités. Sans compte, ton texte reste sur cet appareil.')} /></Bandeau>
      <View ref={sheet} collapsable={false} style={{ marginTop: -70 }}><Paper>
        {titled ? <TextInput testID="titre" accessibilityLabel={tr("Titre")} autoFocus={!d.title} placeholder={tr("Ton titre")} placeholderTextColor={P.efface} maxLength={120} multiline scrollEnabled={false} submitBehavior="blurAndSubmit" value={d.title} onChangeText={(title) => put({ title: title.replace(/\n+/g, ' ') })} style={SHEET.titre} /> : null}
        <TextInput testID="message" accessibilityLabel={tr("Message")} placeholder={tr("Écris ce que tu veux…")} placeholderTextColor={P.efface} multiline scrollEnabled={false} maxLength={5000} value={d.body} onChangeText={(body) => setD((x) => ({ ...x, ...rewrite(x, body) }))} style={SHEET.corps} />
        {signed ? <TextInput accessibilityLabel={tr("Signature, la même pour toutes tes bouteilles")} autoFocus={!name} placeholder={tr("Ta signature")} placeholderTextColor={P.efface} maxLength={60} value={name} onChangeText={setName} style={[T.signature, { padding: 0 }]} /> : null}
      </Paper></View>
      {titled && signed ? null : <View style={[S.ligne, { flexWrap: 'wrap', gap: 22 }]}>
        {titled ? null : <Link label={tr("Ajouter un titre")} onPress={() => setTitled(true)} />}
        {signed ? null : <Link label={tr("Signer")} onPress={() => setSigned(true)} />}
      </View>}

      <Picker bottle={d.id} media={d.media.filter((a) => !a.cover)} setMedia={(media) => put({ media: [...media, ...d.media.filter((a) => a.cover)] })} sent={sent} setSent={setSent} />

      <Text style={T.doux}>{tr('Une fois jetée, son message ne change plus.')}</Text>
      <Status say={say} />
      <Button big label={tr("Rouler la feuille")} onPress={roll} />
      <Button kind="contour" label={tr("Garder en brouillon")} onPress={later} />
    </Page> : part === 2 ? <Page key="voyage" top={fresh}>
      <View style={[S.ligne, { alignItems: 'flex-start', gap: 16 }]}>
        <SmallBottle hidden={!!rolling} />
        <View style={{ flex: 1 }}>{count}<Titre text={tr("Où la jeter ?")} room={wide - 104} /><Text style={T.doux}>{tr('Ton message est dans la bouteille.')}</Text><Link label={tr("Dérouler la feuille")} onPress={() => turn(1)} /></View>
      </View>

      <View style={S.bloc}>
        <Adresse text={asked} onText={setAsked} onPlace={(p, km) => { setWhere(null); setPoint(p, km); }} />
        <Button kind="contour" label={tr("Ici, où je suis")} onPress={here} />
        <View style={{ height: 300, overflow: 'hidden' }}>
          <Plan ref={map} pins={point ? [{ id: d.id, ...point, label: d.title || tr('Ta bouteille'), place: d.place }] : []} onPress={(e) => { const c = e.nativeEvent.coordinate; setWhere(null); setAsked(''); setPoint({ lat: c.latitude, lon: c.longitude }); }}
            initialRegion={point ? around(point, span(d.place)) : { latitude: 40, longitude: -5, latitudeDelta: 60, longitudeDelta: 60 }} />
        </View>
        <Status say={where} />
        {point ? <Text style={T.doux}>{tr`${formatPos(point)}. Code plus : ${plusCode(point)}. `.trim()}</Text>
          : <Text style={T.doux}>{tr('Cherche une adresse, touche la carte, ou utilise ta position.')}</Text>}
        <Text style={T.label}>{tr('Position montrée')}</Text>
        <Options<Place> value={d.place} onPick={(place) => put({ place })} list={PLACES} />
        <Text style={T.doux}>{PLACE_ADVICE}</Text>
      </View>
      <Status say={say} />
      <Button big label={tr("Continuer")} onPress={next} />
      <Button kind="contour" label={tr("Garder en brouillon")} onPress={later} />
    </Page> : <Page key="avant" top={fresh}>
      <View>{count}<Titre text={tr("Avant de jeter")} max={60} /><Link label={tr("Revenir à l'endroit")} onPress={() => turn(2)} /></View>
      <View style={{ marginHorizontal: -20, backgroundColor: P.feuille }}>
        {recap(d, { name, cover: hasCover }, day).map(([k, title, value]) => {
          const on = row === k;
          return <View key={k} style={{ borderBottomWidth: 2, borderBottomColor: P.trait }}>
            <Pressable testID={`ligne-${k}`} accessibilityRole="button" accessibilityState={k === 'endroit' ? undefined : { expanded: on }} onPress={() => (k === 'endroit' ? turn(2) : setRow(on ? null : k))}
              style={({ pressed }) => [S.ligne, { paddingHorizontal: 20, paddingVertical: 12, minHeight: 60, opacity: pressed ? 0.6 : 1 }]}>
              <View style={{ flex: 1 }}><Text style={T.doux}>{title}</Text><Text style={T.label}>{value}</Text></View>
              <Text accessible={false} style={T.h2}>{k === 'endroit' ? '›' : on ? '−' : '+'}</Text>
            </Pressable>
            {on ? <View style={[S.bloc, { paddingHorizontal: 20, paddingBottom: 20 }]}>{edit[k]?.()}</View> : null}
          </View>;
        })}
      </View>
      {alerts.map((t) => <Text key={t} style={[T.p, E.alerte]}>{t}</Text>)}
      <Status say={say} />
      <Button big label={opens ? tr`Jeter, ouverture le ${day(opens.toISOString())}` : tr('Jeter la bouteille')} onPress={cast} />
      <Button kind="contour" label={tr("Garder en brouillon")} onPress={later} />
    </Page>}
    {rolling ? <RollUp sheet={rolling} title={d.title} body={d.body} name={name} to={{ x: 20 + SMALL_BOTTLE.width / 2, y: head + SMALL_BOTTLE.height / 2 }} onRolled={() => turn(2)} onDone={() => setRolling(null)} /> : null}
    {landed ? <ThrowAway onDone={() => { setLanded(null); landed(); }} /> : null}
    </View>
  );
}
const useE = themed((P) => StyleSheet.create({
  apercu: { backgroundColor: P.carte, padding: 16, gap: 4 },
  alerte: { paddingLeft: 12, borderLeftWidth: 4, borderLeftColor: P.bord },
  rond: { width: 44, height: 44, borderRadius: 22, borderWidth: 2.5, borderColor: P.bord, alignItems: 'center', justifyContent: 'center' },
}));

const stored = () => load<Draft | null>(LOCAL, null);
/** Prépare la prochaine étape d'un parcours, en gardant ce qui est déjà écrit. */
export const continueAfter = (id: string): void => save(LOCAL, { ...(stored() ?? blank()), after_id: id, visibility: 'publique' });

export function Ecrire() {
  const nav = useNavigation(), [start, setStart] = useState(() => stored() ?? blank());
  // Une bouteille reprise depuis la file d'attente remplace celle affichée.
  useEffect(() => nav.addListener('focus', () => { const s = stored(); if (s) setStart((x) => (s.id === x.id && s.after_id === x.after_id ? x : s)); }), [nav]);
  return <Editor key={`${start.id} ${start.after_id}`} fresh start={start} reset={() => { forget(LOCAL); setStart(blank()); }} />;
}

export function Brouillon({ route, navigation }: Props<'brouillon'>) {
  const [b, setB] = useState<MyBottle | null>(null), [say, , run] = useSay();
  useEffect(() => { void run(async () => { const f = (await refreshMine()).find((q) => q.id === route.params.id); if (!f) throw new Error(tr('Bouteille introuvable.'));
    // Ouverte par un lien, elle a pu être jetée depuis.
    if (f.status !== 'brouillon') return navigation.replace('mienne', { id: f.id });
    setB(f); }); }, [route.params.id]);
  return b ? <Editor start={restore(store, b)} base={baseOf(b)} fresh={false} reset={() => navigation.goBack()} /> : <Page><Status say={say ?? { text: tr('Chargement…') }} /></Page>;
}
