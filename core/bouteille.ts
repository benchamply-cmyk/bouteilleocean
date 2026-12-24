// La bouteille, sa feuille roulée et la mer : dessins communs au site et à l'app, pour l'écriture, le dépôt et l'envoi.
import { BLANC, BLEU, CIEL, EAU, JAUNE, NUIT, SOLEIL } from './timbres.ts';

const GLASS = 'M-17-150V-94C-17-58-50-50-50-6V140A20 20 0 0 0-30 160H30A20 20 0 0 0 50 140V-6C50-50 17-58 17-94V-150Z';
const VERRE = '#DDF3F6', OMBRE = '#B9E2EA', PLI = '#CDEBF1';
const svg = (box: string, inner: string, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"${more}>${inner}</svg>`;

/** Cadre de la bouteille debout : largeur et hauteur du dessin. Son pied est à 6 du bas. */
export const BOTTLE = { width: 124, height: 364 };
/** Feuille roulée debout, tenue par une ficelle. */
export const SCROLL = { width: 34, height: 150 };
/** Hauteur, dans le cadre de la bouteille, du centre de la feuille une fois au fond. */
export const SCROLL_AT = 276;

const scroll = (y: number) => `<g transform="translate(0 ${y})"><rect x="-13.5" y="-69" width="27" height="138" rx="3" fill="${BLANC}" stroke="${NUIT}" stroke-width="3"/><rect x="5.5" y="-67" width="6" height="134" fill="${PLI}"/>`
  + `<path d="M2.5-69V69" stroke="${NUIT}" stroke-width="1.6"/><ellipse cy="-69" rx="13.5" ry="4.5" fill="${BLANC}" stroke="${NUIT}" stroke-width="3"/><path d="M-5-69q5-3 8 0t-5 1" fill="none" stroke="${NUIT}" stroke-width="1.4"/>`
  + `<rect x="-14.5" y="-5" width="29" height="7" fill="${JAUNE}" stroke="${NUIT}" stroke-width="2"/></g>`;
export const scrollSvg = (): string => svg('-17 -75 34 150', scroll(0));

/** `cork` : bouchée. `full` : la feuille est dedans. */
export const bottleSvg = ({ cork = true, full = true } = {}): string => svg('-62 -198 124 364',
  `<path d="${GLASS}" fill="${VERRE}"/><path d="M28-30C46-22 47-14 47-6V140A17 17 0 0 1 30 157H20C34 120 34 20 28-30Z" fill="${OMBRE}"/>${full ? scroll(84 - 6) : ''}`
  + `<path d="M-36 4V96M-36 112V124" stroke="${BLANC}" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M-8-138V-100" stroke="${BLANC}" stroke-width="5" stroke-linecap="round"/>`
  + `<path d="${GLASS}" fill="none" stroke="${NUIT}" stroke-width="7" stroke-linejoin="round"/><rect x="-23" y="-156" width="46" height="15" rx="6" fill="${VERRE}" stroke="${NUIT}" stroke-width="6"/>${cork ? CORK : ''}`);
const CORK = `<path d="M-13-157L-15-184H15L13-157Z" fill="${JAUNE}" stroke="${NUIT}" stroke-width="6" stroke-linejoin="round"/>`;
/** Le bouchon seul, dans le cadre de la bouteille. */
export const corkSvg = (): string => svg('-62 -198 124 364', CORK);

/** La bouteille qu'on pose sur la carte pour choisir un lieu : son pied touche le point. Le liseré blanc la détache d'une vue satellite. */
export const BOTTLE_PIN = { width: 33, height: 91 };
export const bottlePinSvg = (): string => svg('-66 -196 132 364',
  `<path d="${GLASS}M-13-157L-15-184H15L13-157ZM-23-156H23V-141H-23Z" fill="${BLANC}" stroke="${BLANC}" stroke-width="22" stroke-linejoin="round"/>`
  + `<path d="${GLASS}" fill="${VERRE}"/><path d="M28-30C46-22 47-14 47-6V140A17 17 0 0 1 30 157H20C34 120 34 20 28-30Z" fill="${OMBRE}"/>`
  + `<rect x="-14" y="10" width="28" height="136" rx="3" fill="${BLANC}" stroke="${NUIT}" stroke-width="5"/><rect x="-15" y="70" width="30" height="13" fill="${JAUNE}" stroke="${NUIT}" stroke-width="4"/><path d="M-35 6V96" stroke="${BLANC}" stroke-width="8" stroke-linecap="round"/>`
  + `<g stroke="${NUIT}" stroke-width="9" stroke-linejoin="round"><path d="${GLASS}" fill="none"/><path d="M-13-157L-15-184H15L13-157Z" fill="${JAUNE}"/><rect x="-23" y="-156" width="46" height="15" rx="6" fill="${VERRE}"/></g>`,
  ` width="${BOTTLE_PIN.width}" height="${BOTTLE_PIN.height}"`);

// ---------- La mer, à la taille de l'écran ----------

/** Vagues régulières de la hauteur y jusqu'au bas. */
export function waves(y: number, high: number, long: number, shift: number, bottom: number, width: number, fill: string): string {
  let d = `M${shift - long} ${y}`;
  for (let x = shift - long; x < width + long; x += long) d += `q${long / 4} ${-high} ${long / 2} 0t${long / 2} 0`;
  return `<path d="${d}V${bottom}H${shift - long}Z" fill="${fill}"/>`;
}
const screen = (w: number, h: number, inner: string) => svg(`0 0 ${w} ${h}`, inner, ` width="${w}" height="${h}"`);
const plain = (w: number, h: number, fill: string) => `<rect width="${w}" height="${h}" fill="${fill}"/>`;

/** Le bleu du large, derrière la feuille. */
export const openSeaSvg = (w: number, h: number): string => screen(w, h, plain(w, h, BLEU) + waves(h * 0.3, 9, 96, 0, h, w, '#0E7191') + waves(h * 0.62, 9, 96, 40, h, w, BLEU));
/** Décor du lancer : le ciel et l'horizon, puis la vague de devant, plus large pour glisser de WAVE_SLIDE. */
export const skySvg = (w: number, h: number): string => {
  const g = Math.min(w, 560);
  return screen(w, h, plain(w, h, CIEL) + `<circle cx="${w * 0.74}" cy="${h * 0.45}" r="${g * 0.24}" fill="${SOLEIL}"/>` + waves(h * 0.5, 5, 60, 0, h, w, EAU)
    + `<path d="M${w * 0.74 - g * 0.13} ${h * 0.535}h${g * 0.26}M${w * 0.74 - g * 0.08} ${h * 0.56}h${g * 0.16}" stroke="${SOLEIL}" stroke-width="5" stroke-linecap="round"/>`);
};
export const WAVE_SLIDE = 100;
export const swellSvg = (w: number, h: number): string => { const l = w + 2 * WAVE_SLIDE; return screen(l, h, waves(h * 0.7, 10, 100, 0, h, l, BLANC) + waves(h * 0.712, 10, 100, 0, h, l, BLEU) + waves(h * 0.86, 9, 120, 30, h, l, NUIT)); };
/** Écume au pied de la bouteille qui flotte. */
export const foamSvg = (): string => svg('0 0 170 30', `<path d="M7 18q26-16 52 0t52 0 52 0" fill="none" stroke="${BLANC}" stroke-width="10" stroke-linecap="round"/>`);

// ---------- Le lancer ----------

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => p * p * (3 - 2 * p);
/** Durées, en millisecondes : le vol, l'éclaboussure, le départ vers l'horizon. */
export const THROW = { fly: 1250, splash: 620, drift: 2400 };
export const THROW_MS = THROW.fly + THROW.splash + THROW.drift;
export interface Pose { x: number; y: number; turn: number; scale: number; /** Ligne d'eau sous laquelle la bouteille disparaît, ou null en l'air. */ water: number | null; /** Avancée de l'éclaboussure, de 0 à 1. */ splash: number }
/** Où est la bouteille t millisecondes après le lancer, sur un écran de w sur h. */
export function throwAt(t: number, w: number, h: number): Pose {
  const g = Math.min(1, w / 560 + 0.25), y0 = h * 0.72, x1 = w * 0.5, end = 385;
  if (t < THROW.fly) {
    const q = t / THROW.fly;
    return { x: mix(-w * 0.1, x1, q), y: mix(h * 0.98, y0, q) - h * 0.62 * Math.sin(Math.PI * q) * (1 - q * 0.25), turn: mix(-60, end, q), scale: mix(1.05, 0.62, q) * g, water: null, splash: 0 };
  }
  if (t < THROW.fly + THROW.splash) {
    const q = (t - THROW.fly) / THROW.splash;
    return { x: x1, y: y0 + 46 * Math.sin(Math.PI * q), turn: mix(end, 374, ease(q)), scale: 0.62 * g, water: null, splash: q };
  }
  const q = Math.min(1, (t - THROW.fly - THROW.splash) / THROW.drift), p = ease(q), scale = mix(0.62, 0.17, p) * g;
  const y = mix(y0, h * 0.53, p) + 7 * Math.sin(q * 16) * (1 - p);
  return { x: mix(x1, w * 0.7, p), y, turn: 374 + 9 * Math.sin(q * 14), scale, water: y + 70 * scale, splash: 1 };
}
/** Gouttes de l'éclaboussure : écart et rayon. */
export const DROPS = [-70, -44, -20, 0, 22, 46, 72].map((dx, i) => ({ dx, r: i % 2 ? 9 : 6 }));
export const dropAt = (dx: number, q: number, w: number, h: number) => ({ x: w * 0.5 + dx * (1 - (1 - q) ** 3) * 1.5, y: h * 0.7 - (120 - Math.abs(dx)) * Math.sin(Math.PI * Math.min(1, q * 1.05)), k: 1 - q * 0.5 });
