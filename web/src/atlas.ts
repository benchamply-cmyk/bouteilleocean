/** Fond de « Notre Carte » : relief, côtes dorées, courants, lignes et noms, dessinés sur l'appareil, sans service extérieur. */
import { along, around, CURRENTS, GREENWICH, gridStep, NAMES, PARALLELS, parseFine, readRelief, Room, zoomOf, type Current, type Kind, type Tile } from '../../core/atlas.ts';
import { clipRing, parseCoasts, type Ring } from '../../core/geo.ts';

const TAU = Math.PI * 2;
const clampLat = (lat: number) => Math.max(-85, Math.min(85, lat));
/** Position dans un monde de 1 sur 1, projection de Mercator. */
export const mercX = (lon: number): number => (lon + 180) / 360;
export const mercY = (lat: number): number => 0.5 - Math.log(Math.tan(Math.PI / 4 + (clampLat(lat) * Math.PI) / 360)) / TAU;
const latOf = (y: number) => (360 / Math.PI) * Math.atan(Math.exp((0.5 - y) * TAU)) - 90;

export const INK = {
  jour: { sea: '#0F4861', land: '#357E88', lake: '#1A5F7B', gold: '#F4D06F', name: '#FBE6A8', cold: '#BFE6E8', warm: '#F6B98A', relief: '#FFF1C9', halo: '#FFE59A', dark: '4,30,46', veil: 0 },
  nuit: { sea: '#0F4861', land: '#357E88', lake: '#1A5F7B', gold: '#D2AE50', name: '#E6CC88', cold: '#8FBFC6', warm: '#D99A70', relief: '#E9D7A0', halo: '#F0D07A', dark: '2,14,22', veil: 0.56 },
} as const;
const ITALIC = '"IM Fell English", Georgia, serif', SMALL = '"IM Fell English SC", Georgia, serif';

// ---------- Fichiers de la carte ----------

type Load = (name: string) => Promise<ArrayBuffer>;
let load: Load = (name) => fetch(`/${name}`).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); });
/** Dans l'app, les fichiers viennent de l'app et non du site. */
export const setLoader = (l: Load): void => { load = l; };
const text = (name: string) => load(name).then((b) => new TextDecoder().decode(b));

/** Un fichier demandé une seule fois, puis gardé. Un échec se retente à la demande suivante, au plus toutes les 10 secondes. */
function once<T>(make: () => Promise<T>): (ready: () => void) => T | null {
  let value: T | null = null, busy = false, after = 0;
  const waiting = new Set<() => void>();
  return (ready) => {
    if (value) return value;
    waiting.add(ready);
    if (!busy && Date.now() >= after) {
      busy = true;
      make().then((v) => { value = v; waiting.forEach((f) => f()); waiting.clear(); }, () => { busy = false; after = Date.now() + 10_000; });
    }
    return null;
  };
}
const coasts = once(() => text('cotes.txt').then(parseCoasts)), fine = once(() => text('monde/cotes-pres.txt').then(parseFine)), lakes = once(() => text('monde/lacs.txt').then(parseCoasts));
const wide = once(() => load('monde/relief-loin.bin').then((b) => Promise.all(readRelief(b).map((t) => picture(t)))));
const tiles = once(() => load('monde/relief.bin').then((b) => new Map(readRelief(b).map((t) => [`${t.layer} ${t.x} ${t.y}`, t]))));
const fonts = once(() => Promise.all([document.fonts.load(`italic 12px "IM Fell English"`), document.fonts.load(`12px "IM Fell English SC"`)]));

const picture = (t: Tile, side?: number): Promise<ImageBitmap> => createImageBitmap(new Blob([t.bytes as BlobPart], { type: 'image/webp' }), side ? { resizeWidth: side, resizeHeight: side, resizeQuality: 'medium' } : {});
/** Images ouvertes, les plus récentes à la fin : une carte de téléphone n'en garde qu'une poignée. */
const open = new Map<string, ImageBitmap | null>();
/** Vrai quand le fond peut se dessiner avec son relief. */
export const groundReady = (): boolean => !!wide(() => {}) && !!coasts(() => {});
/** Le monde compte huit morceaux de large. */
const COLS = 8;

/** Place à dessiner : taille en pixels, centre et largeur du monde. */
export type Sheet = { w: number; h: number; dpr: number; cx: number; cy: number; scale: number; night: boolean; /** Petit côté de la carte à l'écran. */ side: number; /** Page d'accueil : sans le relief le plus fin, plus lourd. */ light: boolean; /** Sans noms ni lignes : habillage du globe de l'accueil (scripts/fonds.mjs). */ bare?: boolean };

/** Dessine le fond. `ready` est appelé quand un fichier qui manquait est arrivé. */
export function drawGround(canvas: HTMLCanvasElement, o: Sheet, ready: () => void): void {
  const { w, h, dpr, cx, cy, scale: k } = o, c = INK[o.night ? 'nuit' : 'jour'];
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d')!;
  g.scale(dpr, dpr); g.lineJoin = 'round'; g.lineCap = 'round'; g.imageSmoothingQuality = 'high';
  const X = (x: number) => (x - cx) * k + w / 2, Y = (y: number) => (y - cy) * k + h / 2;
  const left = cx - w / 2 / k, right = cx + w / 2 / k, top = cy - h / 2 / k, bottom = cy + h / 2 / k;
  const worlds = [-1, 0, 1].filter((n) => n < right && n + 1 > left);

  // Le relief : la vue d'ensemble d'abord, puis les morceaux fins qui touchent la carte.
  const far = wide(ready), detail = !o.light && k * dpr > 2600 ? tiles(ready) : null, side = k * dpr > 9000 ? 1024 : 512;
  const used = new Set<string>();
  const fond = (layer: number) => {
    g.fillStyle = layer ? c.land : c.sea; g.fillRect(0, 0, w, h);
    for (const n of worlds) {
      // Seule la partie visible de l'image est agrandie : de très près, l'image entière dépasserait ce qu'un navigateur sait dessiner.
      const put = (img: ImageBitmap, x: number, y: number, size: number) => {
        const x0 = Math.max(x, left - 2 / k), x1 = Math.min(x + size, right + 2 / k), y0 = Math.max(y, top - 2 / k), y1 = Math.min(y + size * (img.height / img.width), bottom + 2 / k), q = img.width / size;
        if (x1 <= x0 || y1 <= y0) return;
        // Au pixel près, sinon un fil clair se voit entre deux morceaux.
        const snap = (v: number) => Math.round(v * dpr) / dpr, a = snap(X(x0)), b = snap(Y(y0));
        g.drawImage(img, (x0 - x) * q, (y0 - y) * q, (x1 - x0) * q, (y1 - y0) * q, a, b, snap(X(x1)) - a, snap(Y(y1)) - b);
      };
      if (far) put(far[layer], n, 0, 1);
      if (!detail) continue;
      for (let i = Math.max(0, Math.floor((left - n) * COLS)); i < COLS && n + i / COLS < right; i++) for (let j = Math.max(0, Math.floor(top * COLS)); j / COLS < bottom; j++) {
        const t = detail.get(`${layer} ${i} ${j}`);
        if (!t) continue;
        const key = `${side} ${layer} ${i} ${j}`, img = open.get(key);
        used.add(key);
        if (img) { open.delete(key); open.set(key, img); put(img, n + i / COLS, j / COLS, 1 / COLS); }
        else if (img === undefined) { open.set(key, null); void picture(t, side).then((b) => { open.set(key, b); ready(); }, () => open.delete(key)); }
      }
    }
  };

  // Les côtes, découpées à la carte : de près, un continent entier compterait des milliers de points inutiles.
  const pad = 40 / k, box = { minLat: latOf(Math.min(1, bottom + pad)), maxLat: latOf(Math.max(0, top - pad)) }, step = Math.max(0.0005, (0.7 / k) * 360);
  const trace = (rings: Ring[] | null) => {
    const fill = new Path2D(), line = new Path2D();
    for (const n of worlds) for (const r of rings ?? []) {
      const pts = clipRing(r, { ...box, minLon: (left - pad - n) * 360 - 180, maxLon: (right + pad - n) * 360 - 180 }, step);
      pts.forEach(([lon, lat], i) => {
        const x = X(mercX(lon) + n), y = Y(mercY(lat)), last = pts[i - 1];
        if (i) fill.lineTo(x, y); else fill.moveTo(x, y);
        // Une terre coupée au 180e méridien n'a pas de côte à cet endroit.
        if (last && !(Math.abs(lon) > 179.98 && Math.abs(last[0]) > 179.98)) line.lineTo(x, y); else line.moveTo(x, y);
      });
      if (!pts.length) continue;
      fill.closePath();
      // Retour au premier point. `closePath` irait au dernier point levé, au 180e méridien : un trait barrerait la Russie.
      const [lon, lat] = pts[0];
      if (!(Math.abs(lon) > 179.98 && Math.abs(pts.at(-1)![0]) > 179.98)) line.lineTo(X(mercX(lon) + n), Y(mercY(lat)));
    }
    return { fill, line };
  };
  const land = trace((k > 6000 && !o.light && fine(ready)) || coasts(ready)), water = trace(lakes(ready));
  const stroke = (path: Path2D, color: string, width: number, alpha = 1) => { g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width; g.stroke(path); g.globalAlpha = 1; };

  fond(0);
  // La mer s'assombrit contre la terre : la côte ressort.
  for (const [width, alpha] of [[14, 0.16], [6, 0.24]]) stroke(land.line, `rgb(${c.dark})`, width, alpha);
  g.save(); g.clip(land.fill); fond(1); g.restore();
  g.fillStyle = c.lake; g.fill(water.fill);
  if (c.veil) { g.fillStyle = `rgba(3,16,28,${c.veil})`; g.fillRect(0, 0, w, h); }
  stroke(land.line, c.gold, 5.5, 0.14); stroke(land.line, c.gold, 1.15); stroke(water.line, c.gold, 0.7, 0.6);
  // Images refermées une fois qu'elles ne servent plus.
  for (const [key, img] of open) { if (open.size <= (side === 512 ? 48 : 16)) break; if (img && !used.has(key)) { img.close(); open.delete(key); } }

  if (!o.bare) drawNames(g, o, { X, Y, left, right, worlds, c, lettered: !!fonts(ready) });
}

type View = { X(x: number): number; Y(y: number): number; left: number; right: number; worlds: number[]; c: (typeof INK)['jour'] | (typeof INK)['nuit']; lettered: boolean };

function drawNames(g: CanvasRenderingContext2D, o: Sheet, { X, Y, left, right, worlds, c, lettered }: View): void {
  const { w, h, scale: k } = o, zoom = zoomOf(k), room = new Room(), rule = (x: number, y: number, x1: number, y1: number) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); };
  // Quadrillage.
  const step = gridStep(k);
  g.strokeStyle = c.gold; g.lineWidth = 0.6; g.globalAlpha = 0.2;
  for (let i = Math.ceil((left * 360 - 180) / step); i * step <= right * 360 - 180; i++) rule(X(mercX(i * step)), 0, X(mercX(i * step)), h);
  for (let i = Math.ceil(-84 / step); i * step <= 84; i++) { const y = Y(mercY(i * step)); if (i && y > 0 && y < h) rule(0, y, w, y); }
  // Équateur, tropiques, cercles polaires, Greenwich.
  g.lineWidth = 0.95; g.globalAlpha = 0.72; g.setLineDash([9, 4, 1.5, 4]);
  for (const p of PARALLELS) if (p.lat) rule(0, Y(mercY(p.lat)), w, Y(mercY(p.lat)));
  for (const n of worlds) rule(X(0.5 + n), 0, X(0.5 + n), h);
  g.setLineDash([]); g.globalAlpha = 0.95; g.lineWidth = 1.4; rule(0, Y(0.5), w, Y(0.5)); g.globalAlpha = 1;
  if (!lettered) return;

  g.textAlign = 'center'; g.textBaseline = 'middle';
  const spaced = (px: number) => { if ('letterSpacing' in g) g.letterSpacing = `${px}px`; };
  /** Écrit un nom si sa place est libre. */
  const write = (text: string, x: number, y: number, size: number, color: string, { turn = 0, alpha = 1, space = 0.05, halo = 3, family = ITALIC, italic = true, mark = 0 } = {}): boolean => {
    const lines = text.split('|').map((l) => (l.endsWith('-') ? l : l.trim())), gap = size * space;
    g.font = `${italic ? 'italic ' : ''}400 ${size}px ${family}`; spaced(gap);
    const wide = Math.max(...lines.map((l) => g.measureText(l).width)) + 6, tall = lines.length * size * 1.1 + 3, boxes = along(x, y, wide, tall, turn);
    if (mark) boxes.push(around(x, mark, 10, 10));
    if (boxes.every((b) => b.x > w || b.x + b.w < 0 || b.y > h || b.y + b.h < 0) || !room.take(boxes)) return false;
    g.save(); g.translate(x, y); g.rotate((turn * Math.PI) / 180);
    lines.forEach((l, i) => {
      const dy = (i - (lines.length - 1) / 2) * size * 1.1;
      g.strokeStyle = `rgba(${c.dark},.62)`; g.lineWidth = halo; g.strokeText(l, 0, dy);
      g.globalAlpha = alpha; g.fillStyle = color; g.fillText(l, 0, dy); g.globalAlpha = 1;
    });
    g.restore();
    return true;
  };
  const phone = o.side < 600, big = Math.max(0.68, Math.min(1.05, o.side / 700));
  const LOOK: Record<Kind, Parameters<typeof write>[5] & { color: string; grow: number }> = {
    o: { color: c.name, space: 0.13, halo: 4, grow: big }, m: { color: c.name, space: 0.05, grow: 1 }, i: { color: c.name, space: 0.03, grow: 1 }, f: { color: c.cold, space: 0.09, alpha: 0.85, grow: 1 }, r: { color: c.relief, space: 0.14, family: SMALL, italic: false, grow: 1 },
  };
  const put = (kinds: string) => {
    for (const p of NAMES) {
      if (!kinds.includes(p.kind) || zoom < p.from || zoom >= p.to) continue;
      const { color, grow, ...look } = LOOK[p.kind], large = p.kind !== 'o' && p.size > 15, size = p.size * (large ? big : grow) * (phone && p.kind !== 'o' ? 0.95 : 1) * (1 + 0.05 * Math.min(3, zoom - p.from));
      for (const n of worlds) {
        const x = X(mercX(p.lon) + n), y = Y(mercY(p.lat));
        if (x < -150 || x > w + 150 || y < -80 || y > h + 80) continue;
        if (!write(p.text, x, p.peak ? y - 10 : y, size, color, { ...look, turn: p.turn, ...(p.peak ? { space: 0.03, family: ITALIC, italic: true, mark: y } : {}) }) || !p.peak) continue;
        g.beginPath(); g.moveTo(x, y - 3.6); g.lineTo(x + 3.4, y + 2.4); g.lineTo(x - 3.4, y + 2.4); g.closePath();
        g.fillStyle = c.relief; g.strokeStyle = `rgba(${c.dark},.8)`; g.lineWidth = 2; g.stroke(); g.fill();
      }
    }
  };
  put('o');
  const flows = CURRENTS.filter((q) => zoom >= q.from && zoom < q.to).flatMap((q) => worlds.map((n) => curve(q, (lon, lat) => [X(mercX(lon) + n), Y(mercY(lat))])).filter((f) => f.length > 60 && f.points.some(([x, y]) => x > 0 && x < w && y > 0 && y < h)).map((f) => ({ q, f })));
  for (const { q, f } of flows) ribbon(g, f, q.warm ? c.warm : c.cold);
  for (const { q, f } of flows) {
    const size = 10.8 * (phone ? 0.95 : 1);
    g.font = `italic 400 ${size}px ${ITALIC}`; spaced(0);
    const letters = [...q.text].map((l) => ({ l, w: g.measureText(l).width + size * 0.07 })), long = letters.reduce((n, l) => n + l.w, 0);
    if (long > f.length * 0.94) continue;
    // Un texte qui irait vers la gauche se lirait à l'envers : il repart de la fin de la courbe.
    const mid = f.at(f.length / 2)[2], back = Math.cos(mid) < 0, s0 = f.length / 2 + (back ? long / 2 : -long / 2), sign = back ? -1 : 1;
    let s = s0;
    const spots = letters.map(({ l, w: lw }) => { const spot = f.at(s + (sign * lw) / 2, -9.5 * sign); s += sign * lw; return { l, lw, spot }; });
    if (!room.take(spots.map(({ lw, spot: [x, y] }) => around(x, y, lw, size)))) continue;
    for (const pass of [0, 1]) for (const { l, spot: [x, y, a] } of spots) {
      g.save(); g.translate(x, y); g.rotate(a + (back ? Math.PI : 0));
      if (pass) { g.fillStyle = q.warm ? c.warm : c.cold; g.fillText(l, 0, 0); } else { g.strokeStyle = `rgba(${c.dark},.62)`; g.lineWidth = 3; g.strokeText(l, 0, 0); }
      g.restore();
    }
  }
  put('m');
  // Le nom d'une ligne se pose au premier endroit libre, dans la partie visible.
  const sl = phone ? 10 : 11.5, seen = (x: number, y: number) => x > w * 0.17 && x < w * 0.83 && y > h * 0.12 && y < h * 0.88;
  if (zoom < 6.5) {
    for (const p of PARALLELS) for (const lon of p.at) { const n = worlds.find((m) => seen(X(mercX(lon) + m), Y(mercY(p.lat)))); if (n !== undefined && write(p.text, X(mercX(lon) + n), Y(mercY(p.lat)) - sl * 0.72, sl, c.name, { space: 0.07 })) break; }
    for (const lat of GREENWICH.at) { const n = worlds.find((m) => seen(X(0.5 + m), Y(mercY(lat)))); if (n !== undefined && write(GREENWICH.text, X(0.5 + n) - sl * 0.72, Y(mercY(lat)), sl, c.name, { turn: -90, space: 0.07 })) break; }
  }
  put('r'); put('i'); put('f');
}

type Curve = { points: [number, number][]; length: number; /** Position et direction à cette distance du départ, écartées de `off` pixels. */ at(s: number, off?: number): [x: number, y: number, angle: number] };
/** Courbe lisse (Catmull-Rom) qui passe par tous les points d'un courant. */
function curve(q: Current, place: (lon: number, lat: number) => [number, number]): Curve {
  const p = q.path.map(([lon, lat]) => place(lon, lat)), points: [number, number][] = [], far = [0];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const f = (n: 0 | 1, t: number) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
    for (let t = 0; t < 1; t += 0.04) points.push([f(0, t), f(1, t)]);
  }
  points.push(p[p.length - 1]);
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const length = far[far.length - 1];
  return { points, length, at(s, off = 0) {
    let i = 1;
    while (i < far.length - 1 && far[i] < s) i++;
    const t = (Math.max(0, Math.min(length, s)) - far[i - 1]) / (far[i] - far[i - 1] || 1), a = points[i - 1], b = points[i], angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return [a[0] + (b[0] - a[0]) * t - Math.sin(angle) * off, a[1] + (b[1] - a[1]) * t + Math.cos(angle) * off, angle];
  } };
}
/** Trois filets et une pointe de flèche. */
function ribbon(g: CanvasRenderingContext2D, f: Curve, color: string): void {
  g.strokeStyle = g.fillStyle = color;
  for (const off of [-3.2, 0, 3.2]) {
    const from = off ? f.length * 0.05 : 0, end = f.length - (off ? 9 : 4);
    g.beginPath();
    for (let s = from; s <= end; s += 4) { const [x, y] = f.at(s, off * Math.min(1, s / 26, (f.length - s) / 26 + 0.3)); if (s === from) g.moveTo(x, y); else g.lineTo(x, y); }
    g.globalAlpha = off ? 0.38 : 0.85; g.lineWidth = off ? 0.8 : 1.15; g.stroke();
  }
  g.globalAlpha = 1;
  const [x, y, a] = f.at(f.length);
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(3, 0); g.lineTo(-7, -4.4); g.quadraticCurveTo(-4.5, 0, -7, 4.4); g.closePath(); g.fill(); g.restore();
}

/** Bords un peu plus sombres : le regard va au milieu. Le liseré gradué, lui, appartient à la page. */
export function drawShade(g: CanvasRenderingContext2D, w: number, h: number, night: boolean): void {
  const c = INK[night ? 'nuit' : 'jour'];
  const shade = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.55, w / 2, h / 2, Math.hypot(w, h) * 0.58);
  shade.addColorStop(0, `rgba(${c.dark},0)`); shade.addColorStop(1, `rgba(${c.dark},.3)`);
  g.fillStyle = shade; g.fillRect(0, 0, w, h);
}

/** Image entourée d'un liseré clair, qui la détache du fond sombre. `pad` : marge ajoutée, en part de la largeur. */
export type Lit = { canvas: HTMLCanvasElement; pad: number };
const lit = new Map<string, Lit>();
export function rimmed(img: HTMLImageElement, night: boolean, width: number): Lit {
  const key = `${img.src} ${night} ${width}`, old = lit.get(key);
  if (old) return old;
  // Le liseré garde la même épaisseur à l'écran quelle que soit la taille du repère.
  const r = (1.8 * img.naturalWidth) / width, m = Math.ceil(r + 1), canvas = document.createElement('canvas'), tint = document.createElement('canvas');
  tint.width = img.naturalWidth; tint.height = img.naturalHeight;
  const t = tint.getContext('2d')!;
  t.drawImage(img, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = INK[night ? 'nuit' : 'jour'].halo; t.fillRect(0, 0, tint.width, tint.height);
  canvas.width = tint.width + 2 * m; canvas.height = tint.height + 2 * m;
  const g = canvas.getContext('2d')!;
  for (let i = 0; i < 24; i++) g.drawImage(tint, m + Math.cos((i * TAU) / 24) * r, m + Math.sin((i * TAU) / 24) * r);
  g.drawImage(img, m, m);
  const made = { canvas, pad: m / img.naturalWidth };
  if (lit.size > 40) lit.clear();
  lit.set(key, made);
  return made;
}
