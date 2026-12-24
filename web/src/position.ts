import type { Point } from '../../core/geo.ts';
import { tr } from '../../core/langue.ts';

export type Fix = Point & { accuracy: number };

/** Position précise de l'appareil, demandée seulement après un geste de la personne. */
export function locate(): Promise<Fix> {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error(tr('Cet appareil ne donne pas sa position.')));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => fail(new Error(e.code === e.PERMISSION_DENIED
        ? tr('La position est refusée. Autorise-la pour ce site dans les réglages du navigateur.')
        : tr('Position introuvable. Réessaie à ciel ouvert.'))),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}
