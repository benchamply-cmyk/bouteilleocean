/**
 * Visible ou caché, élément par élément. Un élément caché ne quitte le serveur qu'à l'ouverture.
 * `shown` : titre, signature, nom du lieu, ville, photo du lieu. `files_shown` : photos, voix et vidéos. `parts` : le message, découpé en passages.
 * `preview` et 'body' dans `shown` suivent toujours `parts` : les apps 12 et précédentes ne lisent qu'eux.
 */
import { tr } from './langue.ts';
import type { Draft, FileView, Kind, Part, PublicBottle, Shown } from './types.ts';

/** Longueur permise à l'aperçu, celle du serveur. */
export const PREVIEW_MAX = 280;
type Seen = Pick<Draft, 'body' | 'preview' | 'shown' | 'parts'>;

/** Vrai pour chaque caractère caché du message. Un brouillon d'avant ce choix montre son début, ou rien si son aperçu a été écrit à part. */
function mask({ body, preview, shown, parts }: Seen): boolean[] {
  if (parts && parts.map((p) => p.text).join('') === body) return parts.flatMap((p) => Array<boolean>(p.text.length).fill(p.hidden));
  const text = preview.trim(), lead = body.length - body.trimStart().length;
  const cut = shown.includes('body') ? body.length : text && body.startsWith(text, lead) ? lead + text.length : 0;
  return body.split('').map((_, i) => i >= cut);
}

/** Réglages à garder pour ce découpage. Rien de visible : une accroche écrite à part reste, un aperçu tiré du message s'efface. */
function put(d: Seen, body: string, hidden: boolean[]): Pick<Draft, 'body' | 'preview' | 'shown' | 'parts'> {
  const parts: Part[] = [];
  for (let i = 0; i < body.length; i++) {
    const last = parts.at(-1);
    if (last && last.hidden === hidden[i]) last.text += body[i]; else parts.push({ text: body[i], hidden: hidden[i] });
  }
  const all = !!body.trim() && parts.every((p) => !p.hidden || !p.text.trim()), rest = d.shown.filter((k) => k !== 'body');
  if (all) return { body, parts: [{ text: body, hidden: false }], preview: '', shown: [...rest, 'body'] };
  const lead = leadOf(parts);
  return { body, parts, shown: rest, preview: lead ? (lead.length > PREVIEW_MAX ? `${lead.slice(0, PREVIEW_MAX - 1).replace(/[\ud800-\udbff]$/, '')}…` : lead) : apart(d) ? d.preview : '' };
}
/** Texte visible d'un seul tenant ; vide si tout est caché. */
export const leadOf = (parts: Part[]): string => (parts.some((p) => !p.hidden && p.text.trim()) ? parts.map((p) => (p.hidden ? '\0' : p.text)).join('').replace(/\s*\0\s*/g, ' … ').trim() : '');
/** L'accroche a été écrite à part : rien du message n'est visible. */
const apart = (d: Seen): boolean => !d.shown.includes('body') && !mask(d).includes(false);

/** Brouillon d'avant ce choix : son message se découpe comme il se montrait. */
export const veil = (d: Seen): Pick<Draft, 'body' | 'preview' | 'shown' | 'parts'> => put(d, d.body, mask(d));

/** Paragraphes du message, avec les lignes vides qui les suivent. `seen` : longueur lisible depuis le début du paragraphe, 0 s'il est caché. */
export type Para = { at: number; text: string; seen: number };
export function paragraphs(d: Seen): Para[] {
  const hidden = mask(d);
  return [...d.body.matchAll(/\s*[^\n]*\S[^\n]*(?:\n\s*)?/g)].map((m) => {
    const cut = hidden.indexOf(true, m.index) - m.index, whole = m[0].trimEnd().length;
    return { at: m.index, text: m[0], seen: cut < 0 || cut >= whole ? m[0].length : cut };
  });
}
/** Montre le début d'un paragraphe, jusqu'à `seen` caractères, et cache la suite. */
export function show(d: Seen, p: Para, seen: number): Partial<Draft> {
  const hidden = mask(d);
  for (let i = 0; i < p.text.length; i++) hidden[p.at + i] = i >= seen;
  return put(d, d.body, hidden);
}
/** Mots d'un paragraphe, chacun avec les espaces qui le suivent, et son début. */
export const words = (text: string): { at: number; text: string }[] => [...text.matchAll(/\s*\S+\s*/g)].map((m) => ({ at: m.index, text: m[0] }));
/** Un mot touché : caché, il se montre avec le début de son paragraphe ; visible, il se cache avec la fin. */
export const touch = (p: Para, w: { at: number; text: string }): number => (w.at + w.text.trimEnd().length <= p.seen ? w.at : w.at + w.text.length);

/** Le message change : ce qui n'a pas bougé garde son réglage. Un ajout suit le mot qui le précède, un nouveau paragraphe est caché. */
export function rewrite(d: Seen, body: string): Partial<Draft> {
  const old = mask(d), most = Math.min(d.body.length, body.length);
  let a = 0, z = 0;
  while (a < most && d.body[a] === body[a]) a++;
  while (z < most - a && d.body[d.body.length - 1 - z] === body[body.length - 1 - z]) z++;
  const hidden = old.slice(0, a);
  const end = body.length - z;
  // Devant un paragraphe qui existait, un ajout suit ce paragraphe.
  const start = (i: number) => (z && body[end] !== '\n' && !body.slice(i, end).includes('\n') ? old[d.body.length - z] : true);
  for (let i = a; i < end; i++) hidden.push(i === 0 || (body[i - 1] === '\n' && body[i] !== '\n') ? start(i) : hidden[i - 1]);
  return put(d, body, [...hidden, ...old.slice(d.body.length - z)]);
}

/** Un élément de plus, ou de moins, dans une liste d'éléments visibles. */
export const toggle = <T>(list: T[], k: T, on: boolean): T[] => [...list.filter((x) => x !== k), ...(on ? [k] : [])];

/** Ce qui se lit d'une bouteille encore fermée. Une copie plus ancienne n'a que son aperçu. */
export function closedText(b: Pick<PublicBottle, 'body' | 'preview' | 'parts'>): Part[] {
  if (b.body) return [{ text: b.body, hidden: false }];
  if (b.parts?.some((p) => !p.hidden && p.text.trim())) return b.parts;
  return b.preview ? [{ text: b.preview, hidden: false }] : [];
}
/** Fichiers qui restent à découvrir : tous, sauf ceux que la fiche montre déjà. */
export function hiddenFiles(b: { contents: Partial<Record<Kind, number>>; files?: FileView[] }): Partial<Record<Kind, number>> {
  const left = { ...b.contents };
  for (const f of b.files ?? []) left[f.kind] = (left[f.kind] ?? 1) - 1;
  return Object.fromEntries(Object.entries(left).filter(([, n]) => n! > 0));
}

/** Élément autre que le message, avec son réglage. `locked` : la zone montrée sur la carte le cache déjà. */
export type Element = { key: string; label: string; text: string; shown: boolean; locked: boolean; set: (on: boolean) => Partial<Draft> };
const KIND: Record<Kind, string> = { photo: tr('Photo'), voix: tr('Message vocal'), video: tr('Vidéo') };
/** Tout ce que la bouteille contient d'autre que son message, dans l'ordre de l'écran. Un élément vide n'y est pas. */
export function elements(d: Draft, { name, cover, files }: { name: string; cover: boolean; files: { id: string; kind: Kind }[] }): Element[] {
  const one = (k: Shown, label: string, text: string, locked = false): Element => ({ key: k, label, text, locked, shown: !locked && d.shown.includes(k), set: (on) => ({ shown: toggle(d.shown, k, on) }) });
  const rank = (f: { id: string; kind: Kind }) => { const same = files.filter((x) => x.kind === f.kind); return same.length > 1 ? ` ${same.indexOf(f) + 1}` : ''; };
  return [
    d.title.trim() ? one('title', tr('Titre'), d.title.trim()) : null,
    name.trim() ? one('from', tr('Signature'), name.trim()) : null,
    ...files.map((f): Element => ({ key: f.id, label: `${KIND[f.kind]}${rank(f)}`, text: '', locked: false, shown: d.files_shown.includes(f.id), set: (on) => ({ files_shown: toggle(d.files_shown, f.id, on) }) })),
    d.spot.trim() ? one('spot', tr('Nom du lieu'), d.spot.trim(), d.place !== 'exacte') : null,
    d.city.trim() ? one('city', tr('Ville'), d.city.trim(), d.place === 'region') : null,
    cover ? one('cover', tr('Photo du lieu'), '', d.place !== 'exacte') : null,
  ].filter((e) => e !== null);
}
