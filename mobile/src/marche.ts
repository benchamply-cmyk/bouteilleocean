import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { distanceKm } from '../../core/geo.ts';
import type { Hint, PublicBottle } from '../../core/types.ts';
import { api } from './api';
import { keepFix, lastFix, locate, toFix, type Fix } from './position';
import { load, save } from './stock';
import { keepStep } from './guide';
import { isPrivate, pathOf } from './privees';
import { proof } from './trouvailles';
import { useSay, type Say } from './ui';

export type Marche = { me: Fix | null; setMe: (p: Fix) => void; /** Suit la marche. */ on: boolean; /** Nord du téléphone, en degrés, ou null sans boussole. */ north: number | null; hints: Hint[]; /** Distance du prochain indice, null s'il n'en reste pas, absente tant qu'on ne la connaît pas. */ next?: number | null; say: Say | null; start: () => Promise<Fix | null> };

/**
 * La marche vers une bouteille : position, boussole et indices, d'un seul geste. Rien ne démarre sans lui.
 * La distance et la flèche se passent de réseau. Le suivi s'arrête quand la page n'est plus devant, et reprend quand elle revient.
 */
export function useMarche(id: string, b: PublicBottle | undefined, done: boolean): Marche {
  const [me, setMe] = useState<Fix | null>(lastFix), [on, setOn] = useState(false), [north, setNorth] = useState<number | null>(null);
  const [list, setList] = useState<Hint[]>(() => load(`indices:${id}`, [])), [next, setNext] = useState<number | null>(), [say, , run] = useSay();
  const asked = useRef<{ p: Fix; at: number; ok: boolean } | null>(null), alive = useRef(true), hints = !!b?.hints && !done, guided = isPrivate(id) && !done;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const ask = useCallback(async (p: Fix) => {
    // Une demande au plus toutes les 10 secondes, et seulement après un vrai déplacement.
    if (!hints || (asked.current && (Date.now() - asked.current.at < 10_000 || (asked.current.ok && distanceKm(asked.current.p, p) < 0.02)))) return;
    const mine: { p: Fix; at: number; ok: boolean } = asked.current = { p, at: Date.now(), ok: false };
    await run(async () => {
      const r = await api<{ hints: Hint[]; next: number | null }>('POST', `${pathOf(id)}/hints`, { ...p, ...proof(id) });
      mine.ok = true;
      // Un indice dévoilé reste lisible sans réseau.
      save(`indices:${id}`, r.hints);
      if (alive.current) { setList(r.hints); setNext(r.next); }
    });
  }, [hints, id, run]);
  const moved = useCallback((p: Fix) => { if (guided) keepStep(id, p); if (alive.current) setMe(keepFix(p)); void ask(p); }, [ask, guided, id]);
  useFocusEffect(useCallback(() => {
    if (!on || done) return;
    let live = true;
    const subs: Location.LocationSubscription[] = [], keep = (s: Location.LocationSubscription) => { if (live) subs.push(s); else s.remove(); };
    void run(async () => {
      keep(await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 5 }, (p) => moved(toFix(p))));
      // Le nord géographique manque parfois : le nord magnétique suffit à marcher dans la bonne direction.
      keep(await Location.watchHeadingAsync((h) => { if (live) setNorth(Math.round((h.trueHeading >= 0 ? h.trueHeading : h.magHeading) / 3) * 3); }));
    });
    return () => { live = false; subs.forEach((s) => s.remove()); };
  }, [on, done, moved, run]));
  const start = async () => {
    let p: Fix | null = null;
    await run(async () => { p = await locate(); });
    if (p && alive.current) { if (guided) keepStep(id, p); setMe(p); setOn(true); void ask(p); }
    return p;
  };
  return { me, setMe, on, north, hints: list, next, say, start };
}
