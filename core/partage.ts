/** Envoi d'une bouteille privée, et image d'une trouvaille. Les messages partent du téléphone de la personne, jamais du serveur, qui ne reçoit aucun contact. */
import { instagramUrl, SITE_URL } from './liens.ts';
import { tr } from './langue.ts';

/** Longueur du code qui finit un lien privé (server/lib/Api.php). Les liens d'avant n'en ont pas. */
const CODE = /^(.*-)?([a-z0-9]{12})$/;
/** Une fin d'adresse a de 20 à 64 signes : les apps 11 et 12 n'en acceptent pas d'autres. */
const WORDS_MIN = 7, WORDS_MAX = 50;

/** « Joyeux Noël, Mamie ! » devient « joyeux-noel-mamie ». */
export const slug = (text: string): string => text.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z0-9]+/g, (s) => (/^[\u0300-\u036f]+$/.test(s) ? '' : '-')).replace(/^-+|-+$/g, '').slice(0, WORDS_MAX).replace(/-+$/, '');

/** Code du lien, ou null pour un lien d'avant, dont l'adresse ne se choisit pas. */
export const codeOf = (secret: string): string | null => (secret.length === 32 ? null : CODE.exec(secret)?.[2] ?? null);

/** Adresse d'une bouteille privée, avec les mots choisis. Seul le code compte : les mots se changent sans couper un lien déjà envoyé. */
export function letterUrl(site: string, secret: string, text = ''): string {
  const code = codeOf(secret), words = slug(text);
  if (!code || !words) return `${site}/b/${secret}`;
  return `${site}/b/${words.length < WORDS_MIN ? `bouteille-${words}` : words}-${code}`;
}

/** Prénom seul : la mention Instagram, si elle est là, ne se répète pas dans un message. */
export const firstName = (recipient: string): string => recipient.split('@')[0]!.trim();
/** Ajoute la mention au nom écrit dans la bouteille, une seule fois et sans dépasser sa place. */
export const mention = (recipient: string, name: string): string => `${firstName(recipient)} @${name}`.trim().slice(0, 60);

export type Contact = { kind: 'mail' | 'tel' | 'instagram'; value: string };
/** Reconnaît une adresse e-mail, un numéro de téléphone ou un compte Instagram, ou rend null. */
export function readContact(text: string): Contact | null {
  const t = text.trim();
  if (/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]{2,}$/.test(t)) return { kind: 'mail', value: t };
  const insta = /^(?:@|(?:https?:\/\/)?(?:www\.)?instagram\.com\/)([A-Za-z0-9._]{1,30})\/?(?:\?.*)?$/.exec(t);
  if (insta) return { kind: 'instagram', value: insta[1]!.toLowerCase() };
  const tel = t.replace(/[\s.()-]/g, '').replace(/^00/, '+');
  return /^\+?\d{6,15}$/.test(tel) ? { kind: 'tel', value: tel } : null;
}

export type Way = 'mail' | 'sms' | 'whatsapp' | 'instagram';
export const WAYS: [Way, string][] = [['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['mail', tr('E-mail')], ['instagram', 'Instagram']];
/** Le moyen qui va avec le contact donné ; WhatsApp reste proposé à côté pour un numéro. */
export const wayOf = (c: Contact | null): Way | null => (!c ? null : c.kind === 'tel' ? 'sms' : c.kind);

/** Ouvre l'app de messagerie, prête à envoyer. Instagram ne laisse pas préparer un message : son lien mène au profil, et le texte est à coller. */
export function wayUrl(way: Way, c: Contact | null, text: string, subject: string): string {
  const e = encodeURIComponent;
  if (way === 'mail') return `mailto:${c?.kind === 'mail' ? e(c.value).replace('%40', '@') : ''}?subject=${e(subject)}&body=${e(text)}`;
  if (way === 'sms') return `sms:${c?.kind === 'tel' ? c.value : ''}?&body=${e(text)}`;
  // Sans indicatif, WhatsApp ne reconnaît pas le numéro : il laisse alors choisir la personne.
  if (way === 'whatsapp') return `https://wa.me/${c?.kind === 'tel' && c.value.startsWith('+') ? c.value.slice(1) : ''}?text=${e(text)}`;
  return c?.kind === 'instagram' ? instagramUrl(c.value) : 'https://www.instagram.com/direct/inbox/';
}

export const letterSubject = (): string => tr('Une bouteille à la mer pour toi');
export function letterIntro(recipient: string): string {
  const name = firstName(recipient);
  return name ? tr`${name}, je t'ai jeté une bouteille à la mer.` : tr('Je t\'ai jeté une bouteille à la mer.');
}
export const letterText = (recipient: string, url: string): string => `${letterIntro(recipient)} ${tr`Ouvre-la ici : ${url}`}`;

// ---------- Montrer sa trouvaille ----------

/** Ce que l'image montre : seulement ce que la carte montre déjà à tous. Une bouteille privée ne dit rien de plus que son arrivée. */
export type Trophy = { letter: boolean; title: string; from: string; city: string; date: string; /** Où mène le partage. */ url: string };

type Seen = { id: string; title: string; from: string; city?: string; once: boolean };
/** `seen` : la bouteille telle que la carte la montre, ou null si elle n'y est pas (privée, étape d'un parcours, retirée). */
export const trophyOf = (seen: Seen | null, letter: boolean, date: string): Trophy => ({ letter, date, title: seen?.title ?? '', from: seen?.from ?? '', city: seen?.city ?? '',
  // Une bouteille unique déjà ouverte n'est plus à trouver : la carte en propose d'autres.
  url: seen && !seen.once ? `${SITE_URL}/carte/${seen.id}` : letter ? SITE_URL : `${SITE_URL}/carte` });
export const trophyHead = (t: Trophy): string => (t.letter ? tr('J\'ai reçu une bouteille à la mer') : tr('J\'ai trouvé une bouteille à la mer'));
export const trophyText = (t: Trophy): string => `${t.letter ? tr('J\'ai reçu une bouteille à la mer.') : t.from ? tr`J'ai trouvé la bouteille de ${t.from}.` : tr('J\'ai trouvé une bouteille à la mer.')} ${t.letter ? tr`Jette la tienne : ${t.url}` : tr`À toi de chercher la tienne : ${t.url}`}`;

/** Page du site qui dessine l'image pour l'app. Ce qui suit # reste sur l'appareil. */
export const trophyPath = (t: Trophy): string => `/trouvaille#${encodeURIComponent(JSON.stringify(t))}`;
export function readTrophy(hash: string): Trophy | null {
  try {
    const t = JSON.parse(decodeURIComponent(hash.replace(/^#/, ''))) as Record<string, unknown>;
    const s = (k: string, max: number) => (typeof t[k] === 'string' ? (t[k] as string).slice(0, max) : '');
    const url = s('url', 200);
    if (typeof t.letter !== 'boolean' || Number.isNaN(Date.parse(s('date', 30)))) return null;
    return { letter: t.letter, title: s('title', 120), from: s('from', 60), city: s('city', 80), date: s('date', 30), url: url === SITE_URL || url.startsWith(`${SITE_URL}/`) ? url : SITE_URL };
  } catch { return null; }
}
