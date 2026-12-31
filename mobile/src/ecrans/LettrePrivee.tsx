import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import type { Letter as Data } from '../../../core/types.ts';
import { api, ApiError } from '../api';
import { copyOf, dropCopy, keepCopy, needsNetwork } from '../copies';
import { Files, Letter } from '../lettre';
import { fetchPlan } from '../guide';
import { contents } from '../fichiers';
import { keepPrivate, privateOf } from '../privees';
import { TexteFerme } from '../voile';
import { closedText, hiddenFiles } from '../../../core/voile.ts';
import { Garder } from '../garder';
import { FicheLieu } from '../lieu';
import { answered } from '../passages';
import { Reponse, Trouvaille } from '../reponse';
import { receiptFor } from '../trouvailles';
import { codeOf, trophyOf } from '../../../core/partage.ts';
import type { Props } from '../nav';
import { Ouverture } from '../ouverture';
import { around, Plan } from '../plan';
import { Depart } from '../affiche';
import { Button, day, Page, S, Status, useSay, useLook, Nom } from '../ui';
import { tr } from '../../../core/langue.ts';

/** Bouteille reçue par lien : son départ, puis le message une fois la date passée. */
export function LettrePrivee({ route, navigation }: Props<'lettre'>) {
  const { T } = useLook();
  const { secret } = route.params, end = useRef<ComponentRef<typeof View>>(null);
  const [b, setB] = useState<Data | null>(null), [say, setSay, run] = useSay(), [opened, setOpened] = useState(false), [film, setFilm] = useState(false);
  useEffect(() => { void run(async () => {
    // Une bouteille déjà lue s'affiche tout de suite, même sans réseau.
    const copy = copyOf<Data>(secret);
    if (copy) { setB(copy); setOpened(true); } else setSay({ text: tr('La bouteille approche…') });
    try {
      const r = await api<Data>('GET', `/b/${encodeURIComponent(secret)}/fiche`);
      // À ouvrir sur place : la même fiche que les bouteilles de la carte, avec la flèche, les indices et le passage sans réseau.
      if (r.status === 'a_ouvrir' && r.card) { keepPrivate(r.card.id, secret, r.card); void fetchPlan(r.card.id, `/b/${encodeURIComponent(secret)}`, r.card).catch(() => {}); return navigation.replace('bouteille', { id: r.card.id }); }
      if (r.status === 'ouverte') void keepCopy(secret, r);
      setB(copyOf<Data>(secret) ?? r);
      setSay(null);
    } catch (e) {
      if (copy && e instanceof ApiError && e.status === 404) { dropCopy(secret); setB(null); throw e; }
      if (copy) return;
      const kept = privateOf(secret);
      if (!kept) throw e;
      navigation.replace('bouteille', { id: kept });
    }
  }); }, [secret]);
  if (!b) return <Page><Status say={say} /></Page>;
  // Fermée d'abord, avec ce que l'auteur laisse voir. Une bouteille d'avant ce choix s'ouvre directement.
  // Les mots du lien peuvent changer : seul le code désigne la bouteille.
  const id = `lettre-${codeOf(secret) ?? secret}`;
  const here = b.status === 'ouverte', open = here && (opened || !b.card), card = b.card, text = card ? closedText(card) : [], left = card ? contents(hiddenFiles(card)) : '';
  return (<>
    <Page>
      {open ? null : <Depart text={tr`${(card ?? b).from || tr('Quelqu\'un')} t'a envoyé une bouteille`} max={70} />}
      {open ? <Letter heading={b.to ? tr`${b.to}, cette bouteille est pour toi` : tr('Cette bouteille est pour toi')} o={b} report={(r) => api('POST', `/b/${encodeURIComponent(secret)}/report`, r)} /> : here ? null : <Text style={T.p}>{tr`Elle est encore en mer. Reviens l'ouvrir le ${day(b.arrives_at)}.`}</Text>}
      {!open && card ? <View style={S.bloc}>
        {card.title ? <Nom said={card.title} or="" /> : null}
        {text.length ? <TexteFerme parts={text} /> : null}
        <Files files={card.files} />
        {left ? <Text style={T.p}>{tr`Dedans, à découvrir : ${left}.`}</Text> : null}
        <FicheLieu b={card} before />
      </View> : null}
      {open ? <View ref={end} collapsable={false} style={{ marginTop: -18 }} /> : null}
      {here && !open ? <Button big label={tr('Ouvrir la bouteille')} onPress={() => setFilm(true)} /> : null}
      {open && needsNetwork(b.files) ? <Text style={T.doux}>{tr('Un fichier de cette bouteille ne se lit qu\'avec du réseau.')}</Text> : null}
      {open ? <>
        <Reponse id={id} title={b.title ?? ''} from={b.from} receipt={receiptFor(id)} signed={answered(id)} path={`/b/${encodeURIComponent(secret)}`} />
        <Trouvaille t={trophyOf(null, true, new Date().toISOString())} />
      </> : null}
      {open ? <FicheLieu b={b} /> : null}
      {open ? <Garder what={{ secret }} ask={!film} end={end} /> : null}
      <View style={{ height: 240, overflow: 'hidden' }}><Plan pins={[{ id: secret, lat: b.lat, lon: b.lon, label: b.title || tr('Point de départ'), place: b.place }]} initialRegion={around(b, 300)} /></View>
      <Text style={T.doux}>{tr`Jetée le ${day(b.thrown_at)}, ${b.place === 'exacte' ? '' : tr('vers ')}${formatPos(b)}`}</Text>
    </Page>
    {film ? <Ouverture onFull={() => setOpened(true)} onDone={() => setFilm(false)} /> : null}
  </>);
}
