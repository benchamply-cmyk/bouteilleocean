import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatPos } from '../../../core/geo.ts';
import type { Letter as Data } from '../../../core/types.ts';
import { api } from '../api';
import { Letter } from '../lettre';
import type { Props } from '../nav';
import { around, Plan } from '../plan';
import { Timbre } from '../timbres';
import { day, Page, Status, T, useSay } from '../ui';

/** Bouteille reçue par lien : son départ, puis le message une fois la date passée. */
export function LettrePrivee({ route }: Props<'lettre'>) {
  const { secret } = route.params;
  const [b, setB] = useState<Data | null>(null), [say, setSay, run] = useSay();
  useEffect(() => { void run(async () => { setSay({ text: 'La bouteille approche…' }); setB(await api<Data>('GET', `/b/${encodeURIComponent(secret)}`)); setSay(null); }); }, [secret]);
  if (!b) return <Page><Status say={say} /></Page>;
  const open = b.status === 'ouverte';
  return (
    <Page>
      {open ? null : <><Timbre b={{ id: secret }} width={130} tilt={-3} /><Text accessibilityRole="header" style={T.h1}>{`${b.from || 'Quelqu\'un'} t'a envoyé une bouteille`}</Text></>}
      {open ? <Letter id={secret} heading={b.to ? `${b.to}, cette bouteille est pour toi` : 'Cette bouteille est pour toi'} o={b} report={(reason) => api('POST', `/b/${encodeURIComponent(secret)}/report`, { reason })} /> : <Text style={T.p}>Elle est encore en mer. Reviens l'ouvrir le {day(b.arrives_at)}.</Text>}
      <View style={{ height: 240, borderRadius: 6, overflow: 'hidden' }}><Plan pins={[{ id: secret, lat: b.lat, lon: b.lon, label: b.title || 'Point de départ', place: b.place }]} initialRegion={around(b, 300)} /></View>
      <Text style={T.doux}>Jetée le {day(b.thrown_at)}, {b.place === 'exacte' ? '' : 'vers '}{formatPos(b)}</Text>
    </Page>
  );
}
