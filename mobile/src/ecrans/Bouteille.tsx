import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Platform, ScrollView, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { etapeOf } from '../../../core/etape.ts';
import { bearing, distanceKm, googleDirectionsUrl, windOf } from '../../../core/geo.ts';
import { isAnywhere, reachOf, restOf } from '../../../core/recap.ts';
import type { Opened, PublicBottle } from '../../../core/types.ts';
import { api, ApiError, LINKS } from '../api';
import { block } from '../blocage';
import { knownBottles, refreshMap } from '../carte';
import { copyOf, dropCopy, needsNetwork } from '../copies';
import { contents } from '../fichiers';
import { FaireVoyager, Reponse, Trouvaille } from '../reponse';
import { bottleThing, trophyOf } from '../../../core/partage.ts';
import { RondPartager } from '../partager';
import { Garder } from '../garder';
import { GuidezMoi, MonChemin } from '../guide';
import { Indices } from '../indices';
import { useMarche, type Marche } from '../marche';
import { Files, Letter, Voyages } from '../lettre';
import { FicheLieu } from '../lieu';
import type { Props } from '../nav';
import { Ouverture } from '../ouverture';
import { forgetPassage, keepOpened, keepPassage, passageOf } from '../passages';
import { locate, type Fix } from '../position';
import { isPrivate, linkOf, pathOf, privateCard, secretOf } from '../privees';
import { TexteFerme } from '../voile';
import { closedText, hiddenFiles } from '../../../core/voile.ts';
import { unreachable } from '../reseau';
import { session } from '../stock';
import { findOf, proof, receiptFor, steps } from '../trouvailles';
import { around, Plan } from '../plan';
import { Bulle } from '../bulles';
import { away, Button, COINS, Confirm, day, moment, Link, Page, Rond, S, Status, useSay, useStock, type Say, useLook } from '../ui';
import { atSea } from '../../../core/passeport.ts';
import { SEA_ADVICE } from '../../../core/textes.ts';
import { loadCountries } from '../pays';
import { nameOf } from './Carte';
import { PhraseFloue } from '../papier';
import { teaser } from '../../../core/papier.ts';
import { tr } from '../../../core/langue.ts';

/** La fiche, et par-dessus, une seule fois, la bouteille qui se casse. */
export function Bouteille(props: Props<'bouteille'>) {
  const [film, setFilm] = useState<(() => void) | null>(null);
  return <><Fiche {...props} playing={!!film} breakOpen={(show) => setFilm(() => show)} />{film ? <Ouverture onFull={film} onDone={() => setFilm(null)} /> : null}</>;
}
function Fiche({ route, navigation, playing, breakOpen }: Props<'bouteille'> & { /** L'ouverture se joue : la question de la copie attend, iPhone ne montre qu'une fenêtre à la fois. */ playing: boolean; /** Joue l'ouverture, puis montre le message. */ breakOpen: (show: () => void) => void }) {
  const { P, T } = useLook();
  const { id } = route.params;
  const [b, setB] = useState(() => knownBottles().find((q) => q.id === id) ?? privateCard(id)), prive = isPrivate(id), [missing, setMissing] = useState('');
  const [o, setO] = useState<Opened | null>(null);
  const [say, setSay, run] = useSay();
  useEffect(() => {
    if (b || prive) return;
    refreshMap().then((list) => { const f = list.find((q) => q.id === id); if (f) setB(f); else setMissing(tr('Cette bouteille n\'est plus sur la carte.')); }).catch((e: Error) => setMissing(e.message));
  }, [b, id]);

  const [sea, setSea] = useState(false);
  useEffect(() => { if (b) void loadCountries().then((c) => setSea(atSea(c, b))); }, [b]);
  useStock();
  // Une bouteille déjà trouvée en arrivant ici se relit : la copie n'est plus proposée d'elle-même.
  const [first] = useState(() => !findOf(id));
  const known = findOf(id), any = !!b && isAnywhere(b), passage = passageOf(id), waited = useRef(false);
  // Passage validé pendant que la fiche est affichée : la bouteille s'ouvre d'elle-même.
  useEffect(() => {
    const read = waited.current && !passage && !o ? copyOf<Opened>(id) : null;
    if (read) breakOpen(() => setO(read));
    waited.current = !!passage;
  }, [passage, o, id]);
  const open = () => run(async () => {
    // La copie gardée s'affiche tout de suite, puis se met à jour si le réseau répond.
    const copy = known ? copyOf<Opened>(id) : null;
    if (copy) setO(copy);
    let p: Fix | null = null;
    if (!known && !any) { setSay({ text: tr('Recherche de ta position…') }); p = await locate(); marche.setMe(p); setSay(null); }
    try {
      const r = await api<Opened>('POST', `${pathOf(id)}/open`, { ...(p ?? {}), ...proof(id), receipt: receiptFor(id) });
      keepOpened(r);
      const read = copyOf<Opened>(id) ?? r;
      // Relire ne rejoue pas l'ouverture.
      if (known) setO(read); else breakOpen(() => setO(read));
    } catch (e) {
      // Supprimée ou signalée depuis : la copie disparaît aussi.
      if (copy && e instanceof ApiError && e.status === 404) { dropCopy(id); setO(null); throw e; }
      if (copy) return;
      if (!p || !unreachable(e)) throw e;
      const km = b?.place === 'exacte' ? distanceKm(p, b) : 0;
      // Même règle que le serveur (distance choisie par l'auteur, plus l'imprécision du GPS), avec 15 m de marge pour l'arrondi de la carte.
      if (b && km * 1000 > reachOf(b) + 15 + Math.min(p.accuracy, 50)) throw new Error(tr`Pas de réseau, et tu es encore à ${away(km)} de la bouteille.`);
      keepPassage(id, b ? nameOf(b) : '', p);
    }
  });

  const fiche = useRef<ComponentRef<typeof View>>(null);
  const marche = useMarche(id, b, !!known || !!o);
  const light = useIsFocused() ? <StatusBar style="light" /> : null;
  useLayoutEffect(() => { navigation.setOptions({ headerRight: () => <RondPartager thing={bottleThing(LINKS, b ?? { id, lat: 0, lon: 0, place: '' }, prive ? linkOf(id) : undefined)} /> }); }, [navigation, id, b, prive]);

  // Une clé à part : la page ouverte commence en haut, même si la fiche avait défilé.
  if (o) return (
    <Page key="ouverte">
      {light}
      <Letter heading={o.receipt ? tr('Tu l\'as trouvée.') : tr('Ta bouteille est bien là.')} found={o.receipt ? findOf(id)?.found_at : undefined} o={o} report={(r) => api('POST', `${pathOf(id)}/report`, { ...r, receipt: o.receipt })} />
      <Voyages legs={o.legs} />
      {prive ? <MonChemin o={o} /> : null}
      {o.receipt ? <>
        <Reponse id={o.id} title={o.title} from={o.from} receipt={o.receipt} signed={o.signed} path={prive ? pathOf(id) : undefined} />
        {o.relay ? <FaireVoyager id={o.id} receipt={o.receipt} /> : null}
        <Trouvaille t={trophyOf(b && !prive && !steps().some((q) => q.id === id) ? b : null, prive, findOf(id)?.found_at ?? new Date().toISOString())} />
      </> : null}
      <FicheLieu b={o} />
      {needsNetwork(o.files) ? <Text style={T.doux}>{tr('Un fichier de cette bouteille ne se lit qu\'avec du réseau.')}</Text> : null}
      {o.next.length ? <View style={S.bloc}><Text accessibilityRole="header" style={T.h2}>{tr('Le parcours continue')}</Text><Text style={T.doux}>{tr('Cette étape n\'apparaît que pour toi, sur cet appareil et dans ton compte.')}</Text>
        {o.next.map((n) => <Button key={n.id} label={nameOf(n)} onPress={() => navigation.push('bouteille', { id: n.id })} />)}</View> : null}
      <Garder what={prive ? { secret: secretOf(id), receipt: o.receipt || undefined } : { id, receipt: o.receipt || undefined }} ask={first && !!o.receipt && !playing} />
      {o.receipt && !prive && session.get() ? <View style={S.bloc}>
        <Confirm label={tr("Bloquer cette personne")} sure={tr("Ne plus voir ses bouteilles, ni elle les tiennes ?")} act={() => run(async () => { await block({ bottle_id: id }); navigation.popToTop(); })} />
        <Status say={say} />
      </View> : null}
    </Page>
  );
  if (!b) return (
    <Page>
      {light}
      {known || prive ? <><Text style={T.p}>{known?.title || tr('Une bouteille déjà trouvée')}</Text><Status say={say} /><Button label={tr("Relire la bouteille")} onPress={open} /></>
        : <Text style={missing ? T.erreur : T.doux}>{missing || tr('Chargement…')}</Text>}
    </Page>
  );
  const ready = Date.parse(b.arrives_at) <= Date.now(), gone = b.once && b.found > 0 && !known, title = nameOf(b), text = closedText(b), left = contents(hiddenFiles(b));
  return (
    <View style={{ flex: 1, backgroundColor: P.fond }}>
      {light}
      <View style={{ height: 190 }}><Plan pins={[{ id, lat: b.lat, lon: b.lon, label: title, place: b.place }]} initialRegion={around(b, 600)} mapPadding={{ top: 0, left: 0, right: 0, bottom: 24 }} bar={() => null} /></View>
      <View ref={fiche} collapsable={false} style={{ flex: 1, marginTop: -24 }}><ScrollView style={{ flex: 1, backgroundColor: P.fond, ...COINS }} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 24, gap: 6 }}>
          <Text accessibilityRole="header" style={T.h1}>{title}</Text>
          <Text style={T.doux}>{[b.from && tr`Par ${b.from}`, tr`jetée le ${day(b.thrown_at)}`, b.found ? tr`trouvée ${b.found} fois` : tr('jamais trouvée')].filter(Boolean).join(', ')}</Text>
        </View>
        <View style={S.page}>
          <View style={S.bloc}>
            {text.length ? <TexteFerme parts={text} /> : <Text style={T.p}>{teaser(b).text}</Text>}
            <Files files={b.files} />
            {b.body ? null : <Text style={T.doux}>{restOf(b)}</Text>}
          </View>
          {passage ? <View style={S.bloc}>
            <Text style={passage.error ? T.erreur : T.fort}>{passage.error ? tr`Le réseau est revenu, mais elle ne s'est pas ouverte : ${passage.error}` : tr('Tu y étais, c\'est noté.')}</Text>
            {passage.error ? null : <Text style={T.doux}>{tr`Relevé le ${moment(passage.spots.at(-1)!.at)}. Elle s'ouvrira au retour du réseau, où que tu sois.${b.once ? tr(' Elle est unique : si quelqu\'un l\'ouvre avant, elle sera prise.') : ''}${b.place === 'exacte' ? '' : tr(' Tu peux faire d\'autres relevés dans la zone.')}`}</Text>}
            <Link label={tr("Oublier ce passage")} onPress={() => forgetPassage(id)} />
          </View> : null}
          {prive && !known && !gone ? <GuidezMoi b={b} me={marche.me} on={marche.on} /> : null}
          {b.phrase && !known && !gone && !any ? <PhraseFloue b={b} phrase={b.phrase} me={marche.me} /> : null}
          {b.hints && !known && !gone && !any ? <Indices b={b} marche={marche} /> : null}
          {left ? <Text style={T.p}>{tr`Dedans, à découvrir : ${left}.`}</Text> : null}
          {b.parcours && !known ? <Text style={T.p}>{tr('Elle fait partie d\'un parcours : en l\'ouvrant, tu découvres la suite.')}</Text> : null}
          {b.once ? <Text style={T.p}>{gone ? tr('Bouteille unique : une personne l\'a déjà ouverte.') : tr('Bouteille unique : seule la première personne sur place pourra l\'ouvrir.')}</Text> : null}
          {b.expires_at ? <Text style={T.p}>{tr`Elle disparaît le ${day(b.expires_at)}.`}</Text> : null}
          {sea && !known ? <Text style={T.fort}>{SEA_ADVICE}</Text> : null}
          <FicheLieu b={b} before />
          {b.place === 'exacte' ? null : <Text style={T.doux}>{tr('Le point est approximatif. La bouteille est quelque part dans la zone entourée.')}</Text>}
        </View>
      </ScrollView></View>
      <Bulle name="bouteille" targets={[fiche]} on={!known && !any} />
      <Geste b={b} marche={marche} known={!!known} say={say} open={open}
        off={known ? '' : gone ? tr('Déjà trouvée') : ready ? '' : tr`S'ouvre le ${day(b.arrives_at)}`} again={!!passage} guided={prive} map={() => (prive ? void Linking.openURL(googleDirectionsUrl(b)) : navigation.navigate('itineraire', { id }))} />
    </View>
  );
}

/** Bas de la fiche : la distance, la flèche, et un seul bouton principal, celui du moment. */
function Geste({ b, marche, known, off, again, say, open, map, guided }: { b: PublicBottle; marche: Marche; known: boolean; /** Privée : la carte des environs est sur la fiche, elle guide sans changer d'écran. */ guided: boolean; /** Pourquoi elle ne s'ouvre pas, même sur place. */ off: string; again: boolean; say: Say | null; open: () => unknown; map: () => void }) {
  const { P, T } = useLook();
  const inset = useSafeAreaInsets(), { me, on, north } = marche;
  const m = me ? distanceKm(me, b) * 1000 : null, here = m === null && !isAnywhere(b) ? null : etapeOf(b, m ?? 0, me?.accuracy), to = me ? bearing(me, b) : 0;
  // Un petit élan du téléphone quand la bouteille devient ouvrable. Sur Android, il demanderait une autorisation de plus.
  const near = on && !known && !off && here?.at === 'place', felt = useRef(false);
  useEffect(() => { if (near && !felt.current && Platform.OS === 'ios') Vibration.vibrate(); felt.current = near; }, [near]);
  const go = async () => {
    const p = await marche.start();
    if (p && !guided && etapeOf(b, distanceKm(p, b) * 1000, p.accuracy).at === 'loin') map();
  };
  const main = known ? <Button big label={tr('Relire la bouteille')} onPress={open} />
    : here?.at === 'place' ? <Button big disabled={!!off} label={off || (again ? tr('Essayer encore ici') : tr('Ouvrir la bouteille'))} onPress={open} />
    : on && here?.at === 'pres' ? <Text accessibilityLiveRegion="polite" style={T.fort}>{off || tr`Encore ${away(here.left / 1000)} avant de l'ouvrir.`}</Text>
    : <>{off ? <Text style={T.fort}>{off}</Text> : null}<Button big label={guided ? tr('Guidez-moi') : b.place === 'exacte' ? tr('Y aller') : tr('Aller vers la zone')} onPress={go} /></>;
  return (
    <View style={{ padding: 20, paddingTop: 14, paddingBottom: inset.bottom + 14, gap: 10, borderTopWidth: 1, borderTopColor: P.trait, backgroundColor: P.fond }}>
      <View style={[S.ligne, { gap: 14 }]}>
        {me ? <>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: P.plein, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${to - (on ? north ?? 0 : 0)}deg` }] }}>
            <Svg width={28} height={28} viewBox="0 0 24 24"><Path d="M12 2l7 19-7-4.5L5 21z" fill={P.surPlein} /></Svg>
          </View>
          <View style={{ flex: 1 }}><Text style={T.chiffre}>{away(m! / 1000)}</Text><Text style={T.doux}>{tr`Vers ${windOf(to)}`}</Text></View>
        </> : <Text style={[T.p, { flex: 1 }]}>{b.place === 'exacte' ? tr('Le point exact est sur la carte.') : tr('La carte montre une zone à fouiller.')}</Text>}
        <Rond name="carte" kind="contour" label={tr('Voir sur la carte')} onPress={map} />
      </View>
      {on && !known ? <Text style={T.doux}>{north === null ? tr('La flèche est donnée par rapport au nord, en haut de l\'écran.') : tr('Tiens le téléphone à plat. La flèche marche sans réseau.')}{b.place === 'exacte' ? '' : tr(' Elle mène au centre de la zone, pas au point exact.')}</Text> : null}
      <Status say={say ?? marche.say} />
      {main}
      {known || off || here?.at === 'place' ? null : <Link label={tr('Je suis déjà sur place')} onPress={open} />}
    </View>
  );
}
