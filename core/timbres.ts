/** Timbres de Bouteille Ocean : un motif par bouteille, dessiné en SVG pour le site et l'app. */

export const MOTIFS = ['phare', 'pont', 'baleine', 'ile', 'voilier', 'cabines'] as const;
export type Motif = (typeof MOTIFS)[number];

const BLEU = '#0B6685', NUIT = '#063A4F', JAUNE = '#FFD447', SOLEIL = '#FFE58A', PALE = '#FFF3C4', CIEL = '#8FD3E3', EAU = '#5DBBD1', BLANC = '#fff';
/** Taille d'une scène. Un timbre l'entoure d'une marge dentelée. */
const W = 300, H = 360, MARGE = 26;

/** Mots du titre qui appellent un motif. */
const WORDS: [RegExp, Motif][] = [
  [/\bphares?\b/, 'phare'], [/\b(ponts?|viaducs?|aqueducs?)\b/, 'pont'], [/\b(baleines?|cachalots?|dauphins?)\b/, 'baleine'],
  [/\b(iles?|ilots?|volcans?)\b/, 'ile'], [/\b(voiles?|voiliers?|bateaux?|ports?)\b/, 'voilier'], [/\b(plages?|dunes?|criques?|cabines?)\b/, 'cabines'],
];

/** Le motif vient du titre s'il nomme un lieu connu, sinon de l'identifiant : la même bouteille garde le même timbre, même sans réseau. */
export function motifOf(id: string, title = ''): Motif {
  const plain = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const named = WORDS.find(([re]) => re.test(plain));
  if (named) return named[1];
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return MOTIFS[n % MOTIFS.length];
}

const rect = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const line = (d: string, stroke: string, width: number) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`;
/** Mer aux vagues régulières, de la hauteur y jusqu'au bas de la scène. */
const sea = (y: number, high: number, long: number, shift: number, fill: string) => {
  let d = `M${shift - long} ${y}`;
  for (let x = shift - long; x < W + long; x += long) d += `q${long / 4} ${-high} ${long / 2} 0t${long / 2} 0`;
  return shape(`${d}V${H + 4}H${-long}Z`, fill);
};

const SCENES: Record<Motif, () => string> = {
  phare: () => {
    // Bord droit de la tour à la hauteur t, de 0 en haut à 1 en bas.
    const half = (t: number) => 16.5 + 9.9 * t, y = (t: number) => 106 + 176 * t;
    const band = (a: number, b: number, fill: string) => shape(`M${198 - half(a)} ${y(a)}H${198 + half(a)}L${198 + half(b)} ${y(b)}H${198 - half(b)}Z`, fill);
    let dots = '';
    for (const [a, b] of [[0, 0.18], [0.4, 0.6], [0.82, 1]]) for (let t = a + 0.03, k = 0; t < b - 0.01; t += 0.034, k++)
      for (let x = 203 + (k % 2) * 3.5; x < 196 + half(t); x += 7) dots += `M${x} ${y(t).toFixed(1)}h.01`;
    return rect(0, 0, W, H, CIEL) + disc(81, 223, 60, SOLEIL) + shape('M198 86L-10 11V97ZM198 86L310 48V116Z', SOLEIL)
      + sea(238, 5, 46, 0, BLEU) + line('M24 252h102M42 264h72M57 277h45', SOLEIL, 4)
      + shape('M108 360C126 310 144 288 165 282L246 280C276 295 291 324 320 335V360Z', NUIT) + shape('M165 282L246 280C234 302 198 306 180 331C168 310 156 302 165 282Z', BLEU)
      + band(0, 1, BLANC) + band(0.18, 0.4, BLEU) + band(0.6, 0.82, BLEU) + line(dots, BLEU, 3)
      + rect(172, 99, 52, 8, NUIT) + `<rect x="184.5" y="72" width="27" height="28" fill="${BLANC}" stroke="${NUIT}" stroke-width="4"/>` + shape('M180 72Q198 45 216 72Z', NUIT) + disc(198, 86, 6, CIEL)
      + sea(335, 7, 60, 14, BLANC) + sea(344, 6, 52, 0, BLEU)
      + line('M97 126q7-5 11 3q4-8 11-3M124 147q7-5 11 3q4-8 11-3M79 158q7-5 11 3q4-8 11-3', NUIT, 3.5);
  },
  pont: () => rect(0, 0, W, H, PALE) + disc(216, 86, 45, JAUNE) + sea(238, 5, 46, 0, BLEU)
    + `<path fill-rule="evenodd" d="M0 144H300V288H0Z${[18, 117, 216].map((x) => `M${x} 292V223a33 33 0 0 1 66 0V292Z`).join('')}" fill="${NUIT}"/>` + rect(0, 133, W, 16, JAUNE)
    + sea(288, 6, 56, 10, BLEU) + line('M30 317h90M165 335h90', PALE, 6),
  baleine: () => rect(0, 0, W, H, SOLEIL) + sea(180, 6, 50, 0, EAU)
    + `<g transform="translate(150 187)">${shape('M-16 90C-14 40-26 14-20-10C-60-14-104-44-112-84C-70-84-22-76 0-40C22-76 70-84 112-84C104-44 60-14 20-10C26 14 40 50 52 90Z', BLEU)}${shape('M0-40C22-76 70-84 112-84C104-44 60-14 20-10C10-14 4-24 0-40Z', NUIT)}</g>`
    + sea(259, 8, 64, 12, BLANC) + sea(274, 7, 58, 0, BLEU),
  ile: () => rect(0, 0, W, H, BLEU) + disc(90, 94, 42, BLANC) + disc(108, 85, 36, BLEU)
    + shape('M36 245C90 166 120 187 156 130C198 158 228 216 276 245Z', JAUNE) + shape('M156 130C198 158 228 216 276 245H180C150 202 174 166 156 130Z', PALE)
    + sea(245, 5, 46, 0, NUIT) + line('M60 281h120M120 306h108', PALE, 6),
  voilier: () => rect(0, 0, W, H, CIEL) + disc(222, 92, 40, SOLEIL) + sea(232, 5, 46, 0, EAU)
    + shape('M146 52V244H52C92 192 126 128 146 52Z', BLANC) + shape('M162 82C202 130 226 186 232 244H162Z', JAUNE) + shape('M96 194H146V214H81Z', BLEU)
    + rect(150, 40, 7, 220, NUIT) + shape('M40 256H262C252 290 232 306 210 306H92C68 306 50 288 40 256Z', NUIT)
    + sea(292, 7, 60, 14, BLANC) + sea(305, 6, 52, 0, BLEU) + line('M42 336h84M174 344h70', CIEL, 5),
  cabines: () => rect(0, 0, W, H, '#CDEBF1') + disc(62, 74, 34, JAUNE) + sea(196, 4, 40, 0, EAU) + shape('M0 262Q150 240 300 258V360H0Z', SOLEIL)
    + ([[16, BLEU, BLANC], [111, JAUNE, BLANC], [206, NUIT, CIEL]] as const).map(([x, a, b]) => rect(x, 170, 78, 122, b) + [0, 2, 4].map((k) => rect(x + k * 15.6, 170, 15.6, 122, a)).join('')
      + shape(`M${x - 9} 176L${x + 39} 118L${x + 87} 176Z`, x === 111 ? BLEU : JAUNE) + rect(x + 24, 214, 30, 78, NUIT === a ? BLANC : NUIT) + disc(x + 48, 254, 2.5, NUIT === a ? NUIT : JAUNE)).join('')
    + line('M30 322h70M150 334h96', JAUNE, 6),
};

/** Bouteille jetée à l'eau, son message à l'intérieur : elle flotte au premier plan de la scène. */
const FLOATING = `<g transform="translate(98 304) rotate(62) scale(1.3)"><path d="M-10-74H10V-46C10-34 27-32 27-10V44A12 12 0 0 1 15 56H-15A12 12 0 0 1-27 44V-10C-27-32-10-34-10-46Z" fill="#DDF3F6" stroke="${NUIT}" stroke-width="7" stroke-linejoin="round"/>`
  + `${rect(-14, -8, 28, 48, BLANC)}${line('M-7 4H7M-7 15H7M-7 26H3', BLEU, 4)}<rect x="-13" y="-92" width="26" height="20" rx="3" fill="${JAUNE}" stroke="${NUIT}" stroke-width="6"/></g>${sea(338, 7, 60, 26, BLEU)}${line('M30 334q12-9 24 0t24 0 24 0 24 0 24 0', BLANC, 5)}`;

/** Contour dentelé d'un timbre de w sur h. */
function teeth(w: number, h: number): string {
  const r = 8;
  const side = (long: number, dx: number, dy: number) => {
    const n = Math.round(long / 29), flat = (long / n - 2 * r) / 2, step = `l${dx * flat} ${dy * flat}`;
    return `${step}a${r} ${r} 0 0 0 ${dx * 2 * r} ${dy * 2 * r}${step}`.repeat(n);
  };
  return `M0 0${side(w, 1, 0)}${side(h, 0, 1)}${side(w, -1, 0)}${side(h, 0, -1)}Z`;
}

const LARGE = W + 2 * MARGE, HAUT = H + 2 * MARGE;
let serial = 0;
/** Timbre complet, posé en haut à gauche. */
function stamp(motif: Motif, thrown: boolean): string {
  const id = `t${++serial}`, edge = teeth(LARGE, HAUT);
  return `<path d="${edge}" fill="${NUIT}" opacity=".35" transform="translate(5 7)"/><path d="${edge}" fill="${BLANC}"/><clipPath id="${id}"><rect width="${W}" height="${H}"/></clipPath>`
    + `<g transform="translate(${MARGE} ${MARGE})"><g clip-path="url(#${id})">${SCENES[motif]()}${thrown ? FLOATING : ''}</g></g>`;
}

const svg = (w: number, h: number, inner: string, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${more}>${inner}</svg>`;

/** Largeur divisée par hauteur, ombre comprise. */
export const STAMP_RATIO = (LARGE + 6) / (HAUT + 8);
/** `thrown` : la bouteille a été jetée, elle flotte dans son timbre. */
export const stampSvg = (motif: Motif, thrown = false): string => svg(LARGE + 6, HAUT + 8, stamp(motif, thrown));
/** La scène seule, pour remplir un décor. */
export const sceneSvg = (motif: Motif, thrown = false): string => svg(W, H, SCENES[motif]() + (thrown ? FLOATING : ''), ' preserveAspectRatio="xMidYMin slice"');

/** Repère de carte : le timbre, avec une pointe au bas qui touche le lieu. */
export const PIN = { width: 48, height: 65 };
export const pinSvg = (motif: Motif): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${PIN.width}" height="${PIN.height}" viewBox="0 0 ${LARGE + 6} ${((LARGE + 6) * PIN.height) / PIN.width}">`
  + `<path d="M${LARGE / 2 - 40} ${HAUT - 6}h80l-40 ${((LARGE + 6) * PIN.height) / PIN.width - HAUT + 4}z" fill="${NUIT}"/>${stamp(motif, true)}</svg>`;

/** La bouteille qu'on pose sur la carte pour choisir un lieu : son pied touche le point. Le liseré blanc la détache d'une vue satellite. */
export const BOTTLE_PIN = { width: 33, height: 91 };
const GLASS = 'M-17-150V-94C-17-58-50-50-50-6V140A20 20 0 0 0-30 160H30A20 20 0 0 0 50 140V-6C50-50 17-58 17-94V-150Z';
const CORK = 'M-13-157L-15-184H15L13-157Z';
export const bottlePinSvg = (): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${BOTTLE_PIN.width}" height="${BOTTLE_PIN.height}" viewBox="-66 -196 132 364">`
  + `<path d="${GLASS}${CORK}M-23-156H23V-141H-23Z" fill="${BLANC}" stroke="${BLANC}" stroke-width="22" stroke-linejoin="round"/>`
  + shape(GLASS, '#DDF3F6') + shape('M28-30C46-22 47-14 47-6V140A17 17 0 0 1 30 157H20C34 120 34 20 28-30Z', '#B9E2EA')
  + `<rect x="-14" y="10" width="28" height="136" rx="3" fill="${BLANC}" stroke="${NUIT}" stroke-width="5"/><rect x="-15" y="70" width="30" height="13" fill="${JAUNE}" stroke="${NUIT}" stroke-width="4"/>`
  + line('M-35 6V96', BLANC, 8)
  + `<g stroke="${NUIT}" stroke-width="9" stroke-linejoin="round"><path d="${GLASS}" fill="none"/><path d="${CORK}" fill="${JAUNE}"/><rect x="-23" y="-156" width="46" height="15" rx="6" fill="#DDF3F6"/></g></svg>`;

/** Cachet de la poste : un mot et la date du jour affiché. */
export function postmarkSvg(word: string, iso: string, font: string): string {
  const d = new Date(iso), two = (n: number) => String(n).padStart(2, '0');
  const text = (y: number, size: number, t: string) => `<text y="${y}" font-size="${size}">${t}</text>`;
  return svg(88, 88, `<g transform="translate(44 44) rotate(-12)"><g fill="none" stroke="${BLEU}" stroke-width="3"><circle r="38"/><circle r="31" stroke-width="1.5"/></g>`
    + `<g fill="${BLEU}" text-anchor="middle" font-family="${font}" font-weight="800">${text(-13, 12, word)}${text(8, 21, `${two(d.getDate())}.${two(d.getMonth() + 1)}`)}${text(23, 13, String(d.getFullYear()))}</g></g>`);
}
