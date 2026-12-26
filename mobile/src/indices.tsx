import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { distanceKm } from '../../core/geo.ts';
import type { Hint, PublicBottle } from '../../core/types.ts';
import { api } from './api';
import { locate, toFix, type Fix } from './position';
import { load, save } from './stock';
import { proof } from './trouvailles';
import { Button, C, metres, S, Status, T, useSay } from './ui';
import { tr } from '../../core/langue.ts';

/** Arrête la marche suivie par une autre bouteille : une seule à la fois, pour la batterie. */
let release: (() => void) | null = null;

/**
 * Indices dévoilés en marchant. Le suivi s'arrête quand on quitte la page.
 * `name` : dans la liste de la carte, le bouton est seul tant qu'on ne l'a pas touché, et VoiceOver dit de quelle bouteille il s'agit.
 */
export function Hints({ b, moved, name }: { b: PublicBottle; moved?: (p: Fix) => void; name?: string }) {
  const short = name !== undefined;
  const [list, setList] = useState<Hint[]>(() => (short ? [] : load(`indices:${b.id}`, []))), [on, setOn] = useState(false);
  const [say, setSay, run] = useSay();
  const last = useRef<{ p: Fix; at: number; ok: boolean } | null>(null), alive = useRef(true), sub = useRef<Location.LocationSubscription | null>(null), turn = useRef(0);
  const stop = useCallback(() => { turn.current++; sub.current?.remove(); sub.current = null; if (release === stop) release = null; if (alive.current) setOn(false); }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); }; }, [stop]);
  useFocusEffect(useCallback(() => stop, [stop]));
  const ask = async (p: Fix) => {
    if (!alive.current) return;
    moved?.(p);
    // Une demande au plus toutes les 10 secondes, et seulement après un vrai déplacement.
    if (last.current && (Date.now() - last.current.at < 10_000 || (last.current.ok && distanceKm(last.current.p, p) < 0.02))) return;
    const asked: { p: Fix; at: number; ok: boolean } = last.current = { p, at: Date.now(), ok: false };
    await run(async () => {
      const r = await api<{ hints: Hint[]; next: number | null }>('POST', `/carte/${b.id}/hints`, { ...p, ...proof(b.id) });
      asked.ok = true;
      setList(r.hints);
      // Un indice dévoilé reste lisible sans réseau.
      save(`indices:${b.id}`, r.hints);
      setSay({ text: r.next === null ? tr('Tu as tous les indices.') : tr`Prochain indice à moins de ${metres(r.next)}.` });
    });
  };
  const start = () => run(async () => {
    release?.();
    release = stop;
    const mine = turn.current;
    // Sans réseau, les indices déjà dévoilés restent lisibles ici aussi.
    if (short) setList(load(`indices:${b.id}`, []));
    await ask(await locate());
    if (mine !== turn.current) return;
    const s = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 10 }, (q) => void ask(toFix(q)));
    if (mine !== turn.current) return s.remove();
    sub.current = s; setOn(true);
  });
  const label = tr('Chercher les indices');
  return (
    <View style={[S.bloc, !short && { paddingVertical: 14, borderTopWidth: 3, borderBottomWidth: 3, borderColor: C.nuit }]}>
      {short ? null : <Text accessibilityRole="header" style={T.h2}>{tr('Indices')}</Text>}
      {list.map((x, i) => <Text key={x.m} style={short ? T.label : T.lettre}>{i + 1}. {x.text}</Text>)}
      <Status say={say ?? (short ? null : { text: tr`${b.hints > 1 ? tr`${b.hints} indices se dévoilent` : tr('Un indice se dévoile')} quand tu approches.` })} />
      {on ? <Text style={T.doux}>{tr('Les indices suivent ta marche tant que cette page est ouverte.')}</Text> : <Button kind="contour" label={label} spoken={short ? `${label} : ${name}` : undefined} onPress={start} />}
    </View>
  );
}
