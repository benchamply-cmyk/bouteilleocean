import { PLACE_ADVICE } from '../../../core/textes.ts';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { randomUUID } from 'expo-crypto';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActionSheetIOS, Keyboard, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatPos, plusCode, type Point } from '../../../core/geo.ts';
import { enqueue, publish, type Waiting } from '../../../core/outbox.ts';
import { baseOf, hold, release, restore, resume } from '../../../core/reprise.ts';
import { rewrite } from '../../../core/voile.ts';
import { FOLLOWS, RELAY, endOf, ENDS, HINT_M, metres, missing, PLACES, REACH, reaches, reachFor, reachLabel, recap, setEnd, toFind, upToDate, warnings, type Ligne } from '../../../core/recap.ts';
import type { Attached, Draft, FileView, Hint, Kind, MyBottle, Place } from '../../../core/types.ts';
import { Adresse } from '../adresse';
import { api, ApiError, fileUrl } from '../api';
import { myKnown, refreshMine } from '../carte';
import { dropFiles, sendFiles, waiting } from '../envoi';
import { dropFile, keepFile, localFile, shrinkPhoto } from '../fichiers';
import { Garder } from '../garder';
import { Invitation } from '../invitation';
import { FileItem } from '../lettre';
import type { Props } from '../nav';
import { PhotoLieu } from '../lieu';
import { around, Plan, span, type Carte as PlanCarte } from '../plan';
import { locate } from '../position';
import { changed, forget, load, save, session, SIGN, store } from '../stock';
import { Depart } from '../affiche';
import { Bulle, PLUS, usePending } from '../bulles';
import { Prevenir } from '../prevenir';
import { Button, Check, COINS, day, Field, HAUT, Link, Mer, Options, Page, Paper, S, Status, useSay, useLook, themed } from '../ui';
import { ChoixGuide } from '../guide';
import { EcrirePhrase, Papiers } from '../papier';
import { Voiles } from '../voile';
import { RollUp, SMALL_BOTTLE, useSheet, SmallBottle, ThrowAway, useCalm, type Box } from '../voyage';
import { ContactField } from '../envoyer';
import { LOCALE, tr } from '../../../core/langue.ts';

const LOCAL = 'brouillon', VOICE_MAX = 180;
const blank = (): Draft => ({ id: randomUUID(), title: '', body: '', preview: '', shown: ['title', 'from', 'spot', 'city'], parts: [], files_shown: [], onsite: false, recipient: '', lat: null, lon: null, visibility: null, place: null, once: false, hints: [], after_id: '', media: [], spot: '', city: '', opens_at: null, expires_at: null, google: true, reach: REACH[0], relay: false, phrase: null, paper: 'feuille', motion: 'pose' });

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
        <Field ecrit label={tr`Indice ${i + 1}`} maxLength={280} value={x.text} onChangeText={(text) => change({ text })} />
        <Link label={tr("Retirer cet indice")} onPress={() => onChange(hints.filter((_, j) => j !== i))} />
      </View>;
    })}
    {hints.length < 5 ? <Button kind="contour" label={hints.length ? tr('Ajouter un indice') : tr('Ajouter un indice qui se dévoile en approchant')}
      onPress={() => { const nearest = Math.min(...hints.map((x) => x.m), HINT_M[0] + 1); onChange([...hints, { m: HINT_M.find((v) => v < nearest) ?? HINT_M.at(-1)!, text: '' }]); }} /> : null}
  </>;
}

/** Présence sur Google, avec ce qu'elle change. */
export function SurGoogle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { T } = useLook();
  return <View>
    <Check label={tr("Visible aussi sur Google")} on={on} onPress={() => onChange(!on)} />
    <Text style={T.doux}>{tr('Dans la recherche et dans Google Earth. Si tu l\'éteins plus tard, Google peut la montrer encore quelque temps.')}</Text>
  </View>;
}

export function Voyager({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { T } = useLook();
  return <View><Check label={RELAY.label} on={on} onPress={() => onChange(!on)} /><Text style={T.doux}>{RELAY.hint}</Text></View>;
}

function Editor({ start, fresh, base, reset }: { start: Draft & { files?: FileView[]; cover?: FileView | null; follows?: boolean }; fresh: boolean; /** Contenu enregistré au serveur, pour un brouillon repris. */ base?: string; reset: () => void }) {
  const { P, T } = useLook();
  const E = useE();
  const { navigate } = useNavigation(), map = useRef<PlanCarte>(null);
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

  const pub = d.visibility === 'publique', find = toFind(d);
  const point = d.lat === null || d.lon === null ? null : { lat: d.lat, lon: d.lon };
  const setPoint = (p: Point, km = 0) => {
    const lat = Number(p.lat.toFixed(6)), lon = Number(p.lon.toFixed(6));
    put({ lat, lon });
    if (km) map.current?.animateToRegion(around(p, Math.max(km, span(d.place))));
  };
  const here = () => runWhere(async () => { setWhere({ text: tr('Recherche de ta position…') }); const f = await locate(); setAsked(''); setPoint(f, 1); setWhere({ text: tr`Position trouvée, à ${Math.round(f.accuracy)} m près.` }); });

  /** Étapes possibles avant celle-ci : mes bouteilles publiques, même encore en attente de réseau. */
  const before: [string, string, boolean][] = [
    ...myKnown().filter((b) => b.visibility === 'publique' && b.thrown_at && b.status !== 'finie').map((b): [string, string, boolean] => [b.id, b.title || tr`Bouteille n° ${b.num}`, b.once]),
    ...waiting().filter((w) => w.draft.visibility === 'publique').map((w): [string, string, boolean] => [w.draft.id, w.draft.title || tr('Sans titre'), w.draft.once])].filter(([id]) => id !== d.id);

  const inside = [...sent, ...d.media.filter((m) => !m.cover)], filled = inside.length > 0, hasCover = !!cover || d.media.some((m) => m.cover);
  const [row, setRow] = useState<Ligne | null>(d.visibility ? null : 'qui');
  const alerts = warnings(d, { afterOnce: before.some(([id, , once]) => id === d.after_id && once) });

  // Trois sections : la feuille, l'endroit, puis qui peut la lire. Celle qu'on utilise s'ouvre, les autres se réduisent à une ligne. `rolling` est la place de la feuille pendant qu'elle se roule.
  const [part, setPart] = useState<1 | 2 | 3>(left?.step ?? 1), [rolling, setRolling] = useState<Box | null>(null), [landed, setLanded] = useState<(() => void) | null>(null);
  const calm = useCalm(), inset = useSafeAreaInsets(), root = useRef<ComponentRef<typeof View>>(null), sheet = useRef<ComponentRef<typeof View>>(null), scroll = useRef<ComponentRef<typeof ScrollView>>(null), under = fresh ? inset.top : 0;
  const boxes = [useRef<ComponentRef<typeof View>>(null), useRef<ComponentRef<typeof View>>(null), useRef<ComponentRef<typeof View>>(null)], sea = useRef<ComponentRef<typeof View>>(null);
  // L'océan passe sous la barre d'état : l'heure et la batterie sont en blanc.
  const light = useIsFocused() ? <StatusBar style="light" /> : null, { height: tall } = useWindowDimensions();
  // La carte prend la place de ce qu'on fait : grande pour choisir l'endroit, petite pour écrire et publier, réduite à un bord sous le clavier.
  const pending = usePending(part === 1 ? 'message' : 'qui');
  const [typing, setTyping] = useState(false), big = under + Math.round(Math.min(330, tall * 0.38)), room = typing ? under + 44 : part === 2 ? big : under + HAUT.onglet + 24 + (pending ? PLUS : 0);
  const glide = useCallback(() => { if (!calm && Platform.OS === 'ios') LayoutAnimation.configureNext(LayoutAnimation.create(280, 'easeInEaseOut', 'opacity')); }, [calm]);
  useEffect(() => {
    const ios = Platform.OS === 'ios', open = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => { glide(); setTyping(true); }), shut = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => { glide(); setTyping(false); });
    return () => { open.remove(); shut.remove(); };
  }, [glide]);
  const turn = (to: 1 | 2 | 3) => { setSay(null); Keyboard.dismiss(); glide(); setPart(to); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const roll = () => {
    if (!d.body.trim() && !filled) return setSay({ text: tr('Écris un mot, ou ajoute un fichier, avant de rouler la feuille.'), bad: true });
    if (calm) return turn(2);
    Keyboard.dismiss();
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
    // Une bouteille qui voyage reste pour tout le monde.
    qui: () => start.follows ? <Text style={T.p}>{tr('À trouver sur la carte')}</Text> : <>
      <Options value={d.visibility} onPick={(visibility) => { put({ visibility }); if (visibility === 'publique') setRow(null); }} list={[['publique', tr('À trouver sur la carte'), tr('Visible de tous. À ouvrir sur place, sauf si tu choisis « De partout ».')], ['privee', tr('Pour quelqu\'un, par un lien'), tr('Absente de la carte. Le lien permet de la lire de partout, ou seulement sur place.')]]} />
      {d.visibility === 'privee' ? <Field ecrit label={tr("Son prénom")} maxLength={60} value={d.recipient} onChangeText={(recipient) => put({ recipient })} /> : null}
      {d.visibility === 'privee' ? <ContactField id={d.id} recipient={d.recipient} onRecipient={(recipient) => put({ recipient })} /> : null}
    </>,
    vu: () => <Voiles d={d} put={put} name={name} cover={hasCover} files={inside} />,
    ouverture: () => <>
      {pub ? null : <Options value={d.onsite ? 'la' : 'partout'} onPick={(v) => put({ onsite: v === 'la' })} list={[['partout', tr('De partout, avec le lien'), tr('Pour quelqu\'un qui est loin.')], ['la', tr('Seulement sur place'), tr('Le lien montre la bouteille fermée : il faut aller la chercher.')]]} />}
      {find ? <Options value={String(reachFor(d))} onPick={(m) => put({ reach: Number(m) })} list={reaches(d).map((m): [string, string] => [String(m), reachLabel(m)])} /> : null}
      <Options value={opens ? 'date' : 'maintenant'} list={[['maintenant', tr('S\'ouvre tout de suite')], ['date', tr('S\'ouvre à une date')]]}
        onPick={(v) => put({ opens_at: v === 'maintenant' ? null : d.opens_at ?? new Date(Date.now() + 86_400_000).toISOString() })} />
      {opens ? <Moment label={tr('Date et heure d\'ouverture')} value={opens} onChange={(t) => put({ opens_at: t?.toISOString() ?? null })} /> : null}
    </>,
    // Une date de fin ne se choisit plus : un brouillon qui en a une la garde tant qu'on ne choisit pas autre chose.
    fin: () => <Options value={endOf(d)} onPick={(e) => put(setEnd(e, dated))} list={[...ENDS, ...(dated ? [['date', tr`Le ${day(dated)}`] as ['date', string]] : [])]} />,
    jeu: () => <>
      {pub ? null : <ChoixGuide guide={d.guide} onChange={(guide) => put({ guide })} />}
      <EcrirePhrase phrase={d.phrase} onChange={(phrase) => put({ phrase })} />
      <Text style={T.label}>{tr('Indices')}</Text>
      <Indices hints={d.hints} onChange={(hints) => put({ hints })} />
      {d.place !== 'exacte' && d.hints.length ? <Text style={T.doux}>{tr('La carte montre une zone : les distances des indices se comptent depuis son bord, et tous sont dévoilés à l\'intérieur.')}</Text> : null}
      {pub && before.length ? <><Text style={T.label}>{tr('Elle apparaît')}</Text>
        <Options value={before.some(([id]) => id === d.after_id) ? d.after_id : ''} onPick={(after_id) => put({ after_id })} list={[['', tr('Tout de suite, sur la carte')], ...before.map(([id, t]): [string, string] => [id, tr`Seulement après avoir ouvert « ${t} »`])]} /></> : null}
    </>,
    lieu: () => <>
      <Field ecrit label={tr("Nom du lieu (facultatif)")} maxLength={80} placeholder={tr("Plage du Moulin Blanc")} value={d.spot} onChangeText={(spot) => put({ spot })} />
      <Field ecrit label={tr("Ville (facultatif)")} maxLength={80} placeholder={tr("Brest")} value={d.city} onChangeText={(city) => put({ city })} />
      <Cover bottle={d.id} media={d.media} setMedia={(media) => put({ media })} sent={cover} setSent={setCover} />
      <Text style={T.doux}>{tr('Tu choisis plus haut ce qui en est visible ou caché.')}</Text>
    </>,
    voyage: () => <Voyager on={d.relay} onChange={(relay) => put({ relay })} />,
    google: () => <SurGoogle on={d.google} onChange={(google) => put({ google })} />,
  };

  if (kept) return (
    <Page top={fresh} head={<Depart text={session.get() ? tr('Jetée') : tr('Elle attend ta connexion')} />}>
      {light}
      <Text style={T.p}>{tr`Ta bouteille est gardée sur ce téléphone, avec l'endroit et l'heure où tu l'as jetée. ${session.get() ? tr('Elle partira au retour du réseau.') : tr('Elle partira dès que tu seras connecté à ton compte.')}`}</Text>
      <Text style={T.doux}>{tr`${formatPos({ lat: kept.draft.lat!, lon: kept.draft.lon! })}. App fermée, c'est le téléphone qui choisit le moment de l'envoi. Ouvre l'app pour l'envoyer tout de suite.`}</Text>
      {session.get() ? null : <Button label={tr("Me connecter")} onPress={() => navigate('connexion')} />}
      <Prevenir />
      <Garder what={{ id: kept.draft.id }} ask />
      <Button kind="contour" label={tr("En écrire une autre")} onPress={reset} />
      <Button kind="contour" label={tr("Voir mes bouteilles jetées")} onPress={() => { reset(); navigate('onglets', { screen: 'carnet', params: { part: 'jetees' } }); }} />
    </Page>
  );

  const lines = recap(d, { name, cover: hasCover, files: inside.map((f) => f.id) }, day), said = (k: Ligne) => lines.find(([l]) => l === k)?.[2] ?? '';
  /** Ligne d'une section, toujours visible : son rang, son nom et ce qui y est choisi. */
  const head = (n: 1 | 2 | 3, label: string, value: string, done: boolean, go: () => void) => {
    const on = part === n, full = on || done;
    return <Pressable testID={`section-${n}`} accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => { if (!on) go(); }} style={({ pressed }) => [S.ligne, { minHeight: 64, paddingVertical: 6, borderTopWidth: n > 1 ? 1 : 0, borderTopColor: P.trait, opacity: pressed && !on ? 0.6 : 1 }]}>
      <View style={{ width: 32, alignItems: 'center' }}>{n === 1 && !on && done ? <SmallBottle hidden={!!rolling} /> : <View style={[E.rang, full && { borderColor: P.plein, backgroundColor: P.plein }]}><Text allowFontScaling={false} style={[T.label, full && { color: P.surPlein }]}>{n}</Text></View>}</View>
      <View style={{ flex: 1 }}><Text style={on ? T.h2 : T.nom}>{label}</Text>{on ? null : <Text numberOfLines={1} style={T.doux}>{value}</Text>}</View>
      {on ? null : <Text style={[T.doux, { textDecorationLine: 'underline' }]}>{done ? tr('Modifier') : tr('Ouvrir')}</Text>}
    </Pressable>;
  };

  return (
    <View ref={root} collapsable={false} style={{ flex: 1, backgroundColor: P.fond }}>
      {light}
      <View ref={sea} collapsable={false} style={{ height: room }}>
        <Plan ref={map} pins={point ? [{ id: d.id, ...point, label: d.title || tr('Ta bouteille'), place: d.place }] : []} bar={part === 2 && !typing ? (views) => <View style={{ position: 'absolute', top: under + 10, left: 14 }}>{views}</View> : () => null}
          mapPadding={{ top: under, left: 0, right: 0, bottom: 24 }} onPress={part === 2 ? (e) => { const c = e.nativeEvent.coordinate; setWhere(null); setAsked(''); setPoint({ lat: c.latitude, lon: c.longitude }); } : undefined}
          initialRegion={point ? around(point, span(d.place)) : { latitude: 34, longitude: -30, latitudeDelta: 70, longitudeDelta: 70 }} />
        {part === 2 || point ? null : <Mer from={under} to={room - 24} />}
        {part === 2 ? null : <Pressable accessibilityRole="button" accessibilityLabel={tr('Choisir l\'endroit sur la carte')} onPress={() => (part === 1 ? roll() : turn(2))} style={StyleSheet.absoluteFill} />}
      </View>
      <ScrollView ref={scroll} style={{ flex: 1, marginTop: -24, backgroundColor: P.fond, ...COINS }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: (fresh ? 0 : inset.bottom) + 32 }}>
        <View ref={boxes[0]} collapsable={false}>
          {head(1, tr('Ton message'), d.title.trim() || d.body.trim().split('\n')[0] || (filled ? tr('Avec un fichier') : tr('Pas encore écrit')), !!d.body.trim() || filled, () => turn(1))}
          {part === 1 ? <View style={E.dedans}>
            {start.follows ? <Text style={T.p}>{FOLLOWS}</Text> : null}
            <Invitation text={tr('Pendant la bêta, jeter une bouteille est réservé aux invités. Sans compte, ton texte reste sur cet appareil.')} />
      <View ref={sheet} collapsable={false} style={{ marginTop: 4 }}><Paper paper={d.paper}><Champs>{({ P, T, SHEET }) => <>
        {titled ? <TextInput testID="titre" accessibilityLabel={tr("Titre")} autoFocus={!d.title} placeholder={tr("Ton titre")} placeholderTextColor={P.efface} maxLength={120} multiline scrollEnabled={false} submitBehavior="blurAndSubmit" value={d.title} onChangeText={(title) => put({ title: title.replace(/\n+/g, ' ') })} style={SHEET.titre} /> : null}
        <TextInput testID="message" accessibilityLabel={tr("Message")} placeholder={tr("Écris ce que tu veux…")} placeholderTextColor={P.efface} multiline scrollEnabled={false} maxLength={5000} value={d.body} onChangeText={(body) => setD((x) => ({ ...x, ...rewrite(x, body) }))} style={SHEET.corps} />
        {signed ? <TextInput accessibilityLabel={tr("Signature, la même pour toutes tes bouteilles")} autoFocus={!name} placeholder={tr("Ta signature")} placeholderTextColor={P.efface} maxLength={60} value={name} onChangeText={setName} style={[T.signature, { padding: 0 }]} /> : null}
      </>}</Champs></Paper></View>
      {titled && signed ? null : <View style={[S.ligne, { flexWrap: 'wrap', gap: 22 }]}>
        {titled ? null : <Link label={tr("Ajouter un titre")} onPress={() => setTitled(true)} />}
        {signed ? null : <Link label={tr("Signer")} onPress={() => setSigned(true)} />}
      </View>}

      <Papiers d={d} put={put} />
      <Picker bottle={d.id} media={d.media.filter((a) => !a.cover)} setMedia={(media) => put({ media: [...media, ...d.media.filter((a) => a.cover)] })} sent={sent} setSent={setSent} />
            <Text style={T.doux}>{tr('Une fois jetée, son message ne change plus.')}</Text>
            <Status say={say} />
            <Button big label={tr("Rouler la feuille")} onPress={roll} />
          </View> : null}
        </View>
        <View ref={boxes[1]} collapsable={false}>
          {head(2, tr('L\'endroit'), point ? said('endroit') : tr('Pas encore choisi'), !!point && !!d.place, () => (part === 1 ? roll() : turn(2)))}
          {part === 2 ? <View style={E.dedans}>
            <Adresse text={asked} onText={setAsked} onPlace={(p, km) => { setWhere(null); setPoint(p, km); }} />
            <Button kind="contour" label={tr("Ici, où je suis")} onPress={here} />
            <Status say={where} />
            <Text style={T.doux}>{point ? tr`${formatPos(point)}. Code plus : ${plusCode(point)}. `.trim() : tr('Cherche une adresse, touche la carte, ou utilise ta position.')}</Text>
            <Text style={T.label}>{tr('Position montrée')}</Text>
            <Options<Place> value={d.place} onPick={(place) => put({ place })} list={PLACES} />
            <Text style={T.doux}>{PLACE_ADVICE}</Text>
            <Status say={say} />
            <Button big label={tr("Continuer")} onPress={next} />
          </View> : null}
        </View>
        <View ref={boxes[2]} collapsable={false}>
          {head(3, tr('Qui peut la lire'), d.visibility ? said('qui') : tr('Pas encore choisi'), !!d.visibility, () => (part === 1 ? roll() : next()))}
          {part === 3 ? <View style={E.dedans}>
            <View>
        {lines.filter(([k]) => k !== 'endroit').map(([k, title, value]) => {
          const on = row === k;
          return <View key={k} style={{ borderBottomWidth: 1, borderBottomColor: P.trait }}>
            <Pressable testID={`ligne-${k}`} accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => { glide(); setRow(on ? null : k); }}
              style={({ pressed }) => [S.ligne, { paddingVertical: 10, minHeight: 58, opacity: pressed ? 0.6 : 1 }]}>
              <View style={{ flex: 1 }}><Text style={T.doux}>{title}</Text><Text style={T.label}>{value}</Text></View>
              <Text accessible={false} style={T.h2}>{on ? '−' : '+'}</Text>
            </Pressable>
            {on ? <View style={[S.bloc, { paddingBottom: 18 }]}>{edit[k]?.()}</View> : null}
          </View>;
        })}
            </View>
            {alerts.map((t) => <Text key={t} style={[T.p, E.alerte]}>{t}</Text>)}
            <Status say={say} />
            <Button big label={opens ? tr`Jeter, ouverture le ${day(opens.toISOString())}` : tr('Jeter la bouteille')} onPress={cast} />
          </View> : null}
        </View>
        <View style={{ marginTop: 18 }}><Button kind="contour" label={tr("Garder en brouillon")} onPress={later} /></View>
      </ScrollView>
      <Bulle name={part === 1 ? 'message' : part === 2 ? 'endroit' : 'qui'} targets={part === 2 ? [sea, boxes[1]] : [boxes[part - 1]]} on={!rolling && !landed && !typing} inside={part === 2} within={root} pad={part === 2 ? 0 : 10} />
    {rolling ? <RollUp sheet={rolling} title={d.title} body={d.body} name={name} paper={d.paper} to={{ x: 20 + 16, y: big - 24 + 10 + 6 + SMALL_BOTTLE.height / 2 }} onRolled={() => turn(2)} onDone={() => setRolling(null)} /> : null}
    {landed ? <ThrowAway onDone={() => { setLanded(null); landed(); }} /> : null}
    </View>
  );
}
const useE = themed((P) => StyleSheet.create({
  apercu: { borderRadius: 14, borderWidth: 1, borderColor: P.trait, backgroundColor: P.carte, padding: 16, gap: 4 },
  alerte: { paddingLeft: 12, borderLeftWidth: 4, borderLeftColor: P.plein },
  dedans: { gap: 16, paddingTop: 6, paddingBottom: 20 },
  rang: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: P.encre, alignItems: 'center', justifyContent: 'center' },
  rond: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: P.encre, alignItems: 'center', justifyContent: 'center' },
}));

/** Champs posés sur la feuille : leurs couleurs et leur écriture sont celles du papier choisi. */
function Champs({ children }: { children: (look: ReturnType<typeof useLook> & { SHEET: ReturnType<typeof useSheet> }) => ReactNode }) { return children({ ...useLook(), SHEET: useSheet() }); }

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
