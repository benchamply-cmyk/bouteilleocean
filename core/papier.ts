/** Personnaliser sa bouteille : la phrase qui se dévoile en approchant, le papier de la lettre et le mouvement de son texte. Les mêmes sur le site et dans l'app. */
import { distanceKm, type Point } from './geo.ts';
import { tr } from './langue.ts';
import { HINT_M, isAnywhere, metres, reachOf, ZONE_M } from './recap.ts';
import type { By, Motion, Paper, Phrase, PublicBottle } from './types.ts';

// ---------- Papiers et mouvements ----------

export const PAPERS: [Paper, string, string][] = [
  ['feuille', tr('Feuille'), tr('Une lettre, claire et simple.')],
  ['affiche', tr('Affiche'), tr('De grandes capitales sur du jaune.')],
  ['main', tr('À la main'), tr('Une écriture de stylo bleu.')],
  ['nuit', tr('Nuit'), tr('Des mots clairs sur la mer la nuit.')]];
export const MOTIONS: [Motion, string, string][] = [
  ['pose', tr('Posé'), tr('Le texte est là, sans bouger.')],
  ['mots', tr('Mot à mot'), tr('Chaque mot s\'écrit après l\'autre.')],
  ['maree', tr('Marée'), tr('Les mots montent comme une vague.')]];
/** Couleurs de chaque papier, les mêmes de jour et de nuit. « Feuille » suit le mode du téléphone. */
export const PAPER_COLORS: Record<Exclude<Paper, 'feuille'>, { fond: string; encre: string; doux: string; trait: string }> = {
  affiche: { fond: '#FFD447', encre: '#063A4F', doux: '#17485B', trait: '#C79A17' },
  main: { fond: '#F4FAFB', encre: '#0B5A86', doux: '#335E6E', trait: '#BFD8E2' },
  nuit: { fond: '#042230', encre: '#FFE9A6', doux: '#A9C6D1', trait: '#1F5A70' },
};
/** Lettre sortie d'une bouteille, quand son papier est « Feuille » : le jaune du sable, qui est aussi la dernière image du film d'ouverture. */
export const SABLE = { fond: '#F2E0B4', encre: '#063A4F', doux: '#54492A', trait: '#D9C48F' } as const;
/** Mots d'un texte, avec les blancs qui les suivent, et le moment où chacun arrive, en ms. Un long message ne fait pas attendre plus de `most`. */
export function arrivals(text: string, motion: Motion, most = 6000): { text: string; at: number }[] {
  const parts = text.match(/\s*\S+\s*/g) ?? [], step = Math.min(motion === 'mots' ? 170 : 60, most / Math.max(1, parts.length));
  return parts.map((t, i) => ({ text: t, at: Math.round(i * step) }));
}

/** Début du message, pour essayer un papier. */
export const sample = (body: string): string => { const t = body.trim(); return !t ? tr('Assieds-toi ici, et regarde la mer.') : t.length <= 90 ? t : `${t.slice(0, 90).replace(/\s+\S*$/, '')} …`; };

// ---------- Phrase à découvrir ----------

/** Longueur permise, celle du serveur. */
export const PHRASE_MAX = 80;
export const PHRASE_START: Phrase = { text: '', m: HINT_M.find((m) => m === 1000)!, by: 'lettres' };
export const BYS: [By, string, string][] = [
  ['lettres', tr('Lettre par lettre'), tr('Les lettres apparaissent dans le désordre.')],
  ['mots', tr('Mot par mot'), tr('Les mots apparaissent dans l\'ordre.')]];

export type Bit = { text: string; shown: boolean };
const LETTER = /[\p{L}\p{N}\p{Extended_Pictographic}]/u;
/** Lettres montrées à la place des vraies, floues : même en les devinant, on ne lit rien. */
const FAKE = 'aeonrstulcmdipv';
/** Jamais la vraie lettre. */
const fake = (c: string, n: number): string => { const f = FAKE[n % FAKE.length]; return f === c.toLowerCase() ? FAKE[(n + 1) % FAKE.length] : f; };

/** Distance entre une personne et le bord de la zone montrée, en mètres. Jamais depuis le vrai point d'une zone. */
export const fromEdge = (me: Point, b: Point & Pick<PublicBottle, 'place'>): number => Math.max(0, distanceKm(me, b) * 1000 - ZONE_M[b.place]);

/**
 * Phrase telle qu'elle se lit à `d` mètres du bord de la zone ; null : position inconnue.
 * Rien au-delà de `m`, tout à `end` mètres ou moins. Entre les deux, il manque toujours au moins une lettre.
 */
export function unveil({ text, m, by }: Phrase, d: number | null, end: number): { bits: Bit[]; seen: number; all: number } {
  const chars = [...text.normalize('NFC')], rank = new Map<number, number>();
  if (by === 'lettres') {
    // Ordre mélangé, mais toujours le même pour une phrase : elle se dévoile pareil partout, même sans réseau.
    chars.map((_, i) => ({ i, k: (i * 37 + 11) % 101 })).filter(({ i }) => LETTER.test(chars[i])).sort((a, b) => a.k - b.k || a.i - b.i).forEach(({ i }, r) => rank.set(i, r));
  } else {
    let i = 0, word = 0;
    for (const part of text.normalize('NFC').split(/(\s+)/)) { const own = [...part].map((c) => (LETTER.test(c) ? word : -1)); own.forEach((w, k) => { if (w >= 0) rank.set(i + k, w); }); if (own.some((w) => w >= 0)) word++; i += own.length; }
  }
  const all = rank.size ? Math.max(...rank.values()) + 1 : 0;
  const seen = d === null ? 0 : d <= end ? all : Math.max(0, Math.min(all - 1, Math.floor((all * (m - d)) / Math.max(1, m - end))));
  const bits: Bit[] = [];
  chars.forEach((c, i) => {
    const r = rank.get(i), shown = r === undefined || r < seen, t = shown ? c : fake(c, i * 7 + chars.length), last = bits.at(-1);
    if (last && last.shown === shown) last.text += t; else bits.push({ text: t, shown });
  });
  return { bits, seen, all };
}
/** La même, pour une bouteille et une personne. Point exact : entière dès que la bouteille s'ouvre. Zone : entière à son bord. */
export const unveilFor = (b: PublicBottle, p: Phrase, me: Point | null) => unveil(p, me ? fromEdge(me, b) : null, b.place === 'exacte' ? reachOf(b) : 0);
/** Où en est la phrase, en une ligne. */
export function progress({ m, by }: Phrase, { seen, all }: { seen: number; all: number }): string {
  if (seen >= all) return tr('Tu lis toute la phrase.');
  if (!seen) return by === 'lettres' ? tr`Ses lettres apparaissent à moins de ${metres(m)}. En ouvrant la bouteille, tu la liras en entier.` : tr`Ses mots apparaissent à moins de ${metres(m)}. En ouvrant la bouteille, tu la liras en entier.`;
  return by === 'lettres' ? tr`${seen} lettres sur ${all}. Approche encore.` : tr`${seen} mots sur ${all}. Approche encore.`;
}
/** Phrase lue à voix haute : une lettre cachée y est dite cachée, jamais remplacée par une fausse. */
export const aloud = (bits: Bit[]): string => bits.map((b) => (b.shown ? b.text : b.text.replace(/\S+/g, '…'))).join('');

// ---------- Listes ----------

/** Ce qu'une bouteille laisse lire dans une liste. `said` : écrit par son auteur, et non par l'app. */
export function teaser(b: Pick<PublicBottle, 'body' | 'preview' | 'hints' | 'phrase'> & { reach?: number }): { text: string; said: boolean } {
  const text = b.body || b.preview;
  if (!text && isAnywhere(b)) return { said: false, text: tr('S\'ouvre de partout') };
  return text ? { text, said: true } : { said: false, text: b.phrase ? tr('Une phrase à découvrir en approchant') : b.hints ? tr`${b.hints} indice${b.hints > 1 ? 's' : ''} à découvrir en approchant` : tr('Aucun indice') };
}
