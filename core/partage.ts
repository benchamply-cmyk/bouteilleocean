/** Envoi d'une bouteille privée, et image d'une trouvaille. Les messages partent du téléphone de la personne, jamais du serveur, qui ne reçoit aucun contact. */
import type { Thing } from './canaux.ts';
import { OLD_SITE_URL, SITE_URL } from './liens.ts';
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

export const letterSubject = (): string => tr('Une bouteille à la mer pour toi');
export function letterIntro(recipient: string): string {
  const name = firstName(recipient);
  return name ? tr`${name}, je t'ai jeté une bouteille à la mer.` : tr('Je t\'ai jeté une bouteille à la mer.');
}
export const letterThing = (recipient: string, url: string, to: Contact | null): Thing => ({ title: letterSubject(), intro: letterIntro(recipient), message: `${letterIntro(recipient)} ${tr`Ouvre-la ici : ${url}`}`, url, secret: true, to });
export function traceThing(site: string, secret: string): Thing {
  const url = `${site}/trace/${secret}`, title = tr('La trace de mon bateau');
  return { title, intro: title, message: `${title} : ${url}`, url, secret: true };
}
/** Bouteille de la carte. Le message ne dit rien d'elle, comme l'aperçu du lien. `spot` : seulement un point que l'auteur montre exactement. */
export function bottleThing(site: string, b: { id: string; lat: number; lon: number; place: string }, /** Lien d'une bouteille privée. */ link?: string): Thing {
  const url = link ?? `${site}/carte/${b.id}`, intro = tr('Une bouteille à la mer attend qu\'on aille l\'ouvrir.');
  return { title: tr('Une bouteille à la mer'), intro, message: `${intro} ${url}`, url, spot: b.place === 'exacte' ? { lat: b.lat, lon: b.lon } : undefined, ...(link ? { secret: true } : {}) };
}

// ---------- Montrer sa trouvaille ----------

/** Ce que l'image montre : seulement ce que la carte montre déjà à tous. Une bouteille privée ne dit rien de plus que son arrivée. */
export type Trophy = { letter: boolean; title: string; from: string; city: string; date: string; /** Où mène le partage. */ url: string };

type Seen = { id: string; title: string; from: string; city?: string; once: boolean };
/** `seen` : la bouteille telle que la carte la montre, ou null si elle n'y est pas (privée, étape d'un parcours, retirée). */
export const trophyOf = (seen: Seen | null, letter: boolean, date: string): Trophy => ({ letter, date, title: seen?.title ?? '', from: seen?.from ?? '', city: seen?.city ?? '',
  // Une bouteille unique déjà ouverte n'est plus à trouver : la carte en propose d'autres.
  url: seen && !seen.once ? `${SITE_URL}/carte/${seen.id}` : letter ? SITE_URL : `${SITE_URL}/carte` });
export const trophyHead = (t: Trophy): string => (t.letter ? tr('J\'ai reçu une bouteille à la mer') : tr('J\'ai trouvé une bouteille à la mer'));
const trophyIntro = (t: Trophy): string => (t.letter ? tr('J\'ai reçu une bouteille à la mer.') : t.from ? tr`J'ai trouvé la bouteille de ${t.from}.` : tr('J\'ai trouvé une bouteille à la mer.'));
export const trophyText = (t: Trophy): string => `${trophyIntro(t)} ${t.letter ? tr`Jette la tienne : ${t.url}` : tr`À toi de chercher la tienne : ${t.url}`}`;
export const trophyThing = (t: Trophy): Thing => ({ title: trophyHead(t), intro: trophyIntro(t), message: trophyText(t), url: t.url });

/** Page du site qui dessine l'image pour l'app. Ce qui suit # reste sur l'appareil. */
export const trophyPath = (t: Trophy): string => `/trouvaille#${encodeURIComponent(JSON.stringify(t))}`;
export function readTrophy(hash: string): Trophy | null {
  try {
    const t = JSON.parse(decodeURIComponent(hash.replace(/^#/, ''))) as Record<string, unknown>;
    const s = (k: string, max: number) => (typeof t[k] === 'string' ? (t[k] as string).slice(0, max) : '');
    // L'app d'avant la nouvelle marque envoie encore l'ancienne adresse.
    const given = s('url', 200), url = given === OLD_SITE_URL || given.startsWith(`${OLD_SITE_URL}/`) ? SITE_URL + given.slice(OLD_SITE_URL.length) : given;
    if (typeof t.letter !== 'boolean' || Number.isNaN(Date.parse(s('date', 30)))) return null;
    return { letter: t.letter, title: s('title', 120), from: s('from', 60), city: s('city', 80), date: s('date', 30), url: url === SITE_URL || url.startsWith(`${SITE_URL}/`) ? url : SITE_URL };
  } catch { return null; }
}
