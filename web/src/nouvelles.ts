import { api, session, type MyBottle } from './api.ts';
import { news, seenNow, type Seen } from '../../core/nouvelles.ts';
import { tr } from '../../core/langue.ts';

const KEY = 'nouvelles-vues';
const seen = (): Seen | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Seen | null; } catch { return null; } };
/** Nouvelles pas encore regardées. La première liste reçue sur cet appareil sert de départ. */
export function freshNews(list: MyBottle[]): Record<string, number> {
  if (!seen()) localStorage.setItem(KEY, JSON.stringify(seenNow(list)));
  return news(list, seen());
}
export const sawNews = (b: MyBottle): void => localStorage.setItem(KEY, JSON.stringify({ ...seen(), ...seenNow([b]) }));
export const forgetNews = (): void => localStorage.removeItem(KEY);

/** Marque le lien « Mes bouteilles » du menu s'il y a du nouveau. Demandé une fois par ouverture du site. */
let asked: Promise<MyBottle[]> | null = null;
export async function markMenu(link: HTMLElement): Promise<void> {
  if (!session.get()) return;
  const n = Object.keys(freshNews(await (asked ??= api<{ bottles: MyBottle[] }>('GET', '/bottles').then((r) => r.bottles)))).length;
  if (n) { link.dataset.nouveau = String(n); link.setAttribute('aria-label', tr`Mes bouteilles, ${n} avec du nouveau`); }
}
