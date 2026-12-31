/** Le style « Affiche », commun au site et à l'app : couleurs, taille des grands titres, affichettes des bouteilles et lancer. */

export const JAUNE = '#FFD447', NUIT = '#063A4F', BLANC = '#FFFFFF';

// ---------- Grands titres ----------

/** Largeur des capitales d'Archivo Expanded Black, en centièmes du corps. Un caractère absent compte pour une capitale moyenne. */
const WIDE: Record<string, number> = { A: 95, B: 93, C: 94, D: 93, E: 86, F: 81, G: 101, H: 101, I: 40, J: 76, K: 99, L: 79, M: 118, N: 101, O: 101, P: 86, Q: 101, R: 94, S: 88, T: 88, U: 99, V: 94, W: 123, X: 96, Y: 97, Z: 88,
  0: 81, 1: 73, 2: 81, 3: 81, 4: 82, 5: 81, 6: 81, 7: 76, 8: 83, 9: 81, ' ': 29, '\'': 32, '’': 32, '.': 38, ',': 38, '-': 42, '°': 40, '«': 64, '»': 64, '!': 39, Œ: 149, Æ: 149 };
/** Les lettres sont resserrées d'autant, en fraction du corps. */
export const TIGHT = 0.045;
const width = (text: string) => [...text.toUpperCase()].reduce((n, c) => n + (WIDE[c] ?? WIDE[c.normalize('NFD')[0]] ?? 101) / 100 - TIGHT, 0);

/** Mesure d'un titre en capitales, pour un corps de 1 : son mot le plus long (l'espace insécable ne coupe pas), et la réduction due à sa longueur. */
export function measure(text: string): { word: number; shrink: number } {
  const words = text.trim().split(/[ \n]+/);
  return { word: Math.max(1, ...words.map(width)), shrink: Math.max(0.36, Math.min(1, Math.sqrt(9 / Math.max(1, width(text.trim()))))) };
}
/** Corps d'un titre qui tient dans `room` sans couper un mot, au plus `max`. Sous `min`, un mot trop long passe à la ligne. */
export function titleSize(text: string, room: number, max: number, min = 22): number {
  const { word, shrink } = measure(text);
  return Math.max(min, Math.floor(Math.min(max * shrink, (0.97 * room) / word)));
}

// ---------- Menu ----------

/** Icônes du menu et des boutons, tracées dans un carré de 24. `ring` : rond ajouté au milieu, sa hauteur et son rayon. */
export const ICONS: Record<'carte' | 'miennes' | 'passeport' | 'chercher' | 'vues' | 'viser' | 'reglages' | 'partager' | 'coupe' | 'voyage', { path: string; ring?: [number, number] }> = {
  carte: { path: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z', ring: [9.5, 2.4] },
  miennes: { path: 'M10 3h4v4.5c0 1.5 3 2.5 3 6V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-5.5c0-3.5 3-4.5 3-6zM10 15h4' },
  passeport: { path: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 17.5h6', ring: [10, 3.4] },
  chercher: { path: 'M4.5 10.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l5.5 5.5' },
  vues: { path: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5' },
  viser: { path: 'M12 2v4M12 18v4M2 12h4M18 12h4', ring: [12, 6] },
  reglages: { path: 'M3 8h10M19 8h2M3 16h2M11 16h10M13 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0' },
  /** Voilier. */
  voyage: { path: 'M12 3v13M12 4l6.5 10H12M10 7l-4.5 7H10M3.5 17h17l-2 4h-13z' },
  /** Réseau barré. */
  coupe: { path: 'M2.5 9a14 14 0 0 1 19 0M5.8 12.6a9.2 9.2 0 0 1 12.4 0M9 16a4.5 4.5 0 0 1 6 0M12 19.5h.01M4.5 3.5l15 17' },
  partager: { path: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8' },
};

// ---------- Affichettes ----------

export type Photo = 'houle' | 'soir' | 'plage';
/** Fond (photo ou aplat), part de la photo montrée, de gauche à droite, et penchant de la bouteille. */
export interface Poster { photo: Photo | null; color: string; ink: string; at: number; tilt: number }
export const POSTERS: Poster[] = [
  { photo: 'houle', color: NUIT, ink: JAUNE, at: 0.2, tilt: -16 }, { photo: null, color: BLANC, ink: NUIT, at: 0, tilt: 20 }, { photo: 'soir', color: NUIT, ink: JAUNE, at: 0.1, tilt: 14 },
  { photo: null, color: NUIT, ink: JAUNE, at: 0, tilt: -22 }, { photo: 'houle', color: NUIT, ink: JAUNE, at: 0.85, tilt: 24 }, { photo: 'soir', color: NUIT, ink: JAUNE, at: 0.8, tilt: -10 },
];
/** Affichette d'une bouteille, tirée de son identifiant : la même partout, même sans réseau. */
export function posterOf(id: string): number {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return n % POSTERS.length;
}

/** Repère de carte : une épingle avec la bouteille, sa pointe sur le lieu. Proportions de l'image. */
const PIN = { width: 62, height: 78 };
/** Côté minimal de la zone à toucher, même quand le dessin est plus petit. */
export const TOUCH = 44;
/**
 * Tailles sur la carte : petites de loin, plus grandes en s'approchant, et un peu moins sur un petit écran.
 * `world` : largeur du monde entier, en pixels, à ce zoom. `side` : petit côté de la carte, en pixels.
 */
export function pinSize(world: number, side: number): { width: number; height: number; group: number } {
  const zoom = Math.log2(Math.max(1, world) / 256), near = Math.max(0, Math.min(1, (zoom - 3) / 12)), screen = Math.max(0.8, Math.min(1, side / 900));
  const height = Math.round((36 + 40 * near) * screen);
  return { width: Math.round((height * PIN.width) / PIN.height), height, group: Math.round((36 + 10 * near) * screen) };
}

/** Côté du tas de sable d'une bouteille ouverte, centrée sur le lieu : une miette de loin, un petit dessin de près. */
export function brokenSize(world: number, side: number): number {
  const zoom = Math.log2(Math.max(1, world) / 256), near = Math.max(0, Math.min(1, (zoom - 3) / 12)), screen = Math.max(0.8, Math.min(1, side / 900));
  return Math.round((10 + 26 * near ** 1.5) * screen);
}

// ---------- La bouteille debout, en images de même cadre ----------

export const BOTTLE = { width: 135, height: 400 };
/** Feuille roulée seule, et hauteur de son centre dans le cadre de la bouteille. */
export const SCROLL = { width: 71, height: 194 };
export const SCROLL_AT = 264;
/** Posée dans la bouteille, elle penche et s'appuie sur le verre. Pour passer le goulot, elle est droite et au milieu. */
export const SCROLL_LEAN = 7;
/** Chute de la feuille, de 0 à 1 : écart avec le milieu de la bouteille, et rotation à donner à l'image. */
export const slide = (q: number): { side: number; turn: number } => { const p = Math.max(0, (q - 0.8) / 0.2); return { side: 14.6 * p, turn: SCROLL_LEAN * (p - 1) }; };

// ---------- Le lancer ----------

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
/** Durées, en millisecondes : le vol, puis la bouteille qui se balance sur l'eau. */
export const THROW = { fly: 1250, float: 2150 };
export const THROW_MS = THROW.fly + THROW.float;
/** Bouteille penchée, prise en photo pour l'envoi : largeur divisée par hauteur. */
export const POSE_RATIO = 0.662;
/** Hauteur de la bouteille lancée sur un écran de w sur h. */
export const poseHeight = (w: number, h: number): number => Math.min(h * 0.68, (w * 0.92) / POSE_RATIO);
export interface Pose { x: number; y: number; turn: number; scale: number; /** Part du pied noyée, de 0 à 1. */ wet: number }
/** Centre et penchant de la bouteille t millisecondes après le lancer, sur un écran de w sur h. */
export function throwAt(t: number, w: number, h: number): Pose {
  const x1 = w * 0.52, y1 = h * 0.57;
  if (t < THROW.fly) {
    const q = t / THROW.fly;
    return { x: mix(-w * 0.35, x1, q), y: mix(h * 1.1, y1, q) - h * 0.42 * Math.sin(Math.PI * q), turn: mix(-300, 6, q), scale: mix(1.4, 1, q), wet: 0 };
  }
  const q = Math.min(1, (t - THROW.fly) / THROW.float), calm = Math.exp(-3.2 * q);
  return { x: x1, y: y1 + h * 0.085 * Math.sin(q * 15) * calm * (1 - q), turn: 6 * Math.cos(q * 13) * calm * (1 - q), scale: 1, wet: Math.min(1, q * 9) };
}
