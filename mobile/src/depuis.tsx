import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { countsAt, dateOf, dayOf, dotsAt, firstDay, steps, TEINTE, type Depuis, type Dot } from '../../core/depuis.ts';
import { LOCALE, tr } from '../../core/langue.ts';
import { api } from './api';
import { load, save } from './stock';
import { Button, C, day, S, Status, useLook, useSay } from './ui';

const KEY = 'carte-depuis';

/** Toutes les bouteilles depuis le début : le nombre, et la carte qui se remplit. La dernière réponse reste lisible sans réseau. */
export function DepuisLeDebut({ onDots }: { onDots: (dots: Dot[]) => void }) {
  const { T } = useLook(), [say, , run] = useSay();
  const [d, setD] = useState<Depuis | null>(() => load<Depuis | null>(KEY, null)), today = dayOf(Date.now()), first = d && firstDay(d);
  const [at, setAt] = useState(today), [playing, setPlaying] = useState(false);
  useEffect(() => { void run(async () => { try { const r = await api<Depuis>('GET', '/carte/depuis'); save(KEY, r); setD(r); } catch (e) { if (!load(KEY, null)) throw e; } }); }, []);
  useEffect(() => { if (d) onDots(dotsAt(d, at)); }, [d, at]);
  useEffect(() => () => onDots([]), []);
  useEffect(() => {
    if (!playing || first === null) return;
    const list = steps(first, today, 40);
    let i = 0;
    setAt(list[0]);
    const t = setInterval(() => { if (++i >= list.length) setPlaying(false); else setAt(list[i]); }, 250);
    return () => { clearInterval(t); setAt(today); };
  }, [playing]);
  const c = useMemo(() => (d ? countsAt(d, at) : null), [d, at]), n = (v: number) => v.toLocaleString(LOCALE);
  const key = (color: string, text: string) => <View style={[S.ligne, { gap: 8 }]}><View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.nuit, backgroundColor: color }} /><Text style={T.p}>{text}</Text></View>;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 10 }}>
      <Status say={say} />
      {c && first !== null ? <>
        <Text style={T.chiffre}>{c.thrown > 1 ? tr`${n(c.thrown)} bouteilles jetées` : tr`${n(c.thrown)} bouteille jetée`}</Text>
        <Text style={T.doux}>{at >= today ? tr`Depuis le ${day(dateOf(first))}.` : tr`Le ${day(dateOf(at))}.`}</Text>
        <View style={[S.ligne, { gap: 20 }]}>{key(TEINTE.jetee, tr`Jetée`)}{key(TEINTE.ouverte, tr`Ouverte (${n(c.opened)})`)}</View>
        <Button label={playing ? tr('Arrêter') : tr('Rejouer depuis le début')} onPress={() => setPlaying(!playing)} />
        <Text style={T.doux}>{tr('Les bouteilles privées comptent dans le total, mais leur lieu ne se montre jamais. Une bouteille terminée garde un point, sans son lieu exact.')}</Text>
      </> : d ? <Text style={T.p}>{tr('Pas encore de bouteille ici.')}</Text> : null}
    </ScrollView>
  );
}
