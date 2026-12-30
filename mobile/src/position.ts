import * as Location from 'expo-location';
import type { Point } from '../../core/geo.ts';
import { tr } from '../../core/langue.ts';

export type Fix = Point & { accuracy: number };
export const toFix = (p: Location.LocationObject): Fix => ({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.max(0, p.coords.accuracy ?? 0) });

/** Dernière position demandée, tant qu'elle est récente : une autre page s'en sert sans relancer le GPS. */
let last: { p: Fix; at: number } | null = null;
export const lastFix = (): Fix | null => (last && Date.now() - last.at < 600_000 ? last.p : null);
export const keepFix = (p: Fix): Fix => { last = { p, at: Date.now() }; return p; };

/** Position précise, demandée seulement après un geste de la personne. Au large et sans réseau, le GPS peut être long. */
export async function locate(seconds = 45): Promise<Fix> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error(tr('La position est refusée. Autorise-la pour Bouteille Ocean dans les réglages du téléphone.'));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return keepFix(toFix(await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest }),
      new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error(tr('trop long'))), seconds * 1000); }),
    ])));
  } catch { throw new Error(tr('Position introuvable. Réessaie à ciel ouvert.')); } finally { clearTimeout(timer); }
}
