/** Parcours vus par leur auteur : chaque étape, dans l'ordre où elle se dévoile. */
import type { MyBottle } from './types.ts';
import { tr } from './langue.ts';

export type Step = { b: MyBottle; /** 1 pour le départ. Deux étapes de même rang se dévoilent ensemble. */ rank: number };
/** Chaque parcours commence par son départ. Une bouteille seule n'en est pas un. */
export function trails(list: MyBottle[]): Step[][] {
  const next = new Map<string, MyBottle[]>(), known = new Set(list.map((b) => b.id));
  for (const b of list) if (b.visibility === 'publique' && b.after_id && known.has(b.after_id)) next.set(b.after_id, [...(next.get(b.after_id) ?? []), b]);
  const when = (b: MyBottle) => b.thrown_at ?? '9';
  return list.filter((b) => b.visibility === 'publique' && !known.has(b.after_id) && next.has(b.id)).map((first) => {
    const out: Step[] = [], seen = new Set<string>(), queue: Step[] = [{ b: first, rank: 1 }];
    for (let s = queue.shift(); s; s = queue.shift()) {
      if (seen.has(s.b.id)) continue;
      seen.add(s.b.id); out.push(s);
      queue.push(...(next.get(s.b.id) ?? []).sort((x, y) => when(x).localeCompare(when(y))).map((b) => ({ b, rank: s!.rank + 1 })));
    }
    return out;
  });
}
/** Ce que l'auteur lit d'une étape : d'abord son état, puis combien de personnes sont arrivées jusque-là. */
export const reached = ({ b }: Step): string => (b.suspended ? tr('Retirée pour vérification') : b.status === 'brouillon' ? tr('Brouillon, pas encore jetée') : b.status === 'finie' ? tr('Terminée') : b.held ? tr('En vérification')
  : b.found ? tr`${b.found} personne${b.found > 1 ? 's' : ''} jusqu'ici` : tr('Personne jusqu\'ici'));
