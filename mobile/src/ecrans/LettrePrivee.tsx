import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import type { Letter as Data } from '../../../core/types.ts';
import { api, ApiError } from '../api';
import { copyOf, dropCopy, keepCopy, needsNetwork } from '../copies';
import { Letter } from '../lettre';
import { FicheLieu } from '../lieu';
import { answered } from '../passages';
import { Reponse, Trouvaille } from '../reponse';
import { receiptFor } from '../trouvailles';
import { codeOf, trophyOf } from '../../../core/partage.ts';
import type { Props } from '../nav';
import { around, Plan } from '../plan';
import { Depart } from '../affiche';
import { day, Page, Status, useSay, useLook } from '../ui';
import { tr } from '../../../core/langue.ts';

/** Bouteille reçue par lien : son départ, puis le message une fois la date passée. */
export function LettrePrivee({ route }: Props<'lettre'>) {
  const { T } = useLook();
  const { secret } = route.params;
  const [b, setB] = useState<Data | null>(null), [say, setSay, run] = useSay();
  useEffect(() => { void run(async () => {
    // Une bouteille déjà lue s'affiche tout de suite, même sans réseau.
    const copy = copyOf<Data>(secret);
    if (copy) setB(copy); else setSay({ text: tr('La bouteille approche…') });
    try {
      const r = await api<Data>('GET', `/b/${encodeURIComponent(secret)}`);
      if (r.status === 'ouverte') void keepCopy(secret, r);
      setB(copyOf<Data>(secret) ?? r);
      setSay(null);
    } catch (e) {
      if (copy && e instanceof ApiError && e.status === 404) { dropCopy(secret); setB(null); throw e; }
      if (!copy) throw e;
    }
  }); }, [secret]);
  if (!b) return <Page><Status say={say} /></Page>;
  // Les mots du lien peuvent changer : seul le code désigne la bouteille.
  const open = b.status === 'ouverte', id = `lettre-${codeOf(secret) ?? secret}`;
  return (
    <Page>
      {open ? null : <Depart text={tr`${b.from || tr('Quelqu\'un')} t'a envoyé une bouteille`} max={70} />}
      {open ? <Letter heading={b.to ? tr`${b.to}, cette bouteille est pour toi` : tr('Cette bouteille est pour toi')} o={b} report={(r) => api('POST', `/b/${encodeURIComponent(secret)}/report`, r)} /> : <Text style={T.p}>{tr`Elle est encore en mer. Reviens l'ouvrir le ${day(b.arrives_at)}.`}</Text>}
      {needsNetwork(b.files) ? <Text style={T.doux}>{tr('Un fichier de cette bouteille ne se lit qu\'avec du réseau.')}</Text> : null}
      {open ? <>
        <Reponse id={id} title={b.title ?? ''} from={b.from} receipt={receiptFor(id)} signed={answered(id)} path={`/b/${encodeURIComponent(secret)}`} />
        <Trouvaille t={trophyOf(null, true, new Date().toISOString())} />
      </> : null}
      {open ? <FicheLieu b={b} /> : null}
      <View style={{ height: 240, overflow: 'hidden' }}><Plan pins={[{ id: secret, lat: b.lat, lon: b.lon, label: b.title || tr('Point de départ'), place: b.place }]} initialRegion={around(b, 300)} /></View>
      <Text style={T.doux}>{tr`Jetée le ${day(b.thrown_at)}, ${b.place === 'exacte' ? '' : tr('vers ')}${formatPos(b)}`}</Text>
    </Page>
  );
}
