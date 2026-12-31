import { TEINTE, type Dot } from '../../core/depuis.ts';
import { brokenSize, JAUNE, NUIT, pinSize, TOUCH } from '../../core/affiche.ts';
import { apart, grouper, opening, stacked, type Group } from '../../core/grappes.ts';
import { wrapLon, type Point } from '../../core/geo.ts';
import { drawGround, drawShade, groundReady, INK, mercX, mercY as merc, rimmed, type Sheet } from './atlas.ts';
import { ease, flight } from '../../core/vol.ts';
import { unrolled, type TraceLine } from '../../core/trace.ts';
import { tr } from '../../core/langue.ts';

/** Mode nuit de l'appareil. */
const DARK = matchMedia('(prefers-color-scheme: dark)');

export type Marker = Point & { id: string; label: string; /** Rayon en km d'une position approximative, 0 si elle est exacte. */ radius: number; /** Déjà ouverte : un petit tas de sable et son bouchon, sans épingle ni groupe. */ done?: boolean; };
/** Image du repère, à trois fois sa taille pour les écrans fins. */
export const PIN_URL = '/images/repere.png', DONE_URL = '/images/repere-ouvert.png';
/** Rond qui remplace des bouteilles trop proches : son texte, et la taille de son nombre. */
export const groupFont = (n: number, size: number): number => Math.round(size * (n > 999 ? 0.3 : 0.4));
export const groupName = (n: number): string => tr`${n} bouteilles, zoomer pour les voir`;
/** Endroit regardé : son centre et la hauteur visible, en km. Il passe d'un affichage à l'autre. */
export type Sight = { p: Point; km: number };
export interface MapView {
  el: HTMLElement;
  setMarkers(markers: Marker[], selected?: string): void;
  setUser(p: Point | null): void;
  /** Trace d'un bateau. Absente de la vue 3D. */
  setTrace?(lines: TraceLine[]): void;
  /** Petits points de toutes les bouteilles depuis le début. */
  setDots?(dots: Dot[]): void;
  center(p: Point, zoom?: number): void;
  sight(): Sight;
  look(s: Sight): void;
  /** Le repère le plus proche du centre, dans la fenêtre : la bulle de guidage l'entoure. */
  spot?(): { x: number; y: number } | null;
  /** Un geste est en cours : changer de carte l'interromprait. */
  held?(): boolean;
}
export type MapEvents = { onSelect?: (id: string) => void; /** Bouteilles au même endroit : zoomer ne les sépare pas. */ onStack?: (ids: string[]) => void; onPick?: (p: Point) => void; /** La personne a déplacé la carte ou changé le zoom. */ onMove?: () => void };

/** Groupe touché : s'en approcher, ou donner la liste si elles sont au même endroit. */
export function openGroup(g: Group<Marker>, view: Pick<MapView, 'sight' | 'look'>, ev: MapEvents): void {
  if (stacked(g) && ev.onStack) return ev.onStack(g.items.map((m) => m.id));
  view.look({ p: g, km: opening(g, view.sight().km) });
}

/** Petit côté d'une carte, dont dépend la taille de ses repères. */
export const sideOf = (el: HTMLElement): number => Math.min(el.clientWidth, el.clientHeight) || 400;

/** Images de la carte, chargées une seule fois. */
const pictures = new Map<string, HTMLImageElement>();
/** Image donnée par l'app, qui n'a pas de réseau pour la chercher. */
export const givePicture = (src: string, img: HTMLImageElement): void => { pictures.set(src, img); };
function picture(src: string, ready: () => void): HTMLImageElement | null {
  let img = pictures.get(src);
  if (!img) { img = new Image(); img.src = src; pictures.set(src, img); }
  if (!img.complete) img.addEventListener('load', ready, { once: true });
  return img.complete && img.naturalWidth ? img : null;
}

const clampLat = (lat: number) => Math.max(-83, Math.min(83, lat));
const mercY = (lat: number) => merc(clampLat(lat));
const TOP = mercY(80), BOTTOM = mercY(-58);
const unmerc = (x: number, y: number): Point => ({ lon: wrapLon(x * 360 - 180), lat: (360 / Math.PI) * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - 90 });

/** Boutons posés sur une carte, les mêmes dans tous les affichages : signe, nom lu à voix haute, action. */
export function controls(list: [string, string, () => void][]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'zoom';
  for (const [sign, name, act] of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = sign; b.title = name; b.setAttribute('aria-label', name);
    b.onclick = act;
    box.append(b);
  }
  return box;
}

/** Carte du monde dessinée par le site, sans aucun service extérieur. Elle suffit pour voir où aller, pas pour suivre une rue. */
export class CoastMap implements MapView {
  el = document.createElement('div');
  private canvas = document.createElement('canvas');
  /** Fond déjà dessiné, plus large que l'écran : un geste le fait glisser, et il n'est refait qu'à l'arrêt ou quand il ne couvre plus la carte. */
  private ground: { canvas: HTMLCanvasElement; sheet: Sheet; stale: boolean } | null = null;
  private pause = 0;
  /** Dernier mouvement, et dernier fond dessiné. */
  private moving = 0;
  private late = 0;
  private still: boolean;
  /** Bords cachés par des commandes, en pixels : un endroit demandé se place au milieu de ce qui reste. */
  private pad = { top: 0, bottom: 0 };
  private dark: boolean | null = null;
  private flight = 0;
  private markers: Marker[] = [];
  private broken: Marker[] = [];
  private selected?: string;
  private dots: Dot[] = [];
  private user: Point | null = null;
  private trace: { path: Path2D; dash: boolean; x0: number; x1: number }[] = [];
  private cx = mercX(10);
  private cy = mercY(30);
  private scale = 0;
  private queued = false;
  private fingers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  /** Dernier changement de taille. */
  private sized = 0;
  private ev: MapEvents;
  private grouped = grouper<Marker>();

  /** `still` : image de la page d'accueil. Elle ne bouge pas, pour laisser défiler la page, et chaque appui mène quelque part. */
  constructor(ev: MapEvents = {}, still = false) {
    this.ev = ev; this.still = still;
    this.el.className = 'carte';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', still ? tr('Carte du monde et ses bouteilles.') : tr('Carte du monde. Flèches pour se déplacer, + et - pour zoomer.'));
    this.el.append(this.canvas);
    if (still) this.canvas.addEventListener('click', (e) => this.tap(e.offsetX, e.offsetY));
    else {
      this.canvas.tabIndex = 0;
      this.el.append(controls([['+', tr('Zoomer'), () => { this.zoom(1.8); this.ev.onMove?.(); }], ['−', tr('Dézoomer'), () => { this.zoom(1 / 1.8); this.ev.onMove?.(); }]]));
      this.listen();
    }
    new ResizeObserver(() => { this.sized = performance.now(); this.draw(); }).observe(this.el);
    DARK.addEventListener('change', () => { if (this.el.isConnected) this.draw(); });
  }

  setMarkers(markers: Marker[], selected?: string) { ({ whole: this.markers, broken: this.broken } = apart(markers)); this.selected = selected; this.draw(); }
  setDots(dots: Dot[]) { this.dots = dots; this.draw(); }
  /** Dans l'app : bords couverts, et mode nuit de l'app. */
  setApp(pad: { top: number; bottom: number }, dark: boolean) { this.pad = pad; this.dark = dark; this.draw(); }
  setUser(p: Point | null) { this.user = p; this.draw(); }
  setTrace(lines: TraceLine[]) {
    this.trace = lines.filter((l) => l.points.length > 1).map((l) => {
      const path = new Path2D(), pts = unrolled(l), xs = pts.map((p) => mercX(p.lon));
      pts.forEach((p, i) => (i ? path.lineTo(xs[i], mercY(p.lat)) : path.moveTo(xs[i], mercY(p.lat))));
      return { path, dash: l.estimated, x0: Math.min(...xs), x1: Math.max(...xs) };
    });
    this.draw();
  }
  center(p: Point, zoom = 40) {
    cancelAnimationFrame(this.flight);
    this.cx = mercX(p.lon); this.cy = mercY(p.lat);
    this.scale = Math.max(this.scale, this.min() * Math.min(zoom, 150));
    this.draw();
  }

  sight(): Sight {
    const k = Math.max(this.scale, this.min()), p = unmerc(this.cx, this.cy + (this.pad.top - this.pad.bottom) / 2 / k);
    return { p, km: (this.room() / k) * 40075 * Math.cos((p.lat * Math.PI) / 180) };
  }
  look({ p, km }: Sight) {
    cancelAnimationFrame(this.flight);
    this.scale = Math.max(this.min(), Math.min(this.min() * 4000, (this.room() * 40075 * Math.cos((p.lat * Math.PI) / 180)) / km));
    this.cx = mercX(p.lon); this.cy = mercY(p.lat) - (this.pad.top - this.pad.bottom) / 2 / this.scale;
    this.draw();
  }
  /** Y aller en glissant, en `ms`. Le premier geste arrête le mouvement. */
  fly(to: Sight, ms = 700) {
    const from = this.sight(), t0 = performance.now(), across = (s: Sight) => 40075 * Math.cos((s.p.lat * Math.PI) / 180);
    const x = mercX(from.p.lon), path = flight({ x, y: mercY(from.p.lat), w: from.km / across(from) }, { x: x + wrapLon(to.p.lon - from.p.lon) / 360, y: mercY(to.p.lat), w: to.km / across(to) });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return this.look(to);
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / ms), at = path.at(ease(t)), p = unmerc(at.x, at.y);
      this.look(t === 1 ? to : { p, km: at.w * across({ p, km: 0 }) });
      this.moving = performance.now();
      if (t < 1) this.flight = requestAnimationFrame(step);
    };
    step();
  }
  private room() { return Math.max(80, (this.el.clientHeight || 1) - this.pad.top - this.pad.bottom); }

  /** Le relief d'ensemble et les côtes sont dessinés. */
  ready() { return !!this.ground && !this.ground.stale && groundReady(); }
  held() { return this.fingers.size > 0; }

  /** Au plus loin, le monde habité remplit la carte : l'Antarctique et les pôles restent hors cadre. */
  private min() { return Math.max(this.el.clientWidth, this.el.clientHeight / (BOTTOM - TOP), 1); }
  private zoom(k: number, px = this.el.clientWidth / 2, py = this.el.clientHeight / 2) {
    cancelAnimationFrame(this.flight);
    const before = this.at(px, py);
    this.scale = Math.max(this.min(), Math.min(this.min() * 4000, this.scale * k));
    const after = this.at(px, py);
    this.cx += before.x - after.x; this.cy += before.y - after.y;
    this.draw();
  }
  private at(px: number, py: number) { return { x: this.cx + (px - this.el.clientWidth / 2) / this.scale, y: this.cy + (py - this.el.clientHeight / 2) / this.scale }; }
  /** Position à l'écran, sur la copie du monde la plus proche du centre. */
  private toScreen(p: Point) {
    let x = mercX(p.lon);
    x += Math.round(this.cx - x);
    return { x: (x - this.cx) * this.scale + this.el.clientWidth / 2, y: (mercY(p.lat) - this.cy) * this.scale + this.el.clientHeight / 2 };
  }

  private listen() {
    const c = this.canvas;
    const pos = (e: MouseEvent) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      cancelAnimationFrame(this.flight);
      if (!this.fingers.size) this.moved = 0;
      this.fingers.set(e.pointerId, pos(e));
    });
    c.addEventListener('pointermove', (e) => {
      const old = this.fingers.get(e.pointerId);
      if (!old) return;
      const now = pos(e);
      const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
      this.moved += Math.hypot(now.x - old.x, now.y - old.y);
      if (other) {
        const k = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y));
        this.zoom(k, (now.x + other.x) / 2, (now.y + other.y) / 2);
      } else {
        this.cx -= (now.x - old.x) / this.scale; this.cy -= (now.y - old.y) / this.scale;
      }
      this.fingers.set(e.pointerId, now); this.moving = performance.now();
      this.draw();
      if (this.moved >= 6) this.ev.onMove?.();
    });
    const up = (e: PointerEvent) => {
      const p = this.fingers.get(e.pointerId);
      this.fingers.delete(e.pointerId);
      if (e.type === 'pointerup' && p && !this.fingers.size && this.moved < 6) this.tap(p.x, p.y);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); this.moving = performance.now(); this.zoom(Math.exp(-e.deltaY / 400), p.x, p.y); this.ev.onMove?.(); }, { passive: false });
    c.addEventListener('keydown', (e) => {
      const d = 60 / this.scale;
      const moves: Record<string, () => void> = {
        ArrowLeft: () => (this.cx -= d), ArrowRight: () => (this.cx += d), ArrowUp: () => (this.cy -= d), ArrowDown: () => (this.cy += d),
        '+': () => this.zoom(1.5), '-': () => this.zoom(1 / 1.5),
      };
      if (!moves[e.key]) return;
      e.preventDefault(); cancelAnimationFrame(this.flight); this.moving = performance.now(); moves[e.key](); this.draw(); this.ev.onMove?.();
    });
  }

  spot() {
    const at = this.el.getBoundingClientRect(), far = (s: { x: number; y: number }) => Math.hypot(s.x - at.width * .42, s.y - at.height * .45);
    const all = this.groups(), alone = all.filter((g) => g.items.length === 1);
    const s = (alone.length ? alone : all).map((g) => this.toScreen(g)).sort((a, b) => far(a) - far(b))[0];
    // La pointe du repère est sur le lieu : on entoure sa tête.
    return s ? { x: at.left + s.x, y: at.top + s.y - (alone.length ? 20 : 0) } : null;
  }
  private groups() { return this.grouped(this.markers, this.scale, this.selected); }

  private tap(x: number, y: number) {
    const size = pinSize(this.scale, sideOf(this.el));
    const small = this.broken.map((m) => { const s = this.toScreen(m), d = Math.hypot(s.x - x, s.y - y); return { m, d }; }).filter((q) => q.d <= TOUCH / 2).sort((a, b) => a.d - b.d)[0];
    const near = this.groups().map((g) => {
      const s = this.toScreen(g), many = g.items.length > 1, k = g.items[0].id === this.selected ? 1.4 : 1;
      const w = Math.max(TOUCH, many ? size.group : size.width * k), h = Math.max(TOUCH, many ? size.group : size.height * k);
      const dx = Math.abs(s.x - x), dy = Math.abs(s.y - (many ? 0 : (size.height * k) / 2) - y);
      return { g, hit: dx <= w / 2 && dy <= h / 2, d: Math.hypot(dx, dy) };
    }).filter((q) => q.hit).sort((a, b) => a.d - b.d)[0];
    if (near && near.g.items.length > 1) { openGroup(near.g, this, this.ev); this.ev.onMove?.(); }
    else if (near && this.ev.onSelect) this.ev.onSelect(near.g.items[0].id);
    else if (small && this.ev.onSelect) this.ev.onSelect(small.m.id);
    else if (this.ev.onPick) { const p = this.at(x, y); this.ev.onPick(unmerc(p.x, p.y)); }
  }

  private draw() {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => { this.queued = false; this.render(); });
  }

  /** Fond à poser sous les bouteilles, refait s'il le faut. */
  private under(w: number, h: number, dpr: number, night: boolean) {
    const old = this.ground, b = old?.sheet, k = b ? this.scale / b.scale : 0, dx = b ? b.cx - this.cx : 0;
    const covers = !!b && Math.abs(dx - Math.round(dx)) * this.scale <= (b.w * k - w) / 2 + 1 && Math.abs(b.cy - this.cy) * this.scale <= (b.h * k - h) / 2 + 1;
    const same = !!old && !old.stale && k === 1 && b!.night === night && b!.light === this.still;
    if (old && same && covers) return old;
    // Pendant un geste, l'ancien fond suffit tant qu'il couvre la carte sans trop s'étirer. Sinon il est refait, mais pas à chaque image.
    const now = performance.now(), fits = covers && k < 2.2 && b!.night === night;
    if (old && (fits || now - this.late < 160) && (this.fingers.size || now - this.moving < 160)) {
      clearTimeout(this.pause);
      this.pause = window.setTimeout(() => this.draw(), 170);
      return old;
    }
    // La carte change de largeur à côté de la feuille : l'ancien fond reste jusqu'à la fin du mouvement.
    if (old && b!.night === night && now - this.sized < 160) {
      clearTimeout(this.pause);
      this.pause = window.setTimeout(() => this.draw(), 170);
      return old;
    }
    // Marge autour de l'écran, et netteté réduite pour un très grand écran : un canevas trop grand reste vide sur iPhone.
    const m = this.still ? 1 : 1.36, sharp = Math.min(dpr, Math.sqrt(12e6 / (w * h * m * m)));
    const next = { canvas: old?.canvas ?? document.createElement('canvas'), stale: false, sheet: { w: w + 2 * Math.ceil((w * (m - 1)) / 2), h: h + 2 * Math.ceil((h * (m - 1)) / 2), dpr: sharp, cx: this.cx, cy: this.cy, scale: this.scale, night, side: Math.min(w, h), light: this.still } };
    this.ground = next;
    drawGround(next.canvas, next.sheet, () => { if (this.ground) this.ground.stale = true; this.draw(); });
    this.late = performance.now();
    return next;
  }

  private render() {
    const w = this.el.clientWidth, hgt = this.el.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!w || !hgt) return;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(hgt * dpr)) { this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(hgt * dpr); }
    this.scale = Math.max(this.scale, this.min());
    this.cx = ((this.cx % 1) + 1) % 1;
    const half = hgt / 2 / this.scale;
    this.cy = Math.max(TOP + half, Math.min(BOTTOM - half, this.cy));
    const g = this.canvas.getContext('2d')!, night = this.dark ?? DARK.matches, ink = INK[night ? 'nuit' : 'jour'];
    const x0 = this.cx - w / 2 / this.scale, x1 = this.cx + w / 2 / this.scale, y0 = this.cy - half;
    const { canvas, sheet: b } = this.under(w, hgt, dpr, night), k = this.scale / b.scale, dx = b.cx - this.cx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = ink.sea; g.fillRect(0, 0, w, hgt);
    // Au pixel près : les noms restent nets.
    const snap = (v: number) => Math.round(v * dpr) / dpr;
    g.drawImage(canvas, snap(w / 2 + (dx - Math.round(dx)) * this.scale - (b.w * k) / 2), snap(hgt / 2 + (b.cy - this.cy) * this.scale - (b.h * k) / 2), b.w * k, b.h * k);
    if (Math.min(w, hgt) > 260) drawShade(g, w, hgt, night);
    // Trait blanc bordé de nuit : lisible sur la mer comme sur la terre.
    for (const [color, width] of [[NUIT, 6], ['#fff', 3]] as const) {
      g.strokeStyle = color; g.lineWidth = width / this.scale;
      for (const t of this.trace) for (const world of [-2, -1, 0, 1, 2]) {
        if (t.x0 + world > x1 || t.x1 + world < x0) continue;
        const k = this.scale * dpr;
        g.setTransform(k, 0, 0, k, (world - x0) * k, -y0 * k);
        g.setLineDash(t.dash ? [10 / this.scale, 8 / this.scale] : []);
        g.stroke(t.path);
      }
    }
    g.setLineDash([]);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Les ouvertes par-dessus : elles sont plus rares.
    for (const open of [false, true]) {
      g.beginPath();
      for (const p of this.dots) if (p.opened === open) { const s = this.toScreen(p); if (s.x > -6 && s.x < w + 6 && s.y > -6 && s.y < hgt + 6) { g.moveTo(s.x + 4.5, s.y); g.arc(s.x, s.y, 4.5, 0, 7); } }
      g.fillStyle = open ? TEINTE.ouverte : TEINTE.jetee; g.strokeStyle = NUIT; g.lineWidth = 2; g.stroke(); g.fill();
    }
    if (this.user) {
      const s = this.toScreen(this.user);
      g.beginPath(); g.arc(s.x, s.y, 7, 0, 7); g.fillStyle = NUIT; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    }
    const size = pinSize(this.scale, sideOf(this.el)), side = brokenSize(this.scale, sideOf(this.el)), glass = this.broken.length ? picture(DONE_URL, () => this.draw()) : null;
    for (const m of glass ? this.broken : []) {
      const s = this.toScreen(m), d = m.id === this.selected ? Math.max(28, side * 1.4) : side;
      if (s.x > -d && s.x < w + d && s.y > -d && s.y < hgt + d) this.stamp(g, glass!, s.x, s.y - d / 2, d, d, night);
    }
    for (const { items, ...p } of [...this.groups()].sort((a, b) => Number(a.items[0].id === this.selected) - Number(b.items[0].id === this.selected))) {
      const s = this.toScreen(p), m = items[0], on = m.id === this.selected;
      if (s.x < -200 || s.x > w + 200 || s.y < -200 || s.y > hgt + 200) { if (!m.radius) continue; }
      if (items.length > 1) {
        g.beginPath(); g.arc(s.x, s.y, size.group / 2, 0, 7); g.fillStyle = NUIT; g.fill(); g.strokeStyle = ink.halo; g.lineWidth = 2.6; g.stroke();
        g.fillStyle = JAUNE; g.font = `700 ${groupFont(items.length, size.group)}px "Alegreya Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(items.length), s.x, s.y + 1);
        continue;
      }
      if (m.radius) {
        const r = (m.radius / (40075 * Math.cos((m.lat * Math.PI) / 180))) * this.scale;
        g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.fillStyle = 'rgba(255,229,154,.28)'; g.fill(); g.strokeStyle = ink.halo; g.lineWidth = 2.2; g.setLineDash([6, 5]); g.stroke(); g.setLineDash([]);
      }
      const k = on ? 1.4 : 1, { width, height } = size, img = picture(PIN_URL, () => this.draw());
      if (img) this.stamp(g, img, s.x, s.y - height * k, width * k, height * k, night);
    }
  }
  /** Repère et son liseré clair, centré sur `x`. */
  private stamp(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, night: boolean) {
    const { canvas, pad } = rimmed(img, night, Math.round(w)), m = pad * w;
    g.drawImage(canvas, x - w / 2 - m, y - m, w + 2 * m, h + 2 * m);
  }

}
