import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { news, seenNow, type Seen } from '../../core/nouvelles.ts';
import type { MyBottle } from '../../core/types.ts';
import { myKnown } from './carte';
import { api } from './api';
import { changed, load, save, session } from './stock';

const SEEN = 'nouvelles-vues', TOLD = 'nouvelles-dites', ON = 'nouvelles', PUSH = 'nouvelles-serveur';
export const newsOn = (): boolean => load(ON, false);
export const setNewsOn = (on: boolean): void => {
  save(ON, on); save(TOLD, seenNow(myKnown())); changed();
  if (on) void joinPush(); else { save(PUSH, false); void api('DELETE', '/me/phone').catch(() => {}); }
};

/** Vrai quand le serveur prévient lui-même ce téléphone, aussitôt. Sinon, l'app cherche les nouvelles à ses réveils. */
export const pushed = (): boolean => load(PUSH, false);
/** Donne au serveur l'adresse de ce téléphone chez Apple. À refaire à chaque ouverture et à chaque connexion : elle peut changer. Android garde la recherche par l'app, sans service de Google. */
export async function joinPush(): Promise<void> {
  if (Platform.OS !== 'ios' || !newsOn() || !session.get()) return;
  let device = '';
  // Version signée sans ce droit, ou autorisation retirée : l'app continue seule.
  try { if ((await Notifications.getPermissionsAsync()).granted) device = String((await Notifications.getDevicePushTokenAsync()).data); } catch (e) { console.warn('notification', (e as Error).message); }
  if (!device) { save(PUSH, false); changed(); return; }
  // Sans réseau, le dernier état connu reste juste.
  try { save(PUSH, (await api<{ on: boolean }>('PUT', '/me/phone', { device })).on && newsOn()); changed(); } catch { /* nouvel essai à la prochaine ouverture */ }
}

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
