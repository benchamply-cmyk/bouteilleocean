// Les deux animations de l'écriture : la feuille qui se roule dans la bouteille, puis la bouteille lancée à l'eau.
import { BOTTLE, POSE_RATIO, poseHeight, SCROLL, SCROLL_AT, SCROLL_LEAN, slide, THROW_MS, throwAt } from '../../core/affiche.ts';
import { h } from './dom.ts';
import { tr } from '../../core/langue.ts';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const smooth = (p: number) => p * p * (3 - 2 * p), fall = (p: number) => p * p;

/** Joue `step` de 0 à 1. S'arrête aussitôt si la scène a quitté la page ou si la personne l'a passée. */
function play(stage: HTMLElement, ms: number, step: (p: number) => void): Promise<void> {
  return new Promise((done) => {
    let start = 0;
    const next = (t: number) => {
      start ||= t;
      const p = !stage.isConnected || stage.dataset.skip ? 1 : Math.min(1, (t - start) / ms);
      step(p);
      if (p < 1) requestAnimationFrame(next); else done();
    };
    requestAnimationFrame(next);
  });
}

/** Scène posée sur la page, sous l'en-tête et au-dessus de la barre d'onglets. Un appui passe la suite. */
function stageOn(page: HTMLElement, photo: 'houle' | 'soir'): { stage: HTMLElement; w: number; h: number } {
  const stage = h('div.voyage', { 'aria-hidden': 'true', onclick: () => { stage.dataset.skip = '1'; } });
  // L'en-tête défile avec la page : la scène commence sous ce qu'on en voit encore.
  stage.style.top = `${Math.max(0, document.querySelector('.haut')?.getBoundingClientRect().bottom ?? 0)}px`;
  page.append(stage);
  stage.append(h(`div.fond-voyage.${photo}`));
  return { stage, w: stage.clientWidth, h: stage.clientHeight };
}
/** Place un dessin par son centre. */
const put = (el: HTMLElement, x: number, y: number, turn = 0, scale = 1) => { el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`; };
const sprite = (name: string, width: number, height: number) => { const el = h('div.piece', {}, h('img', { src: `/images/${name}.webp`, alt: '' })); el.style.width = `${width}px`; el.style.height = `${height}px`; return el; };

/** Roule `sheet`, la glisse dans la bouteille, la bouche, puis `settle` montre la suite et rend l'endroit où la bouteille se pose. */
export async function rollUp(page: HTMLElement, sheet: HTMLElement, settle: () => HTMLElement): Promise<void> {
  if (calm()) { settle(); return; }
  // Bouton touché tout en bas : la feuille revient à l'écran avant de se rouler.
  if (sheet.getBoundingClientRect().bottom < 200) sheet.scrollIntoView({ block: 'center' });
  const { stage, w, h: height } = stageOn(page, 'houle');
  const box = sheet.getBoundingClientRect(), base = stage.getBoundingClientRect();
  const left = box.left - base.left, top = box.top - base.top, from = Math.min(top + box.height, height), head = Math.max(top, 0);
  // Copie de la feuille : des textes simples, à la même place que les champs.
  const copy = h('div.copie', {}, ...[...sheet.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input')].filter((f) => !f.hidden && f.value).map((f) => {
    const at = f.getBoundingClientRect(), t = h(`p.${[...f.classList].join('.') || 'corps'}`, {}, f.value);
    t.style.cssText = `position:absolute;left:${at.left - box.left}px;top:${at.top - box.top}px;width:${at.width}px`;
    return t;
  }));
  copy.classList.add(...sheet.classList);
  copy.style.cssText = `left:${left}px;top:${top}px;width:${box.width}px;height:${box.height}px`;
  const edge = h('div.bourrelet');
  edge.style.cssText = `left:${left}px;width:${box.width}px`;
  stage.append(copy, edge);
  let y = from, thick = 15;
  await play(stage, 1250, (q) => {
    const p = smooth(q);
    y = mix(from, head + (from - head) * 0.25, p); thick = mix(15, 44, Math.sqrt(p));
    copy.style.clipPath = `inset(0 0 ${Math.max(0, top + box.height - y)}px)`;
    edge.style.height = `${thick}px`; edge.style.top = `${y - thick / 2}px`;
  });
  copy.remove(); edge.remove();

  const k = Math.min(1.25, (height * 0.62) / BOTTLE.height), size = [BOTTLE.width * k, BOTTLE.height * k] as const, cx = w / 2, cy = height - size[1] / 2 - height * 0.05;
  const empty = sprite('vide', ...size), closed = sprite('ouverte', ...size), cork = sprite('bouchon', ...size), roll = sprite('rouleau', SCROLL.width * k, SCROLL.height * k);
  const above = cy - size[1] / 2 - SCROLL.height * k * 0.35;
  stage.append(roll, empty);
  const wide = box.width / (SCROLL.height * k), fat = thick / (SCROLL.width * k);
  await play(stage, 600, (q) => {
    const p = smooth(q);
    put(empty, cx, mix(height + size[1], cy, p));
    roll.style.transform = `translate(${mix(left + box.width / 2, cx, p)}px, ${mix(y, above, p)}px) translate(-50%, -50%) rotate(${mix(90, 0, p) - SCROLL_LEAN}deg) scale(${mix(fat, 1, p)}, ${mix(wide, 1, p)})`;
  });
  await play(stage, 520, (q) => { const s = slide(q); put(roll, cx + s.side * k, mix(above, cy - size[1] / 2 + SCROLL_AT * k, fall(q)), s.turn); });
  put(closed, cx, cy); empty.after(closed); stage.append(cork);
  roll.remove(); empty.remove();
  await play(stage, 280, (q) => put(cork, cx, mix(cy - 90 * k, cy, fall(q))));
  await play(stage, 260, (q) => { const push = 7 * Math.sin(Math.PI * q); put(closed, cx, cy + push); put(cork, cx, cy + push); });

  const place = settle(), at = place.getBoundingClientRect(), now = stage.getBoundingClientRect(), small = at.height / size[1];
  const x1 = at.left - now.left + at.width / 2, y1 = at.top - now.top + at.height / 2;
  place.style.visibility = 'hidden';
  const back = stage.firstElementChild as HTMLElement;
  await play(stage, 620, (q) => {
    const p = smooth(q), x = mix(cx, x1, p), yy = mix(cy, y1, p) - 40 * Math.sin(Math.PI * p), s = mix(1, small, p);
    back.style.opacity = String(1 - p); put(closed, x, yy, 0, s); put(cork, x, yy, 0, s);
  });
  place.style.visibility = '';
  stage.remove();
}

/** Lance la bouteille devant le mot PARTIE, puis la laisse flotter. */
export async function throwAway(page: HTMLElement): Promise<void> {
  if (calm()) return;
  const { stage, w, h: height } = stageOn(page, 'soir'), size = poseHeight(w, height), bottle = sprite('pose', size * POSE_RATIO, size);
  stage.append(h('div.partie', {}, h('span', {}, tr('Par')), h('span', {}, tr('tie'))), bottle);
  await play(stage, THROW_MS, (q) => {
    const p = throwAt(q * THROW_MS, w, height);
    put(bottle, p.x, p.y, p.turn, p.scale);
    const mask = p.wet ? `linear-gradient(#000 ${100 - 26 * p.wet}%, transparent ${120 - 25 * p.wet}%)` : '';
    bottle.style.maskImage = mask; bottle.style.setProperty('-webkit-mask-image', mask);
  });
  // La page suivante montre la même scène : on passe de l'une à l'autre en fondu.
  if (!stage.isConnected) return;
  document.body.append(stage);
  setTimeout(() => { stage.style.opacity = '0'; setTimeout(() => stage.remove(), 400); }, 60);
}
