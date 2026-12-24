import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { distanceKm, googleMapsUrl } from '../../../core/geo.ts';
import type { Attached, Hint, Opened, PublicBottle } from '../../../core/types.ts';
import { api, ApiError } from '../api';
import { block } from '../blocage';
import { knownBottles, refreshMap } from '../carte';
import { copyOf, dropCopy, needsNetwork } from '../copies';
import { contents, dropFile, keepFile, shrinkPhoto } from '../fichiers';
import { Guide } from '../guide';
import { Letter } from '../lettre';
import { ActionsLieu, FicheLieu } from '../lieu';
import type { Props } from '../nav';
import { forgetPassage, keepOpened, keepPassage, keepWord, passageOf, sendWord, words } from '../passages';
import { around, Plan, span } from '../plan';
import { locate, toFix, type Fix } from '../position';
import { unreachable } from '../reseau';
import { load, save, session } from '../stock';
import { findOf, proof, receiptFor } from '../trouvailles';
import { Titre } from '../affiche';
import { away, Button, C, Confirm, day, moment, Field, Link, metres, Page, S, Status, T, useSay, useStock } from '../ui';
import { atSea } from '../../../core/passeport.ts';
import { SEA_ADVICE } from '../../../core/textes.ts';
import { loadCountries } from '../pays';
import { nameOf, teaser } from './Carte';

/** Indices dévoilés en marchant. Le suivi s'arrête quand on quitte la page. */
function Hints({ b, moved }: { b: PublicBottle; moved: (p: Fix) => void }) {
  const [list, setList] = useState<Hint[]>(() => load(`indices:${b.id}`, [])), [on, setOn] = useState(false);
  const [say, setSay, run] = useSay();
  const last = useRef<{ p: Fix; at: number; ok: boolean } | null>(null), alive = useRef(true), sub = useRef<Location.LocationSubscription | null>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; sub.current?.remove(); }; }, []);
  const ask = async (p: Fix) => {
    if (!alive.current) return;
    moved(p);
    // Une demande au plus toutes les 10 secondes, et seulement après un vrai déplacement.
    if (last.current && (Date.now() - last.current.at < 10_000 || (last.current.ok && distanceKm(last.current.p, p) < 0.02))) return;
    const asked: { p: Fix; at: number; ok: boolean } = last.current = { p, at: Date.now(), ok: false };
    await run(async () => {
      const r = await api<{ hints: Hint[]; next: number | null }>('POST', `/carte/${b.id}/hints`, { ...p, ...proof(b.id) });
      asked.ok = true;
      setList(r.hints);
      // Un indice dévoilé reste lisible sans réseau.
      save(`indices:${b.id}`, r.hints);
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
    <View style={[S.bloc, { paddingVertical: 14, borderTopWidth: 3, borderBottomWidth: 3, borderColor: C.nuit }]}>
      <Text accessibilityRole="header" style={T.h2}>Indices</Text>
      {list.map((x, i) => <Text key={x.m} style={T.lettre}>{i + 1}. {x.text}</Text>)}
      <Status say={say ?? { text: `${b.hints > 1 ? `${b.hints} indices se dévoilent` : 'Un indice se dévoile'} quand tu approches.` }} />
      {on ? <Text style={T.doux}>Les indices suivent ta marche tant que cette page est ouverte.</Text> : <Button kind="contour" label="Chercher les indices" onPress={start} />}
    </View>
  );
}

/** Mot laissé à l'auteur après l'ouverture. */
function LogForm({ o }: { o: Opened }) {
  const [note, setNote] = useState(''), [who, setWho] = useState(''), [photo, setPhoto] = useState<Attached | null>(null), [done, setDone] = useState<'' | 'fait' | 'attente'>(() => (words().some((w) => w.id === o.id) ? 'attente' : o.signed ? 'fait' : ''));
  const [say, , run] = useSay();
  if (done) return <Text style={T.doux}>{done === 'fait' ? 'Ton mot est dans la bouteille.' : 'Ton mot est gardé sur ce téléphone. Il partira au retour du réseau.'}</Text>;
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
    const w = { id: o.id, title: o.title, receipt: o.receipt, note, name: who, photo };
    try { await sendWord(w); setDone('fait'); } catch (e) {
      if (!unreachable(e)) throw e;
      keepWord(w);
      setDone('attente');
    }
  });
  return (
    <View style={[S.bloc, { gap: 14, paddingTop: 18, borderTopWidth: 3, borderTopColor: C.nuit }]}>
      <View><Text accessibilityRole="header" style={T.h2}>Laisse un mot dans la bouteille</Text><Text style={T.doux}>Seule la personne qui a écrit la bouteille le lira.</Text></View>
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

  const [sea, setSea] = useState(false);
  useEffect(() => { if (b) void loadCountries().then((c) => setSea(atSea(c, b))); }, [b]);
  useStock();
  const known = findOf(id), passage = passageOf(id), waited = useRef(false);
  // Passage validé pendant que la fiche est affichée : la bouteille s'ouvre d'elle-même.
  useEffect(() => {
    if (waited.current && !passage && !o) setO(copyOf<Opened>(id));
    waited.current = !!passage;
  }, [passage, o, id]);
  const open = () => run(async () => {
    // La copie gardée s'affiche tout de suite, puis se met à jour si le réseau répond.
    const copy = known ? copyOf<Opened>(id) : null;
    if (copy) setO(copy);
    let p: Fix | null = null;
    if (!known) { setSay({ text: 'Recherche de ta position…' }); p = await locate(); setMe(p); setSay(null); }
    try {
      const r = await api<Opened>('POST', `/carte/${id}/open`, { ...(p ?? {}), ...proof(id), receipt: receiptFor(id) });
      keepOpened(r);
      setO(copyOf<Opened>(id) ?? r);
    } catch (e) {
      // Supprimée ou signalée depuis : la copie disparaît aussi.
      if (copy && e instanceof ApiError && e.status === 404) { dropCopy(id); setO(null); throw e; }
      if (copy) return;
      if (!p || !unreachable(e)) throw e;
      const km = b?.place === 'exacte' ? distanceKm(p, b) : 0;
      // Même règle que le serveur (50 m, plus l'imprécision du GPS), avec 15 m de marge pour l'arrondi de la carte.
      if (km * 1000 > 65 + Math.min(p.accuracy, 50)) throw new Error(`Pas de réseau, et tu es encore à ${away(km)} de la bouteille.`);
      keepPassage(id, b ? nameOf(b) : '', p);
    }
  });

  // Une clé à part : la page ouverte commence en haut, même si la fiche avait défilé.
  if (o) return (
    <Page key="ouverte">
      <Letter heading={o.receipt ? 'Tu l\'as trouvée.' : 'Ta bouteille est bien là.'} found={o.receipt ? findOf(id)?.found_at : undefined} o={o} report={(r) => api('POST', `/carte/${id}/report`, { ...r, receipt: o.receipt })} />
      <FicheLieu b={o} />
      {needsNetwork(o.files) ? <Text style={T.doux}>Un fichier de cette bouteille ne se lit qu'avec du réseau.</Text> : null}
      {o.next.length ? <View style={S.bloc}><Text accessibilityRole="header" style={T.h2}>Le parcours continue</Text><Text style={T.doux}>Cette étape n'apparaît que pour toi, sur cet appareil et dans ton compte.</Text>
        {o.next.map((n) => <Button key={n.id} label={nameOf(n)} onPress={() => navigation.push('bouteille', { id: n.id })} />)}</View> : null}
      {o.receipt ? <LogForm o={o} /> : null}
      {o.receipt && session.get() ? <View style={S.bloc}>
        <Confirm label="Bloquer cette personne" sure="Ne plus voir ses bouteilles, ni elle les tiennes ?" act={() => run(async () => { await block({ bottle_id: id }); navigation.popToTop(); })} />
        <Status say={say} />
      </View> : null}
    </Page>
  );
  if (!b) return (
    <Page>
      {known ? <><Text style={T.p}>{known.title || 'Une bouteille déjà trouvée'}</Text><Status say={say} /><Button label="Relire la bouteille" onPress={open} /></>
        : <Text style={missing ? T.erreur : T.doux}>{missing || 'Chargement…'}</Text>}
    </Page>
  );
  const ready = Date.parse(b.arrives_at) <= Date.now(), gone = b.once && b.found > 0 && !known;
  return (
    <Page>
      <View style={{ height: 220, marginHorizontal: -20, marginTop: -20 }}>
        <Plan pins={[{ id, lat: b.lat, lon: b.lon, label: nameOf(b), place: b.place }]} initialRegion={around(b, span(b.place))} showsUserLocation={me !== null} />
      </View>
      <View style={S.bloc}>
        <Titre text={nameOf(b)} />
        {me ? <Text style={T.chiffre}>{away(distanceKm(me, b))}</Text> : null}
        <Text style={T.doux}>{[b.from && `Par ${b.from}`, `jetée le ${day(b.thrown_at)}`, b.found ? `trouvée ${b.found} fois` : 'jamais trouvée'].filter(Boolean).join(', ')}</Text>
      </View>
      <FicheLieu b={b} />
      <Text style={T.lettre}>{teaser(b)}</Text>
      {b.body ? null : <Text style={T.p}>Le reste du message se lit sur place, à moins de 50 m.</Text>}
      {Object.keys(b.contents).length ? <Text style={T.p}>Dedans : {contents(b.contents)}.</Text> : null}
      {b.parcours && !known ? <Text style={T.p}>Elle fait partie d'un parcours : en l'ouvrant, tu découvres la suite.</Text> : null}
      {b.once ? <Text style={T.p}>{gone ? 'Bouteille unique : une personne l\'a déjà ouverte.' : 'Bouteille unique : seule la première personne sur place pourra l\'ouvrir.'}</Text> : null}
      {b.expires_at ? <Text style={T.p}>Elle disparaît le {day(b.expires_at)}.</Text> : null}
      {sea && !known ? <Text style={T.fort}>{SEA_ADVICE}</Text> : null}
      {b.place === 'exacte' ? null : <Text style={T.doux}>Le point est approximatif. La bouteille est quelque part dans la zone entourée.</Text>}
      <Status say={say} />
      {passage ? <View style={S.bloc}>
        <Text style={passage.error ? T.erreur : T.label}>{passage.error ? `Le réseau est revenu, mais elle ne s'est pas ouverte : ${passage.error}` : 'Ton passage est gardé.'}</Text>
        {passage.error ? null : <Text style={T.doux}>Relevé le {moment(passage.spots.at(-1)!.at)}. Elle s'ouvrira au retour du réseau, même si tu es reparti.{b.once ? ' Elle est unique : si quelqu\'un l\'ouvre avant, elle sera prise.' : ''}{b.place === 'exacte' ? '' : ' Tu peux faire d\'autres relevés dans la zone.'}</Text>}
        <Link label="Oublier ce passage" onPress={() => forgetPassage(id)} />
      </View> : null}
      <Button big disabled={!known && (!ready || gone)} onPress={open} label={known ? 'Relire la bouteille' : gone ? 'Déjà trouvée' : ready ? (passage ? 'Essayer encore ici' : 'Je suis sur place, ouvrir') : `S'ouvre le ${day(b.arrives_at)}`} />
      {known || gone ? null : <Guide b={b} me={me} moved={setMe} />}
      {b.hints && !known && !gone ? <Hints b={b} moved={setMe} /> : null}
      <ActionsLieu b={b} />
      <Button kind="contour" label="Voir dans Google Maps" onPress={() => Linking.openURL(googleMapsUrl(b))} />
    </Page>
  );
}
