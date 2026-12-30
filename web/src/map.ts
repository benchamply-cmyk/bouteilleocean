import { JAUNE, NUIT, pinSize, TOUCH } from '../../core/affiche.ts';
import { grouper, opening, stacked, type Group } from '../../core/grappes.ts';
import { parseCoasts, wrapLon, type Point, type Ring } from '../../core/geo.ts';
import { ARRIVE_MS, ARRIVE_WAIT, ease, flight } from '../../core/vol.ts';
import { unrolled, type TraceLine } from '../../core/trace.ts';
import { tr } from '../../core/langue.ts';

/** La personne a demandé moins de mouvement à son appareil. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Mode nuit de l'appareil. */
const DARK = matchMedia('(prefers-color-scheme: dark)');

export type Marker = Point & { id: string; label: string; /** Rayon en km d'une position approximative, 0 si elle est exacte. */ radius: number; /** Déjà trouvée par la personne : repère aux couleurs inversées. */ done?: boolean; };
/** Image du repère, à trois fois sa taille pour les écrans fins. */
export const PIN_URL = '/images/repere.png', DONE_URL = '/images/repere-trouve.png';
export const pinUrl = (m: Marker): string => (m.done ? DONE_URL : PIN_URL);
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
  center(p: Point, zoom?: number): void;
  sight(): Sight;
  look(s: Sight): void;
  /** Va à cet endroit d'un mouvement continu. Absent des cartes de Google, qui ont le leur. */
  glide?(s: Sight): void;
  /** Un geste est en cours : changer de carte l'interromprait. */
  held?(): boolean;
}
export type MapEvents = { onSelect?: (id: string) => void; /** Bouteilles au même endroit : zoomer ne les sépare pas. */ onStack?: (ids: string[]) => void; onPick?: (p: Point) => void; /** La personne a déplacé la carte ou changé le zoom. */ onMove?: () => void };

/** Groupe touché : s'en approcher, ou donner la liste si elles sont au même endroit. */
export function openGroup(g: Group<Marker>, view: Pick<MapView, 'sight' | 'look'>, ev: MapEvents): void {
  if (stacked(g) && ev.onStack) return ev.onStack(g.items.map((m) => m.id));
  view.look({ p: g, km: opening(g, view.sight().km) });
}

let coasts: Promise<Ring[]> | null = null;
const loadCoasts = (): Promise<Ring[]> => (coasts ??= fetch('/cotes.txt').then((r) => r.text()).then(parseCoasts));

/** Petit côté d'une carte, dont dépend la taille de ses repères. */
export const sideOf = (el: HTMLElement): number => Math.min(el.clientWidth, el.clientHeight) || 400;

/** Images de la carte, chargées une seule fois. */
const pictures = new Map<string, HTMLImageElement>();
function picture(src: string, ready: () => void): HTMLImageElement | null {
  let img = pictures.get(src);
  if (!img) { img = new Image(); img.src = src; pictures.set(src, img); }
  if (!img.complete) img.addEventListener('load', ready, { once: true });
  return img.complete && img.naturalWidth ? img : null;
}

const clampLat = (lat: number) => Math.max(-83, Math.min(83, lat));
const mercY = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (clampLat(lat) * Math.PI) / 360)) / (2 * Math.PI);
const TOP = mercY(80), BOTTOM = mercY(-58);
const mercX = (lon: number) => (lon + 180) / 360;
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
  private shapes: { x: number; y: number; w: number; h: number; path: Path2D }[] = [];
  private markers: Marker[] = [];
  private selected?: string;
  private user: Point | null = null;
  private trace: { path: Path2D; dash: boolean; x0: number; x1: number }[] = [];
  private cx = mercX(10);
  private cy = mercY(30);
  private scale = 0;
  private queued = false;
  private fingers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  /** Numéro du mouvement en cours : le changer l'arrête. */
  private flying = 0;
  private ev: MapEvents;
  private grouped = grouper<Marker>();

  /** `still` : image de la page d'accueil. Elle ne bouge pas, pour laisser défiler la page, et chaque appui mène quelque part. */
  constructor(ev: MapEvents = {}, still = false) {
    this.ev = ev;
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
    new ResizeObserver(() => this.draw()).observe(this.el);
    DARK.addEventListener('change', () => { if (this.el.isConnected) this.draw(); });
    void loadCoasts().then((rings) => {
      this.shapes = rings.map((r) => {
        const path = new Path2D();
        r.pts.forEach(([lon, lat], i) => (i ? path.lineTo(mercX(lon), mercY(lat)) : path.moveTo(mercX(lon), mercY(lat))));
        path.closePath();
        const x = mercX(r.minLon), y = mercY(r.maxLat);
        return { x, y, w: mercX(r.maxLon) - x, h: mercY(r.minLat) - y, path };
      });
      this.draw();
    });
  }

  setMarkers(markers: Marker[], selected?: string) { this.markers = markers; this.selected = selected; this.draw(); }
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
    this.flying++;
    this.cx = mercX(p.lon); this.cy = mercY(p.lat);
    this.scale = Math.max(this.scale, this.min() * Math.min(zoom, 150));
    this.draw();
  }

  sight(): Sight {
    const p = unmerc(this.cx, this.cy);
    return { p, km: ((this.el.clientHeight || 1) / Math.max(this.scale, this.min())) * 40075 * Math.cos((p.lat * Math.PI) / 180) };
  }
  look({ p, km }: Sight) {
    this.flying++;
    this.cx = mercX(p.lon); this.cy = mercY(p.lat);
    this.scale = Math.max(this.min(), Math.min(this.min() * 4000, (this.el.clientHeight * 40075 * Math.cos((p.lat * Math.PI) / 180)) / km));
    this.draw();
  }

  /** Quitte la vue en cours et descend sur l'endroit. Le premier geste arrête tout et garde la main. */
  glide(s: Sight) {
    if (calm() || document.hidden) return this.look(s);
    const from = { x: this.cx, y: this.cy, w: 1 / Math.max(this.scale, this.min()) };
    this.look(s);
    const end = { x: this.cx + Math.round(from.x - this.cx), y: this.cy, w: 1 / this.scale }, path = flight(from, end), mine = ++this.flying;
    const put = (p: number) => { const f = path.at(p); this.cx = f.x; this.cy = f.y; this.scale = 1 / f.w; this.draw(); };
    put(0);
    let start = 0;
    const next = (t: number) => {
      if (mine !== this.flying) return;
      start ||= t + ARRIVE_WAIT;
      const p = Math.min(1, Math.max(0, (t - start) / ARRIVE_MS));
      put(ease(p));
      if (p < 1 && this.el.isConnected) requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }

  held() { return this.fingers.size > 0; }

  /** Au plus loin, le monde habité remplit la carte : l'Antarctique et les pôles restent hors cadre. */
  private min() { return Math.max(this.el.clientWidth, this.el.clientHeight / (BOTTOM - TOP), 1); }
  private zoom(k: number, px = this.el.clientWidth / 2, py = this.el.clientHeight / 2) {
    this.flying++;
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
      this.flying++;
      c.setPointerCapture(e.pointerId);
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
      this.fingers.set(e.pointerId, now);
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
    c.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); this.zoom(Math.exp(-e.deltaY / 400), p.x, p.y); this.ev.onMove?.(); }, { passive: false });
    c.addEventListener('keydown', (e) => {
      this.flying++;
      const d = 60 / this.scale;
      const moves: Record<string, () => void> = {
        ArrowLeft: () => (this.cx -= d), ArrowRight: () => (this.cx += d), ArrowUp: () => (this.cy -= d), ArrowDown: () => (this.cy += d),
        '+': () => this.zoom(1.5), '-': () => this.zoom(1 / 1.5),
      };
      if (!moves[e.key]) return;
      e.preventDefault(); moves[e.key](); this.draw(); this.ev.onMove?.();
    });
  }

  private groups() { return this.grouped(this.markers, this.scale, this.selected); }

  private tap(x: number, y: number) {
    const size = pinSize(this.scale, sideOf(this.el));
    const near = this.groups().map((g) => {
      const s = this.toScreen(g), many = g.items.length > 1, k = g.items[0].id === this.selected ? 1.4 : 1;
      const w = Math.max(TOUCH, many ? size.group : size.width * k), h = Math.max(TOUCH, many ? size.group : size.height * k);
      const dx = Math.abs(s.x - x), dy = Math.abs(s.y - (many ? 0 : (size.height * k) / 2) - y);
      return { g, hit: dx <= w / 2 && dy <= h / 2, d: Math.hypot(dx, dy) };
    }).filter((q) => q.hit).sort((a, b) => a.d - b.d)[0];
    if (near && near.g.items.length > 1) { openGroup(near.g, this, this.ev); this.ev.onMove?.(); }
    else if (near && this.ev.onSelect) this.ev.onSelect(near.g.items[0].id);
    else if (this.ev.onPick) { const p = this.at(x, y); this.ev.onPick(unmerc(p.x, p.y)); }
  }

  private draw() {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => { this.queued = false; this.render(); });
  }

  private render() {
    const w = this.el.clientWidth, hgt = this.el.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!w || !hgt) return;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(hgt * dpr)) { this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(hgt * dpr); }
    this.scale = Math.max(this.scale, this.min());
    this.cx = ((this.cx % 1) + 1) % 1;
    const half = hgt / 2 / this.scale;
    this.cy = Math.max(TOP + half, Math.min(BOTTOM - half, this.cy));
    const g = this.canvas.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    // La mer est une vraie photo, immobile : la terre glisse dessus. La nuit, un aplat, aux couleurs de la carte de l'app.
    g.fillStyle = DARK.matches ? '#042230' : '#0E3B4C';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const sea = DARK.matches ? null : picture('/images/mer.webp', () => this.draw());
    if (sea) { const k = Math.max(this.canvas.width / sea.naturalWidth, this.canvas.height / sea.naturalHeight); g.drawImage(sea, (this.canvas.width - sea.naturalWidth * k) / 2, (this.canvas.height - sea.naturalHeight * k) / 2, sea.naturalWidth * k, sea.naturalHeight * k); }
    const x0 = this.cx - w / 2 / this.scale, x1 = this.cx + w / 2 / this.scale, y0 = this.cy - half, y1 = this.cy + half;
    g.fillStyle = DARK.matches ? '#0F4154' : JAUNE; g.strokeStyle = DARK.matches ? '#3F7F96' : NUIT; g.lineJoin = 'round';
    for (const world of [-1, 0, 1]) {
      const k = this.scale * dpr;
      g.setTransform(k, 0, 0, k, (world - x0) * k, -y0 * k);
      g.lineWidth = 2.4 / this.scale;
      for (const s of this.shapes) {
        if (s.x + world > x1 || s.x + s.w + world < x0 || s.y > y1 || s.y + s.h < y0) continue;
        g.fill(s.path); g.stroke(s.path);
      }
    }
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
    if (this.user) {
      const s = this.toScreen(this.user);
      g.beginPath(); g.arc(s.x, s.y, 7, 0, 7); g.fillStyle = NUIT; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    }
    const size = pinSize(this.scale, sideOf(this.el));
    for (const { items, ...p } of [...this.groups()].sort((a, b) => Number(a.items[0].id === this.selected) - Number(b.items[0].id === this.selected))) {
      const s = this.toScreen(p), m = items[0], on = m.id === this.selected;
      if (s.x < -200 || s.x > w + 200 || s.y < -200 || s.y > hgt + 200) { if (!m.radius) continue; }
      if (items.length > 1) {
        g.beginPath(); g.arc(s.x, s.y, size.group / 2, 0, 7); g.fillStyle = NUIT; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
        g.fillStyle = JAUNE; g.font = `700 ${groupFont(items.length, size.group)}px Archivo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(items.length), s.x, s.y + 1);
        continue;
      }
      if (m.radius) {
        const r = (m.radius / (40075 * Math.cos((m.lat * Math.PI) / 180))) * this.scale;
        g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.fillStyle = 'rgba(6,58,79,.3)'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
      }
      const k = on ? 1.4 : 1, { width, height } = size, img = picture(pinUrl(m), () => this.draw());
      if (img) g.drawImage(img, s.x - (width * k) / 2, s.y - height * k, width * k, height * k);
    }
  }

}
