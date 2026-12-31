/** Réglages d'une bouteille : valeurs proposées, contrôles avant le jet et récapitulatif. Les mêmes sur le site et dans l'app. */
import { LOCALE, tr } from './langue.ts';
import { veil } from './voile.ts';
import type { Draft, Place, Shown } from './types.ts';

/** Distances d'ouverture proposées, en mètres. Le serveur accepte aussi 50, celle des bouteilles d'avant ce choix. */
export const REACH = [100, 1000, 10_000] as const;
const OLD_REACH = 50;
/** Une copie de la carte gardée par une version plus ancienne n'a pas cette distance. */
export const reachOf = (b: { reach?: number }): number => b.reach ?? OLD_REACH;
/** Rayon, en mètres, de la zone montrée à la place du vrai point. */
export const ZONE_M: Record<Place, number> = { exacte: 0, quartier: 800, region: 8000 };
/** Distances proposées pour un indice, de la plus grande à la plus petite. */
export const HINT_M = [50_000, 10_000, 5000, 2000, 1000, 500, 200, 100];

/** Distance qui veut dire « de partout » : pour une publique que chacun peut ouvrir. */
export const ANYWHERE = 0;
export const isAnywhere = (b: { reach?: number }): boolean => b.reach === ANYWHERE;
/** Vrai si l'auteur peut la laisser s'ouvrir de partout : une unique ou une privée se cherche sur place. */
export const mayAnywhere = (d: Pick<Draft, 'visibility' | 'once'>): boolean => d.visibility === 'publique' && !d.once;
/** Distance qui s'applique vraiment, comme au serveur. */
export const reachFor = (d: Pick<Draft, 'visibility' | 'once' | 'reach'>): number => (isAnywhere(d) && !mayAnywhere(d) ? REACH[0] : d.reach);
export const reachLabel = (m: number): string => (m === ANYWHERE ? tr('De partout, sans se déplacer') : tr`À moins de ${metres(m)}`);
/** Distances à proposer à l'auteur. */
export const reaches = (d: Pick<Draft, 'visibility' | 'once'>): number[] => [...REACH, ...(mayAnywhere(d) ? [ANYWHERE] : [])];
/** Où lire la suite d'une bouteille encore fermée. */
export const restOf = (b: { reach?: number }): string => (isAnywhere(b) ? tr('La suite se lit d\'ici : ouvre-la.') : tr`La suite se lit là-bas, à moins de ${metres(reachOf(b))}.`);

export const metres = (m: number): string => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString(LOCALE)} km`);

export const PLACES: [Place, string, string][] = [
  ['exacte', tr('Le point exact'), tr('Tout le monde voit l\'endroit précis.')],
  ['quartier', tr('Une zone d\'environ 1 km'), tr('La bouteille est quelque part dans le cercle.')],
  ['region', tr('Une zone d\'environ 10 km'), tr('Plus longue à trouver. Ajoute des indices.')]];
const placeLabel = (p: Place): string => PLACES.find(([k]) => k === p)![1];

/** Brouillon repris tel qu'il était gardé : les réglages arrivés depuis prennent leur valeur de départ. */
export const upToDate = <D extends Draft>(d: D): D => ({ ...d, google: d.google ?? true, reach: isAnywhere(d) || REACH.some((m) => m === d.reach) ? d.reach : REACH[0], onsite: d.onsite ?? false, relay: d.relay ?? false, phrase: d.phrase ?? null, paper: d.paper ?? 'feuille', motion: d.motion ?? 'pose',
  // Le nom du lieu et la ville ne pouvaient pas se cacher.
  files_shown: d.files_shown ?? [], ...veil({ ...d, shown: d.files_shown ? d.shown : [...new Set([...d.shown, 'spot' as const, 'city' as const])] }) });
/** Il faut aller sur place pour l'ouvrir : publique, ou privée réglée ainsi. */
export const toFind = (d: Pick<Draft, 'visibility' | 'onsite'>): boolean => d.visibility === 'publique' || (d.visibility === 'privee' && d.onsite);

/** Ce qui manque pour jeter la bouteille, ou rien. `files` : elle contient déjà un fichier. */
export function missing(d: Draft, files: boolean, now = Date.now()): string {
  if (!d.body.trim() && !files) return tr('Mets un message ou un fichier dans ta bouteille.');
  if (!d.visibility) return tr('Choisis pour qui est cette bouteille.');
  if (d.lat === null || d.lon === null) return tr('Choisis un endroit sur la carte.');
  if (!d.place) return tr('Choisis la position montrée.');
  if (d.expires_at && Date.parse(d.expires_at) <= Math.max(now, Date.parse(d.opens_at ?? '') || 0)) return tr('La date de fin doit suivre la date d\'ouverture.');
  return '';
}

export const RELAY = { label: tr('Elle peut voyager'), hint: tr('Qui la trouve peut ajouter son mot et la jeter ailleurs. Ton message se lira aussi là-bas. La tienne reste à sa place, et tu peux changer d\'avis.') };
export const FOLLOWS = tr('Tu fais voyager une bouteille trouvée. Écris ton mot : les messages d\'avant se liront avec, une fois sur place.');

export type End = 'jamais' | 'unique' | 'date';
/** Fin d'une bouteille. Une date ne se choisit plus : elle reste proposée à celles qui en ont déjà une. */
export const endOf = (d: Pick<Draft, 'once' | 'expires_at'>): End => (d.expires_at ? 'date' : d.once ? 'unique' : 'jamais');
export const ENDS: [End, string, string][] = [
  ['jamais', tr('Intemporelle'), tr('Elle ne disparaît jamais.')],
  ['unique', tr('Unique'), tr('Seule la première personne sur place l\'ouvre. La carte la montre ensuite « Déjà trouvée ».')]];
/** Réglages qui correspondent à une fin choisie. */
export const setEnd = (e: End, date: string | null): Pick<Draft, 'once' | 'expires_at'> => ({ once: e === 'unique', expires_at: e === 'date' ? date : null });

type More = { name: string; cover: boolean; /** Fichiers dans la bouteille. */ files?: string[]; /** La bouteille précédente du parcours est unique. */ afterOnce?: boolean };

/** Une ligne du récapitulatif se touche pour changer son réglage. */
export type Ligne = 'qui' | 'endroit' | 'vu' | 'ouverture' | 'fin' | 'lieu' | 'jeu' | 'google' | 'voyage';
/** Récapitulatif avant de jeter : le réglage, son intitulé et sa valeur. `day` écrit une date comme le reste de l'écran. */
export function recap(d: Draft, { name, cover, files = [] }: More, day: (iso: string) => string): [Ligne, string, string][] {
  const later = tr('à choisir'), none = tr('rien'), pub = d.visibility === 'publique', find = toFind(d), open = files.filter((f) => d.files_shown.includes(f)).length, shows = (k: Shown) => d.shown.includes(k);
  const from = d.opens_at ? tr`à partir du ${day(d.opens_at)}` : tr('tout de suite');
  const spot = d.place === 'exacte' && shows('spot') && d.spot.trim(), city = (d.place === 'exacte' || d.place === 'quartier') && shows('city') && d.city.trim();
  const seen = [shows('title') && d.title.trim() && tr('titre'), shows('from') && name.trim() && tr('signature'), shows('body') ? d.body.trim() && tr('tout le message') : d.preview.trim() && (d.parts?.some((p) => !p.hidden) ? tr('une partie du message') : tr('aperçu')),
    open && tr`${open} fichier${open > 1 ? 's' : ''}`,
    spot && tr('nom du lieu'), city && tr('ville'), d.place === 'exacte' && cover && shows('cover') && tr('photo du lieu')].filter(Boolean);
  const sheet = [d.spot.trim(), d.city.trim(), cover && tr('photo du lieu')].filter(Boolean);
  const hints = d.hints.filter((h) => h.text.trim()).length;
  const game = [d.phrase?.text.trim() && tr('une phrase à découvrir'), hints ? tr`${hints} indice${hints > 1 ? 's' : ''}` : '', !pub && tr('guidée par une carte des environs'), pub && d.after_id && tr('étape d\'un parcours')].filter(Boolean);
  const rows: ([Ligne, string, string] | false)[] = [
    ['qui', tr('Pour qui'), pub ? tr('tout le monde, sur la carte') : d.visibility ? (d.recipient.trim() ? tr`${d.recipient.trim()}, par un lien` : tr('une personne, par un lien')) : later],
    ['endroit', tr('Position montrée'), d.place ? placeLabel(d.place) : later],
    !!d.visibility && ['vu', pub ? tr('Ce que tout le monde verra') : tr('Ce qui se voit avant de l\'ouvrir'), seen.length ? seen.join(', ') : tr('rien, sauf la position')],
    !!d.visibility && ['ouverture', tr('Ouverture'), find ? (reachFor(d) === ANYWHERE ? tr`de partout, ${from}` : tr`à moins de ${metres(reachFor(d))}, ${from}`) : tr`avec le lien, de partout, ${from}`],
    (find || !!d.expires_at) && ['fin', tr('Fin'), [d.expires_at && tr`disparaît le ${day(d.expires_at)}`, find && d.once && tr('unique, pour la première personne sur place')].filter(Boolean).join(', ') || tr('intemporelle')],
    pub && ['voyage', tr('Peut-elle voyager ?'), d.relay ? tr('oui, qui la trouve peut la rejeter ailleurs') : tr('non, elle reste où tu la jettes')],
    find && ['jeu', tr('Pour la trouver'), game.join(', ') || tr('ni phrase ni indice')],
    !!d.visibility && ['lieu', tr('La fiche du lieu'), sheet.join(', ') || none],
    pub && ['google', tr('Sur Google'), !d.google ? tr('non') : d.after_id ? tr('non, une étape reste cachée') : tr('oui, dans la recherche et Google Earth')],
  ];
  return rows.filter((r): r is [Ligne, string, string] => !!r);
}

/** Réglages qui se contredisent. Ils n'empêchent pas de jeter la bouteille. */
export function warnings(d: Draft, { afterOnce }: Pick<More, 'afterOnce'>): string[] {
  if (!toFind(d)) return [];
  const zone = d.place ? ZONE_M[d.place] : 0, hints = d.hints.filter((h) => h.text.trim()), any = reachFor(d) === ANYWHERE;
  const useless = hints.filter((h) => h.m + zone <= d.reach);
  return [
    d.shown.includes('body') && (hints.length || d.once) && tr('Tout le message se lit déjà avant l\'ouverture : les indices ou la bouteille unique n\'y changent rien.'),
    any && (hints.length || d.phrase?.text.trim()) && tr('Elle s\'ouvre de partout : les indices et la phrase à découvrir n\'y changent rien.'),
    hints.length < d.hints.length && tr('Un indice sans texte ne sera pas gardé.'),
    useless.length && tr`Un indice à ${metres(Math.max(...useless.map((h) => h.m)))} arrive trop tard : la bouteille s'ouvre déjà à ${metres(d.reach)}.`,
    d.phrase?.text.trim() && !zone && d.phrase.m <= d.reach && tr`La phrase commence à ${metres(d.phrase.m)} : la bouteille s'ouvre déjà à ${metres(d.reach)}, elle apparaîtra d'un coup.`,
    d.visibility === 'publique' && d.after_id && afterOnce && tr('L\'étape d\'avant est une bouteille unique : seule la première personne qui l\'ouvre pourra trouver celle-ci.'),
  ].filter((t): t is string => !!t);
}
