/** Bulles de guidage du site : jaune vif, une seule à la fois. La page derrière est floue, sauf la section expliquée. */
import { ALL_TIPS, tipRank, TIPS, type Tip } from '../../core/bulles.ts';
import { tr } from '../../core/langue.ts';
import { h } from './dom.ts';

const KEY = 'bulles';
/** Bulles déjà vues. Stockage refusé : elles comptent toutes comme vues, plutôt que de revenir à chaque page. */
const seen = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return ALL_TIPS; } };
const keep = (list: string[]) => { try { localStorage.setItem(KEY, JSON.stringify([...new Set(list)])); } catch { /* rien à garder */ } };
/** « Comment ça marche » les remontre toutes. */
export const resetTips = (): void => { try { localStorage.removeItem(KEY); } catch { /* rien à oublier */ } };

let shut: (() => void) | null = null;
export const closeTip = (): void => shut?.();

type Box = { x: number; y: number; w: number; h: number; r: number };
const GAP = 24, EDGE = 12;
/** Bas de la place libre : la barre d'onglets du téléphone couvre la fin de la fenêtre. */
const floor = () => { const nav = document.querySelector('.haut nav'); return nav && getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight; };
/** Contour d'un rectangle à coins ronds, pour découper la section dans le flou. */
const outline = ({ x, y, w, h: t, r }: Box) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${t - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - t}a${r} ${r} 0 0 1 ${r} ${-r}z`;

/** Partie visible d'une section. La feuille recouvre le bord de la carte : ce bord ne compte pas. */
function boxOf(el: HTMLElement): Box | null {
  const b = el.getBoundingClientRect(), map = el.matches('.fond'), over = map ? el.nextElementSibling?.getBoundingClientRect() : null;
  const pad = map || el.matches('.panneau, .page') ? 0 : 10;
  const left = Math.max(0, b.left - pad), top = Math.max(0, b.top - pad);
  let right = Math.min(document.documentElement.clientWidth, b.right + pad), bottom = Math.min(floor(), b.bottom + pad);
  if (over && over.left > left) right = Math.min(right, over.left); else if (over) bottom = Math.min(bottom, over.top);
  return right - left < 40 || bottom - top < 40 ? null : { x: left, y: top, w: right - left, h: bottom - top, r: map ? 0 : 20 };
}

/** Montre la bulle : elle désigne la première section de `targets`. `spot` : repère précis à entourer, dans la fenêtre. */
export function tip(name: Tip, targets: HTMLElement[], spot: () => { x: number; y: number } | null = () => null): void {
  shut?.();
  if (seen().includes(name)) return;
  const [title, text] = TIPS[name], before = document.activeElement as HTMLElement | null;
  const done = () => { keep([...seen(), name]); shut?.(); };
  const ok = h('button.compris', { type: 'button', onclick: done }, tr('Compris'));
  const bubble = h('div.bulle', { role: 'dialog', 'aria-label': title }, h('i', { 'aria-hidden': 'true' }), h('strong', {}, title), h('p', {}, text),
    h('div', {}, h('button.passer', { type: 'button', onclick: () => { keep(ALL_TIPS); shut?.(); } }, tr('Passer')), h('span', {}, tr`${tipRank(name, seen())} sur ${ALL_TIPS.length}`), ok));
  const blur = h('div.bulle-flou', { 'aria-hidden': 'true' }), rings = targets.map(() => h('div.bulle-cadre', { 'aria-hidden': 'true' })), round = h('div.bulle-rond', { 'aria-hidden': 'true', hidden: true });
  const all = h('div.guidage', {}, blur, ...rings, round, bubble), arrow = bubble.firstElementChild as HTMLElement;

  const place = () => {
    if (!targets[0].isConnected) return shut?.();
    const W = document.documentElement.clientWidth, H = floor(), full = innerHeight, boxes = targets.map(boxOf), main = boxes[0] ?? boxes.find(Boolean);
    if (!main) return;
    blur.style.clipPath = `path(evenodd, "M-1 -1h${W + 2}v${full + 2}h${-W - 2}z${boxes.map((b) => (b ? outline(b) : '')).join('')}")`;
    rings.forEach((ring, i) => { const b = boxes[i]; ring.hidden = !b; if (b) ring.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border-radius:${b.r}px`; });
    const p = spot(), w = bubble.offsetWidth, t = bubble.offsetHeight;
    const pin = p && p.x > main.x + 30 && p.x < main.x + main.w - 30 && p.y > main.y + 40 && p.y < main.y + main.h - 30 ? p : null;
    round.hidden = !pin;
    if (pin) round.style.translate = `${pin.x}px ${pin.y}px`;
    // Ce que la flèche désigne : le repère, sinon la section.
    const at = pin ? { x: pin.x - 38, y: pin.y - 38, w: 76, h: 76 } : main, whole = !pin && main.r === 0;
    const fit = (v: number, size: number, max: number) => Math.max(EDGE, Math.min(max - size - EDGE, v));
    const sides = {
      gauche: at.x - w - GAP >= EDGE, droite: at.x + at.w + GAP + w <= W - EDGE,
      haut: at.y - t - GAP >= EDGE, bas: at.y + at.h + GAP + t <= H - EDGE,
    };
    const side = whole ? 'dans' : (['gauche', 'haut', 'droite', 'bas'] as const).find((s) => sides[s]) ?? 'dans';
    const middle = pin ? pin.y - t / 2 : at.y + 30, x = side === 'gauche' ? at.x - w - GAP : side === 'droite' ? at.x + at.w + GAP : fit(at.x + Math.min(at.w / 2, 260) - w / 2, w, W);
    const y = side === 'haut' ? at.y - t - GAP : side === 'bas' ? at.y + at.h + GAP : side === 'dans' ? (whole ? main.y + (main.h - t) / 2 : H - t - EDGE) : fit(middle, t, H);
    bubble.dataset.cote = side;
    bubble.style.left = `${x}px`; bubble.style.top = `${fit(y, t, H)}px`;
    arrow.style.cssText = side === 'gauche' || side === 'droite' ? `top:${Math.max(20, Math.min(t - 56, (pin ? pin.y : at.y + 60) - fit(middle, t, H) - 18))}px` : `left:${Math.max(20, Math.min(w - 56, at.x + Math.min(at.w / 2, 260) - x - 18))}px`;
  };
  const gone = new AbortController(), size = new ResizeObserver(place);
  shut = () => { shut = null; gone.abort(); size.disconnect(); const back = all.contains(document.activeElement); all.remove(); if (back && before?.isConnected) before.focus({ preventScroll: true }); };
  addEventListener('scroll', place, { passive: true, capture: true, signal: gone.signal });
  addEventListener('resize', place, { signal: gone.signal });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') done(); }, { signal: gone.signal });
  // Se servir de la section suffit : la bulle a fait son travail.
  document.addEventListener('pointerdown', (e) => { if (!all.contains(e.target as Node)) done(); }, { capture: true, signal: gone.signal });
  document.addEventListener('input', (e) => { if (!all.contains(e.target as Node)) done(); }, { signal: gone.signal });
  // La feuille change de largeur quand la place passe d'une section à l'autre : le cadre la suit.
  for (const el of targets) { size.observe(el); if (el.parentElement) size.observe(el.parentElement); }
  document.body.append(all);
  // Les sections glissent encore : le cadre suit jusqu'à ce qu'elles soient en place.
  const until = performance.now() + 700, follow = () => { if (gone.signal.aborted) return; place(); if (performance.now() < until) requestAnimationFrame(follow); };
  follow();
  ok.focus({ preventScroll: true });
}
