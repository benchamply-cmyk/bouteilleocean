import { news, seenNow, type Seen } from '../../core/nouvelles.ts';
import type { MyBottle } from '../../core/types.ts';
import { myKnown } from './carte';
import { changed, load, save } from './stock';

const SEEN = 'nouvelles-vues', TOLD = 'nouvelles-dites', ON = 'nouvelles';
export const newsOn = (): boolean => load(ON, false);
export const setNewsOn = (on: boolean): void => { save(ON, on); save(TOLD, seenNow(myKnown())); changed(); };

/** Nouvelles pas encore regardées, par bouteille. */
export const freshNews = (): Record<string, number> => news(myKnown(), load<Seen | null>(SEEN, null));
/** La première liste reçue sert de départ : ce qui précède l'installation n'est pas une nouvelle. */
export const startNews = (list: MyBottle[]): void => { if (!load<Seen | null>(SEEN, null)) save(SEEN, seenNow(list)); };
export function sawNews(b: MyBottle): void {
  if (!freshNews()[b.id]) return;
  save(SEEN, { ...load<Seen>(SEEN, {}), ...seenNow([b]) });
  changed();
}
/** Bouteilles dont une notification n'a pas encore parlé. */
export function untold(list: MyBottle[]): MyBottle[] {
  const told = load<Seen | null>(TOLD, null), fresh = news(list, told);
  save(TOLD, seenNow(list));
  return list.filter((b) => fresh[b.id]);
}
