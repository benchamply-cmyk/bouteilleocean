import * as Location from 'expo-location';
import { AppState } from 'react-native';
import { addPas, clearTrajet, dueTrajet, flushTrajet, PRECIS_M, readTrajet, setTrajet } from '../../core/trajet.ts';
import { api } from './api';
import { lastFix, locate, toFix, type Fix } from './position';
import { changed, session, store } from './stock';
import { refreshTrace } from './trace';

const now = () => Date.now() / 1000;
export const trajet = () => readTrajet(store);
export const forgetTrajet = (): void => clearTrajet(store);

/** Position sans rien demander : l'autorisation se donne en lançant le trajet, jamais à l'ouverture de l'app. */
async function quiet(): Promise<Fix | null> {
  if (lastFix()) return lastFix();
  if (!(await Location.getForegroundPermissionsAsync()).granted) return null;
  // Au large, le GPS seul peut être long : après une minute, ce sera pour la prochaine ouverture.
  const p = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), new Promise<null>((ok) => setTimeout(() => ok(null), 60_000))]);
  return p && toFix(p);
}

let running = false;
/** À l'ouverture de l'app et au retour du réseau : note un point s'il est temps, puis envoie ce qui attend. */
export async function sendTrajet(): Promise<void> {
  if (running || !session.get()) return;
  running = true;
  try {
    if (AppState.currentState === 'active' && dueTrajet(store, now())) {
      const p = await quiet();
      if (p && p.accuracy <= PRECIS_M && trajet().on) addPas(store, p, now());
    }
    if (await flushTrajet(store, api)) await refreshTrace(true);
  } catch { /* La prochaine ouverture recommence. */ } finally { running = false; changed(); }
}
/** Le premier départ demande du réseau : c'est le serveur qui garde le trajet. */
export async function startTrajet(): Promise<void> {
  await locate();
  await api('POST', '/trace/points', { points: [], start: true });
  setTrajet(store, true);
  await addHere();
}
export function stopTrajet(): void { setTrajet(store, false); changed(); }
/** « Ajouter ma position » : gardée ici, partie dès que le réseau le permet. */
export async function addHere(): Promise<void> {
  const p = await locate();
  addPas(store, p, now(), true);
  changed();
  await sendTrajet();
}
