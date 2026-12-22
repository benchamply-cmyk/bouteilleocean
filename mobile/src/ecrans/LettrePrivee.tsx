import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import type { Letter as Data } from '../../../core/types.ts';
import { api } from '../api';
import { Letter } from '../lettre';
import type { Props } from '../nav';
import { around, Plan } from '../plan';
import { BottleArt, day, Page, Status, T, useSay } from '../ui';

/** Bouteille reçue par lien : son départ, puis le message une fois la date passée. */
export function LettrePrivee({ route }: Props<'lettre'>) {
  const { secret } = route.params;
  const [b, setB] = useState<Data | null>(null), [say, setSay, run] = useSay();
  useEffect(() => { void run(async () => { setSay({ text: 'La bouteille approche…' }); setB(await api<Data>('GET', `/b/${encodeURIComponent(secret)}`)); setSay(null); }); }, [secret]);
  if (!b) return <Page><Status say={say} /></Page>;
  const open = b.status === 'ouverte';
  return (
    <Page>
      <BottleArt />
      <Text accessibilityRole="header" style={T.h1}>{open ? (b.to ? `${b.to}, cette bouteille est pour toi` : 'Cette bouteille est pour toi') : `${b.from || 'Quelqu\'un'} t'a envoyé une bouteille`}</Text>
      {open ? <Letter o={b} report={(reason) => api('POST', `/b/${encodeURIComponent(secret)}/report`, { reason })} /> : <Text style={T.p}>Elle est encore en mer. Reviens l'ouvrir le {day(b.arrives_at)}.</Text>}
      <View style={{ height: 240, borderRadius: 12, overflow: 'hidden' }}><Plan pins={[{ id: 'b', lat: b.lat, lon: b.lon, label: 'Point de départ', place: b.place }]} initialRegion={around(b, 300)} /></View>
      <Text style={T.doux}>Jetée le {day(b.thrown_at)}, {b.place === 'exacte' ? '' : 'vers '}{formatPos(b)}</Text>
    </Page>
  );
}
