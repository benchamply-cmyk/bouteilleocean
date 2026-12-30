import { tr } from './langue.ts';
import type { Invite } from './types.ts';

/** Code d'invitation tel qu'il est écrit ou collé. Un lien ou un message entier convient aussi : seul son code est gardé. */
export function inviteCode(text: string): string {
  const link = /\/invitation\/([A-Za-z0-9-]+)/.exec(text);
  return (link ? link[1] : text).trim();
}

/** Message prêt à envoyer. Le code y est écrit en clair, pour le saisir aussi dans l'app. */
export const inviteText = (i: Invite): string => tr`Je t'invite sur Bouteille Ocean, des messages en bouteille à trouver en vrai. Crée ton compte ici : ${i.url}` + `\n\n${tr`Code d'invitation : ${i.code}`}`;

/** Le code à 6 chiffres dans ce qui est tapé ou collé, même avec le texte de l'e-mail autour. Vide s'il n'est pas complet. */
export const sixDigits = (text: string): string => /(?<!\d)\d{3}[\s-]?\d{3}(?!\d)/.exec(text)?.[0].replace(/\D/g, '') ?? '';
