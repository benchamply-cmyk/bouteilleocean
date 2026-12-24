/** Langue d'affichage du site et de l'app : le français, ou l'anglais pour tous les autres. */
import { EN } from './anglais.ts';

export type Lang = 'fr' | 'en';
const world = globalThis as { BO_LANGUE?: string; localStorage?: { getItem(k: string): string | null }; navigator?: { language?: string }; document?: unknown };

/** Choix fait sur le site, sinon langue du navigateur ou du téléphone (posée par mobile/src/langue.ts). Hors d'un écran, le français. */
function pick(): Lang {
  let wish = world.BO_LANGUE;
  if (!wish && world.document) { try { wish = world.localStorage?.getItem('langue') ?? undefined; } catch { /* stockage refusé */ } wish ??= world.navigator?.language; }
  return !wish || /^fr/i.test(wish) ? 'fr' : 'en';
}
export const LANG: Lang = pick();
/** Pour écrire les dates et les nombres. */
export const LOCALE = LANG === 'fr' ? 'fr-FR' : 'en-GB';

const put = (text: string, values: unknown[]) => text.replace(/\{(\d)\}/g, (_, i: string) => String(values[Number(i)]));
/** Clé d'un texte à trous : tr`Trouvée ${n} fois` donne « Trouvée {0} fois ». */
export const keyOf = (parts: readonly string[]): string => parts.reduce((all, p, i) => `${all}{${i - 1}}${p}`);

/** Texte dans la langue choisie : tr('Carte') ou tr`Trouvée ${n} fois`. Les valeurs insérées ne sont jamais traduites. */
export function tr(text: string | TemplateStringsArray, ...values: unknown[]): string {
  const key = typeof text === 'string' ? text : keyOf(text);
  return put(LANG === 'fr' ? key : EN[key] ?? key, values);
}

let holes: [RegExp, string][] | undefined;
/** Message du serveur, qui l'écrit toujours en français. Ses valeurs (« 30 bouteilles par jour ») sont reprises telles quelles. */
export function trServer(message: string, lang: Lang = LANG): string {
  if (lang === 'fr') return message;
  if (EN[message]) return EN[message];
  holes ??= Object.entries(EN).filter(([k]) => /\{0\}/.test(k) && k.replace(/\{\d\}/g, '').length > 20)
    .map(([k, v]) => [new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+)')}$`), v]);
  for (const [re, text] of holes) { const m = re.exec(message); if (m) return put(text, m.slice(1)); }
  return message;
}
