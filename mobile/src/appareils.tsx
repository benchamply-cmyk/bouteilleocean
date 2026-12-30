import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import type { Device } from '../../core/types.ts';
import { api } from './api';
import { Button, day, Link, S, Status, useSay, useLook } from './ui';
import { tr } from '../../core/langue.ts';

/** Nom de cet appareil dans la liste des appareils connectés. */
export const DEVICE = `App · ${Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : 'Android'}`;

/** Appareils connectés au compte, dans les réglages. */
export function Appareils() {
  const { T } = useLook();
  const [list, setList] = useState<Device[]>([]), [say, , run] = useSay();
  const load = async () => setList((await api<{ sessions: Device[] }>('GET', '/me/sessions')).sessions);
  useEffect(() => { void load().catch(() => {}); }, []);
  const drop = (path: string) => run(async () => { await api('DELETE', path); await load(); });
  if (!list.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Appareils connectés')}</Text>
      {list.map((s) => <View key={s.id} style={[S.ligne, { justifyContent: 'space-between' }]}>
        <View style={{ flex: 1 }}>
          <Text style={T.p}>{s.device || tr('Appareil sans nom')}</Text>
          <Text style={T.doux}>{s.current ? tr('Cet appareil') : s.seen_at ? tr`Utilisé le ${day(s.seen_at)}` : tr('Pas utilisé récemment')}</Text>
        </View>
        {s.current ? null : <Link label={tr('Déconnecter')} onPress={() => drop(`/me/sessions/${s.id}`)} />}
      </View>)}
      <Status say={say} />
      {list.length > 1 ? <Button kind="contour" label={tr('Déconnecter tous les autres')} onPress={() => drop('/me/sessions')} /> : null}
    </View>
  );
}
