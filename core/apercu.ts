/** Ce que tout le monde lit d'un message, et ce qui se lit seulement sur place. L'auteur surligne sa feuille : le début est l'aperçu, le reste est caché. */
import type { Draft } from './types.ts';

/** Longueur permise à l'aperçu, celle du serveur. */
export const PREVIEW_MAX = 280;
type Seen = Pick<Draft, 'body' | 'preview' | 'shown'>;

/** Fin de la partie lisible de partout, en caractères du message. Null : l'aperçu a été écrit à part, il n'est pas le début du message. */
export function cutOf({ body, preview, shown }: Seen): number | null {
  if (shown.includes('body')) return body.length;
  const text = preview.trim(), lead = body.length - body.trimStart().length;
  if (!text) return 0;
  return body.startsWith(text, lead) ? lead + text.length : null;
}

/** Réglages qui montrent le début du message jusqu'à `at`. Au-delà de la longueur permise, la coupe recule au dernier mot entier, sauf si tout est montré. */
export function cutAt({ body, shown }: Seen, at: number): Pick<Draft, 'preview' | 'shown'> {
  const rest = shown.filter((k) => k !== 'body');
  if (body.trim() && at >= body.trimEnd().length) return { preview: '', shown: [...rest, 'body'] };
  let text = body.slice(0, Math.max(0, at)).trim();
  if (text.length > PREVIEW_MAX) text = text.slice(0, PREVIEW_MAX + 1).replace(/\s*\S*$/, '').slice(0, PREVIEW_MAX) || text.slice(0, PREVIEW_MAX);
  return { preview: text, shown: rest };
}

/** Le message change : la coupe suit le texte autour d'elle. */
export function rewrite(d: Seen, body: string): Partial<Draft> {
  const cut = cutOf(d);
  if (!cut || d.shown.includes('body')) return { body };
  let same = 0;
  while (same < cut && d.body[same] === body[same]) same++;
  return { body, ...(same < cut ? cutAt({ ...d, body }, Math.max(same, cut + body.length - d.body.length)) : {}) };
}

/** Mots du message, chacun avec les espaces qui le suivent, et son début. */
export const words = (body: string): { at: number; text: string }[] => [...body.matchAll(/\s*\S+\s*/g)].map((m) => ({ at: m.index, text: m[0] }));
/** Un mot touché : caché, il se montre avec tout ce qui le précède ; montré, il se cache avec tout ce qui le suit. */
export const touch = (cut: number, w: { at: number; text: string }): number => (w.at + w.text.trimEnd().length <= cut ? w.at : w.at + w.text.length);
/** Une phrase de plus, ou de moins : pour qui ne peut pas viser un mot. */
export function step(body: string, cut: number, more: boolean): number {
  const ends = [0, ...[...body.matchAll(/[^.!?…\n]*[.!?…\n]+\s*/g)].map((m) => m.index + m[0].length), body.length];
  const here = body.slice(0, cut).trimEnd().length;
  return more ? ends.find((e) => body.slice(0, e).trimEnd().length > here) ?? body.length : ends.filter((e) => body.slice(0, e).trimEnd().length < here).at(-1) ?? 0;
}
