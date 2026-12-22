import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { distanceKm, googleMapsUrl } from '../../../core/geo.ts';
import type { Attached, Hint, Opened, PublicBottle } from '../../../core/types.ts';
import { api } from '../api';
import { knownBottles, refreshMap } from '../carte';
import { contents, dropFile, keepFile, shrinkPhoto, upload } from '../fichiers';
import { Letter } from '../lettre';
import type { Props } from '../nav';
import { around, Plan, span } from '../plan';
import { locate, toFix, type Fix } from '../position';
import { findOf, markSigned, proof, receiptFor, remember } from '../trouvailles';
import { Timbre } from '../timbres';
import { away, Button, C, day, Field, metres, Page, S, Status, T_BLEU as T, useSay } from '../ui';
import { nameOf, teaser } from './Carte';

/** Indices dévoilés en marchant. Le suivi s'arrête quand on quitte la page. */
function Hints({ b, moved }: { b: PublicBottle; moved: (p: Fix) => void }) {
  const [list, setList] = useState<Hint[]>([]), [on, setOn] = useState(false);
  const [say, setSay, run] = useSay();
  const last = useRef<{ p: Fix; at: number } | null>(null), alive = useRef(true), sub = useRef<Location.LocationSubscription | null>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; sub.current?.remove(); }; }, []);
  const ask = async (p: Fix) => {
    if (!alive.current) return;
    moved(p);
    // Une demande au plus toutes les 10 secondes, et seulement après un vrai déplacement.
    if (last.current && (Date.now() - last.current.at < 10_000 || distanceKm(last.current.p, p) < 0.02)) return;
    last.current = { p, at: Date.now() };
    await run(async () => {
      const r = await api<{ hints: Hint[]; next: number | null }>('POST', `/carte/${b.id}/hints`, { ...p, ...proof(b.id) });
      setList(r.hints);
      setSay({ text: r.next === null ? 'Tu as tous les indices.' : `Prochain indice à moins de ${metres(r.next)}.` });
    });
  };
  const start = () => run(async () => {
    await ask(await locate());
    const s = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 10 }, (q) => void ask(toFix(q)));
    if (!alive.current) return s.remove();
    sub.current = s; setOn(true);
  });
  return (
    <View style={[S.bloc, { paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#3C86A0' }]}>
      <Text accessibilityRole="header" style={T.h2}>Indices</Text>
      {list.map((x, i) => <Text key={x.m} style={T.lettre}>{i + 1}. {x.text}</Text>)}
      <Status say={say ?? { text: `${b.hints > 1 ? `${b.hints} indices se dévoilent` : 'Un indice se dévoile'} quand tu approches.` }} />
      {on ? <Text style={T.doux}>Les indices suivent ta marche tant que cette page est ouverte.</Text> : <Button kind="contour" label="Chercher les indices" onPress={start} />}
    </View>
  );
}

/** Mot laissé à l'auteur après l'ouverture. */
function LogForm({ o }: { o: Opened }) {
  const [note, setNote] = useState(''), [who, setWho] = useState(''), [photo, setPhoto] = useState<Attached | null>(null), [done, setDone] = useState(o.signed);
  const [say, , run] = useSay();
  if (done) return <Text style={T.doux}>Ton mot est dans son carnet.</Text>;
  const pick = () => run(async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    const a = r.assets?.[0];
    if (!a) return;
    const kept = await keepFile('photo', await shrinkPhoto(a.uri, a.width, a.height));
    if (photo) dropFile(photo);
    setPhoto(kept);
  });
  const send = () => run(async () => {
    if (!note.trim() && !who.trim()) throw new Error('Écris un mot ou ton prénom.');
    if (photo) await upload(`/carte/${o.id}/media`, photo, { receipt: o.receipt });
    await api('POST', `/carte/${o.id}/note`, { receipt: o.receipt, note, name: who });
    if (photo) dropFile(photo);
    markSigned(o.id);
    setDone(true);
  });
  return (
    <View style={[S.bloc, { gap: 14, paddingTop: 18, borderTopWidth: 1, borderTopColor: '#3C86A0' }]}>
      <View><Text accessibilityRole="header" style={T.h2}>Laisse un mot dans son carnet</Text><Text style={T.doux}>Seule la personne qui a écrit la bouteille le lira.</Text></View>
      <Field label="Ton mot" multiline maxLength={280} value={note} onChangeText={setNote} />
      <Field label="Ton prénom" maxLength={60} textContentType="givenName" value={who} onChangeText={setWho} />
      <Status say={say} />
      <View style={S.actions}><Button kind="contour" label={photo ? 'Changer la photo' : 'Joindre une photo'} onPress={pick} /><Button label="Laisser ce mot" onPress={send} /></View>
      {photo ? <Text style={T.doux}>Une photo est jointe.</Text> : null}
    </View>
  );
}

export function Bouteille({ route, navigation }: Props<'bouteille'>) {
  const { id } = route.params;
  const [b, setB] = useState(() => knownBottles().find((q) => q.id === id)), [missing, setMissing] = useState('');
  const [me, setMe] = useState<Fix | null>(null), [o, setO] = useState<Opened | null>(null);
  const [say, setSay, run] = useSay();
  useEffect(() => {
    if (b) return;
    refreshMap().then((list) => { const f = list.find((q) => q.id === id); if (f) setB(f); else setMissing('Cette bouteille n\'est plus sur la carte.'); }).catch((e: Error) => setMissing(e.message));
  }, [b, id]);

  const known = findOf(id);
  const open = () => run(async () => {
    let p: Fix | null = null;
    if (!known) { setSay({ text: 'Recherche de ta position…' }); p = await locate(); setMe(p); setSay(null); }
    const r = await api<Opened>('POST', `/carte/${id}/open`, { ...(p ?? {}), ...proof(id), receipt: receiptFor(id) });
    remember(r);
    setO(r);
  });

  if (o) return (
    <Page fond={C.bleu}>
      <Letter id={id} heading={o.receipt ? 'Tu l\'as trouvée.' : 'Ta bouteille est bien là.'} found={o.receipt ? findOf(id)?.found_at : undefined} o={o} report={(reason) => api('POST', `/carte/${id}/report`, { reason, receipt: o.receipt })} />
      {o.next.length ? <View style={S.bloc}><Text accessibilityRole="header" style={T.h2}>Le parcours continue</Text><Text style={T.doux}>Cette étape n'apparaît que pour toi, sur cet appareil et dans ton compte.</Text>
        {o.next.map((n) => <Button key={n.id} label={nameOf(n)} onPress={() => navigation.push('bouteille', { id: n.id })} />)}</View> : null}
      {o.receipt ? <LogForm o={o} /> : null}
    </Page>
  );
  if (!b) return (
    <Page fond={C.bleu}>
      {known ? <><Text style={T.p}>{known.title || 'Une bouteille déjà trouvée'}</Text><Status say={say} /><Button label="Relire la bouteille" onPress={open} /></>
        : <Text style={missing ? T.erreur : T.doux}>{missing || 'Chargement…'}</Text>}
    </Page>
  );
  const ready = Date.parse(b.arrives_at) <= Date.now(), gone = b.once && b.found > 0 && !known;
  return (
    <Page fond={C.bleu}>
      <View style={{ height: 250, marginHorizontal: -20, marginTop: -20 }}>
        <Plan pins={[{ id, lat: b.lat, lon: b.lon, label: nameOf(b), place: b.place }]} initialRegion={around(b, span(b.place))} showsUserLocation={me !== null} />
      </View>
      <View style={S.bloc}>
        <View style={[S.ligne, { alignItems: 'flex-start' }]}>
          <View style={{ flex: 1 }}><Text accessibilityRole="header" style={T.h1}>{nameOf(b)}</Text>{me ? <Text style={T.chiffre}>{away(distanceKm(me, b))}</Text> : null}</View>
          <Timbre b={b} width={92} tilt={3} />
        </View>
        <Text style={T.doux}>{[b.from && `Par ${b.from}`, `jetée le ${day(b.thrown_at)}`, b.found ? `trouvée ${b.found} fois` : 'jamais trouvée'].filter(Boolean).join(', ')}</Text>
      </View>
      <Text style={[T.lettre, { color: C.blanc }]}>{teaser(b)}</Text>
      {b.body ? null : <Text style={T.p}>Le reste du message se lit sur place, à moins de 50 m.</Text>}
      {Object.keys(b.contents).length ? <Text style={T.p}>Dedans : {contents(b.contents)}.</Text> : null}
      {b.once ? <Text style={T.p}>{gone ? 'Bouteille unique : une personne l\'a déjà ouverte.' : 'Bouteille unique : seule la première personne sur place pourra l\'ouvrir.'}</Text> : null}
      {b.expires_at ? <Text style={T.p}>Elle disparaît le {day(b.expires_at)}.</Text> : null}
      {b.place === 'exacte' ? null : <Text style={T.doux}>Le point est approximatif. La bouteille est quelque part dans la zone jaune.</Text>}
      {b.hints && !known && !gone ? <Hints b={b} moved={setMe} /> : null}
      <Status say={say} />
      <Button big disabled={!known && (!ready || gone)} onPress={open} label={known ? 'Relire la bouteille' : gone ? 'Déjà trouvée' : ready ? 'Je suis sur place, ouvrir' : `S'ouvre le ${day(b.arrives_at)}`} />
      <Button kind="contour" label="Voir dans Google Maps" onPress={() => Linking.openURL(googleMapsUrl(b))} />
    </Page>
  );
}
