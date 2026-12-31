import { SITE_URL } from '../../core/liens.ts';

/** Texte « Éléments à tester » de TestFlight. Le lien d'invitation n'est jamais écrit dans le dépôt, public : il est repris d'une version précédente. */
const LIEN = /https:\/\/(?:bottle-earth\.com|bouteilleocean\.com)(\/invitation\/[A-Za-z0-9-]{4,40})/;

/** Lien le plus récent, toujours donné à l'adresse d'aujourd'hui. `textes` : du plus récent au plus ancien. */
export function lienInvitation(textes: (string | null | undefined)[]): string | null {
  for (const t of textes) { const m = LIEN.exec(t ?? ''); if (m) return SITE_URL + m[1]; }
  return null;
}

export function elementsATester(lien: string, aTester: string): string {
  const liste = aTester.trim();
  if (!liste) throw new Error('mobile/testflight/a-tester.txt est vide');
  const texte = `Avant d'ouvrir l'app, crée ton compte ici : ${lien}\nConnecte-toi ensuite dans l'app avec le même e-mail.\n\nÀ essayer :\n${liste}\n\nUn problème ? Fais une capture d'écran et envoie-la depuis TestFlight.`;
  if (texte.length > 4000) throw new Error(`Texte de ${texte.length} caractères, 4000 au plus chez Apple`);
  return texte;
}

/** À passer sur tout message affiché : les journaux GitHub sont publics. */
export const sansLien = (message: string): string => message.replace(/invitation\/[A-Za-z0-9-]+/g, 'invitation/…');
