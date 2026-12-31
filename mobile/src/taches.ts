import * as BackgroundTask from 'expo-background-task';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Alert, AppState, Platform } from 'react-native';
import { alertText, HERE, planZones, type Zone } from '../../core/alertes.ts';
import { distanceKm } from '../../core/geo.ts';
import { newsText } from '../../core/nouvelles.ts';
import { knownBottles, myKnown, refreshMap, refreshMine } from './carte';
import { sendCopies, sendWaiting, waiting } from './envoi';
import { newsOn, pushed, untold } from './nouvelles';
import { sendPassages } from './passages';
import { toFix } from './position';
import { changed, load, save, session } from './stock';
import { localFinds } from './trouvailles';
import { tr } from '../../core/langue.ts';

const WATCH = 'bouteilles-proches', WAKE = 'reveil';
const ON = 'alertes', ALERTED = 'alertes-vues', LAST = 'alerte-derniere', AROUND = 'zone-ici';
/** Au plus une alerte toutes les cinq minutes : une ville pleine de bouteilles ne doit pas sonner sans arrêt. */
const QUIET_MS = 5 * 60_000;

export const alertsOn = (): boolean => load(ON, false);

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

const notify = (title: string, body: string, data: Record<string, string>) =>
  Notifications.scheduleNotificationAsync({ content: { title, body, data, sound: true }, trigger: null });

/** Envoie ce qui attend. Si l'app n'est pas à l'écran, une notification le dit. */
async function sendQuietly(): Promise<void> {
  const n = await sendWaiting();
  await sendCopies().catch(() => {});
  const [found, ...more] = await sendPassages();
  if (found && AppState.currentState !== 'active') await notify(more.length ? tr`${more.length + 1} bouteilles sont ouvertes` : tr('Ta bouteille est ouverte'), tr`Le réseau est revenu : « ${found.title || tr`Bouteille n° ${found.num}`} » peut se lire.`, { page: 'bouteille', id: found.id });
  const left = waiting().some((w) => w.error);
  if (n && AppState.currentState !== 'active') await notify(n > 1 ? tr`${n} bouteilles sont parties` : tr('Ta bouteille est partie'), left ? tr('Une autre a été refusée : ouvre l\'app pour voir pourquoi.') : tr('Le réseau est revenu, elle est publiée.'), { page: 'miennes' });
}

/** Bouteilles trouvées depuis le dernier passage, cherchées par le téléphone quand le serveur ne peut pas le prévenir lui-même. */
async function tellNews(): Promise<void> {
  if (!newsOn() || !session.get()) return;
  const [b, ...more] = untold(await refreshMine());
  if (b && !pushed() && AppState.currentState !== 'active') await notify(more.length ? tr`Des nouvelles de ${more.length + 1} bouteilles` : tr('Des nouvelles de ta bouteille'), newsText(b), more.length ? { page: 'miennes' } : { page: 'mienne', id: b.id });
}
export async function allowNotifications(): Promise<void> {
  if (!(await Notifications.requestPermissionsAsync()).granted) throw new Error(tr('Les notifications sont refusées. Autorise-les pour Bouteille Ocean dans les réglages du téléphone.'));
}

/** Choisit de nouveau les zones à surveiller autour de la personne. Le calcul se fait sur le téléphone. */
export async function watchAround(): Promise<void> {
  if (!alertsOn()) return;
  const p = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 200 }) ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const skip = new Set([...load<string[]>(ALERTED, []), ...localFinds().map((f) => f.bottle_id), ...myKnown().map((b) => b.id)]);
  const zones = planZones(knownBottles(), toFix(p), skip, Date.now());
  save(AROUND, zones.at(-1));
  await Location.startGeofencingAsync(WATCH, zones.map((z) => ({ identifier: z.id, latitude: z.lat, longitude: z.lon, radius: z.radius, notifyOnEnter: z.id !== HERE, notifyOnExit: z.id === HERE })));
}

async function near(id: string): Promise<void> {
  const b = knownBottles().find((q) => q.id === id);
  const seen = load<string[]>(ALERTED, []);
  if (!b || seen.includes(id) || Date.now() - load(LAST, 0) < QUIET_MS) return;
  save(ALERTED, [...seen, id].slice(-500));
  save(LAST, Date.now());
  const { title, body } = alertText(b);
  await notify(title, body, { page: 'bouteille', id });
}

/** iOS annonce aussi l'état de chaque zone à sa création : une « sortie » encore près du centre n'en est pas une. */
async function left(): Promise<void> {
  const z = load<Zone | null>(AROUND, null);
  const p = toFix(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  if (z && distanceKm(z, p) * 1000 < z.radius * 0.7) return;
  await refreshMap().catch(() => {});
  await watchAround();
}

TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(WATCH, async ({ data, error }) => {
  if (error || !data || !alertsOn()) return;
  try {
    if (data.region.identifier === HERE) { if (data.eventType === Location.GeofencingEventType.Exit) await left(); }
    else if (data.eventType === Location.GeofencingEventType.Enter) await near(data.region.identifier ?? '');
    // Le téléphone vient de réveiller l'app : autant tenter l'envoi.
    await sendQuietly();
  } catch (e) { console.warn('alerte', (e as Error).message); }
});

TaskManager.defineTask(WAKE, async () => {
  try {
    await sendQuietly();
    await tellNews().catch(() => {});
    // Sans carte neuve, les zones se recalculent sur la dernière reçue.
    if (alertsOn()) { await refreshMap().catch(() => {}); await watchAround(); }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});

/** Demande au téléphone de réveiller l'app de temps en temps, avec du réseau. Le moment exact est choisi par le système. */
export async function registerWake(): Promise<void> {
  if (await BackgroundTask.getStatusAsync() === BackgroundTask.BackgroundTaskStatus.Available) await BackgroundTask.registerTaskAsync(WAKE, { minimumInterval: 15 });
}

/** Google Play exige cette explication dans l'app, juste avant la demande d'Android : position, usage, app fermée. */
const explain = () => new Promise<boolean>((done) => Alert.alert(
  tr('Ta position, même app fermée'),
  tr('Bouteille Ocean utilise ta position pour te prévenir quand tu passes près d\'une bouteille, même quand l\'app est fermée ou que tu ne t\'en sers pas. Le calcul se fait sur ton téléphone : ta position n\'est envoyée à personne pour ces alertes.'),
  [{ text: tr('Annuler'), style: 'cancel', onPress: () => done(false) }, { text: tr('Continuer'), onPress: () => done(true) }],
  { onDismiss: () => done(false) },
));

/** Demande les autorisations une par une, avec une explication claire si l'une manque. */
export async function turnAlerts(on: boolean): Promise<void> {
  if (!on) {
    save(ON, false);
    changed();
    if (await Location.hasStartedGeofencingAsync(WATCH)) await Location.stopGeofencingAsync(WATCH);
    return;
  }
  if (Platform.OS === 'android' && !(await Location.getBackgroundPermissionsAsync()).granted && !await explain()) return;
  await allowNotifications();
  if (!(await Location.requestForegroundPermissionsAsync()).granted || !(await Location.requestBackgroundPermissionsAsync()).granted) {
    throw new Error(tr('Pour te prévenir app fermée, choisis Position, puis « Toujours », dans les réglages du téléphone.'));
  }
  save(ON, true);
  await refreshMap().catch(() => {});
  try { await watchAround(); } catch (e) {
    // Sans zone surveillée, l'interrupteur ne doit pas rester allumé.
    console.warn('alertes', (e as Error).message);
    save(ON, false);
    throw new Error(tr('Les alertes n\'ont pas pu démarrer : le téléphone n\'a pas donné ta position ou ne surveille pas les zones. Réessaie dehors.'));
  } finally { changed(); }
}
