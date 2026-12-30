/**
 * Copie d'une bouteille, envoyée par e-mail en PDF ou en ePub.
 * Demandée sans réseau, elle attend sur l'appareil et part après la bouteille elle-même.
 */
import type { Send, Store } from './outbox.ts';
import { tr } from './langue.ts';
import { codeOf } from './partage.ts';

export type Format = 'pdf' | 'epub';
/** Style du recueil, choisi à chaque demande. Les mêmes noms que `Carnet::NAMES` sur le serveur. */
export const STYLES = ['nuit', 'parchemin', 'aquarelle'] as const;
export type Style = (typeof STYLES)[number];
export const styleName = (s: Style): string => ({ nuit: tr('Atlas de nuit'), parchemin: tr('Parchemin'), aquarelle: tr('Aquarelle') })[s];
/** La bouteille à copier : la sienne (`id`), une trouvée (`id` et reçu), ou une reçue par lien (`secret`). `book` : le recueil entier, pour un compte avec un mot de passe. */
export type What = { book?: true; id?: string; secret?: string; receipt?: string };
/** `ref` : le serveur n'envoie qu'une fois la même demande, même si l'appareil la répète. */
export type Ask = What & { email: string; format: Format; style?: Style; /** Couverture du recueil. Titre vide : celui du style. */ title?: string; name?: string; lang: string; ref: string };
type Later = Ask & { at: string };

const QUEUE = 'copies-a-envoyer', LAST = 'copie-adresse', OFFERED = 'copies-proposees', DAYS = 30;
const read = <T>(s: Store, k: string, empty: T): T => { try { return (JSON.parse(s.getItem(k) ?? 'null') as T | null) ?? empty; } catch { return empty; } };
const write = (s: Store, k: string, v: unknown): void => s.setItem(k, JSON.stringify(v));

export const waitingCopies = (s: Store): Later[] => read<Later[]>(s, QUEUE, []);
/** Derniers choix, proposés la fois suivante. `name` absent : le prénom du compte. Ils restent sur l'appareil. */
export const lastChoice = (s: Store): { email: string; format: Format; style: Style; title: string; name?: string } => ({ email: '', format: 'pdf', style: STYLES[0], title: '', ...read<object>(s, LAST, {}) });

/** Vrai la première fois : une même bouteille n'ouvre la question qu'une fois. */
export function firstOffer(s: Store, what: What): boolean {
  // Les mots d'un lien privé peuvent changer : seul son code désigne la bouteille.
  const key = (what.secret && codeOf(what.secret)) ?? what.secret ?? what.id ?? '', seen = read<string[]>(s, OFFERED, []);
  if (seen.includes(key)) return false;
  write(s, OFFERED, [...seen, key].slice(-300));
  return true;
}

const statusOf = (e: unknown): number => (e as { status?: number }).status ?? 0;

/** Demande la copie. Sans réseau, ou si la bouteille n'est pas encore partie, elle attend : « attente ». Un refus du serveur est renvoyé tel quel. */
export async function askCopy(s: Store, send: Send, a: Ask, bottleWaits = false, now = Date.now()): Promise<'envoyee' | 'attente'> {
  // Le recueil est toujours un ePub : il ne change pas le format préféré pour une bouteille.
  const last = lastChoice(s);
  write(s, LAST, { ...last, email: a.email, ...(a.book ? { style: a.style ?? last.style, title: a.title ?? '', name: a.name } : { format: a.format }) });
  if (!bottleWaits) {
    try { await send('POST', '/copie', a); return 'envoyee'; } catch (e) { if (statusOf(e) !== 0) throw e; }
  }
  write(s, QUEUE, [...waitingCopies(s).filter((q) => q.ref !== a.ref), { ...a, at: new Date(now).toISOString() }]);
  return 'attente';
}

/**
 * Envoie les copies en attente. `held` : bouteilles encore à jeter, dont la copie doit attendre. Sans compte connecté, celles de ses propres bouteilles attendent aussi.
 * Une demande refusée pour de bon s'efface ; une limite du jour (429) ou une panne se réessaie, trente jours au plus.
 */
export async function flushCopies(s: Store, send: Send, held: string[], signedIn: boolean, now = Date.now()): Promise<number> {
  let sent = 0;
  const drop = (ref: string) => write(s, QUEUE, waitingCopies(s).filter((q) => q.ref !== ref));
  for (const { at, ...a } of waitingCopies(s)) {
    if (now - Date.parse(at) > DAYS * 86_400_000) { drop(a.ref); continue; }
    // Le recueil part en dernier, une fois toutes les bouteilles jetées.
    if (a.book && (held.length || !signedIn)) continue;
    if (a.id && (held.includes(a.id) || (!a.receipt && !signedIn))) continue;
    try { await send('POST', '/copie', a); drop(a.ref); sent++; } catch (e) {
      const status = statusOf(e);
      if (status === 409) continue;
      if (status < 400 || status === 401 || status === 429 || status >= 500) break;
      drop(a.ref);
    }
  }
  return sent;
}

/**
 * Couvertures des trois styles, au nom de la personne, redessinées par le serveur quand elle change le titre ou son prénom.
 * Une réponse en retard sur la frappe est laissée de côté. Sans réseau, les images d'attente restent.
 */
export function coverPreview(send: (m: string, p: string, b: unknown) => Promise<{ covers: Record<Style, string> }>, show: (covers: Record<Style, string>) => void, lang: string, delay = 500): (name: string | undefined, title: string) => void {
  let last = 0, timer: ReturnType<typeof setTimeout> | undefined;
  return (name, title) => {
    const n = ++last;
    clearTimeout(timer);
    timer = setTimeout(() => { send('POST', '/recueil/couvertures', { ...(name === undefined ? {} : { name }), title, lang }).then((r) => { if (n === last) show(r.covers); }, () => {}); }, n === 1 ? 0 : delay);
  };
}
