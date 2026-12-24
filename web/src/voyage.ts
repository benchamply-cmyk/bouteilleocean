// Les deux animations de l'écriture : la feuille qui se roule dans la bouteille, puis la bouteille lancée à l'eau.
import { BOTTLE, bottleSvg, corkSvg, DROPS, dropAt, foamSvg, openSeaSvg, SCROLL, SCROLL_AT, scrollSvg, skySvg, swellSvg, THROW, THROW_MS, throwAt, WAVE_SLIDE } from '../../core/bouteille.ts';
import { art, h } from './dom.ts';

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
function stageOn(page: HTMLElement, background: (w: number, h: number) => string): { stage: HTMLElement; w: number; h: number } {
  const stage = h('div.voyage', { 'aria-hidden': 'true', onclick: () => { stage.dataset.skip = '1'; } });
  // L'en-tête défile avec la page : la scène commence sous ce qu'on en voit encore.
  stage.style.top = `${Math.max(0, document.querySelector('.haut')?.getBoundingClientRect().bottom ?? 0)}px`;
  page.append(stage);
  const w = stage.clientWidth, height = stage.clientHeight;
  stage.append(art('div.fond-voyage', background(w, height)));
  return { stage, w, h: height };
}
/** Place un dessin par son centre. */
const put = (el: HTMLElement, x: number, y: number, turn = 0, scale = 1) => { el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`; };
const sprite = (svg: string, width: number, height: number) => { const el = art('div.piece', svg); el.style.width = `${width}px`; el.style.height = `${height}px`; return el; };

/** Roule `sheet`, la glisse dans la bouteille, la bouche, puis `settle` montre la suite et rend l'endroit où la bouteille se pose. */
export async function rollUp(page: HTMLElement, sheet: HTMLElement, settle: () => HTMLElement): Promise<void> {
  if (calm()) { settle(); return; }
  const { stage, w, h: height } = stageOn(page, openSeaSvg);
  const box = sheet.getBoundingClientRect(), base = stage.getBoundingClientRect();
  const left = box.left - base.left, top = box.top - base.top, from = Math.min(top + box.height, height), head = Math.max(top, 0);
  // Copie de la feuille : des textes simples, à la même place que les champs.
  const copy = h('div.papier.feuille.copie', {}, ...[...sheet.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input')].filter((f) => !f.hidden && f.value).map((f) => {
    const at = f.getBoundingClientRect(), t = h(`p.${f.className || 'corps'}`, {}, f.value);
    t.style.cssText = `position:absolute;left:${at.left - box.left}px;top:${at.top - box.top}px;width:${at.width}px`;
    return t;
  }));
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
  const empty = sprite(bottleSvg({ cork: false, full: false }), ...size), closed = sprite(bottleSvg({ cork: false }), ...size), cork = sprite(corkSvg(), ...size), roll = sprite(scrollSvg(), SCROLL.width * k, SCROLL.height * k);
  const above = cy - size[1] / 2 - SCROLL.height * k * 0.35;
  stage.append(empty, roll);
  const wide = box.width / (SCROLL.height * k), fat = thick / (SCROLL.width * k);
  await play(stage, 600, (q) => {
    const p = smooth(q);
    put(empty, cx, mix(height + size[1], cy, p));
    roll.style.transform = `translate(${mix(left + box.width / 2, cx, p)}px, ${mix(y, above, p)}px) translate(-50%, -50%) rotate(${mix(90, 0, p)}deg) scale(${mix(fat, 1, p)}, ${mix(wide, 1, p)})`;
  });
  await play(stage, 520, (q) => put(roll, cx, mix(above, cy - size[1] / 2 + SCROLL_AT * k, fall(q))));
  roll.remove(); empty.replaceWith(closed); stage.append(cork);
  put(closed, cx, cy);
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

/** Lance la bouteille à l'eau, jusqu'à l'horizon. */
export async function throwAway(page: HTMLElement): Promise<void> {
  if (calm()) return;
  const { stage, w, h: height } = stageOn(page, skySvg);
  const bottle = sprite(bottleSvg(), BOTTLE.width, BOTTLE.height), foam = sprite(foamSvg(), 170, 30), swell = art('div.houle', swellSvg(w, height)), air = h('div.air', {}, bottle);
  const drops = DROPS.map(({ dx, r }) => { const el = h('div.goutte'); el.style.width = el.style.height = `${2 * r}px`; el.hidden = true; return { el, dx }; });
  foam.hidden = true;
  stage.append(air, foam, ...drops.map((d) => d.el), swell);
  await play(stage, THROW_MS, (q) => {
    const t = q * THROW_MS, p = throwAt(t, w, height), wet = t >= THROW.fly && p.splash < 1;
    put(bottle, p.x, p.y, p.turn, p.scale);
    air.style.clipPath = p.water === null ? '' : `inset(0 0 ${Math.max(0, height - p.water)}px)`;
    foam.hidden = p.water === null;
    if (p.water !== null) put(foam, p.x, p.water, 0, p.scale);
    for (const { el, dx } of drops) { el.hidden = !wet; if (wet) { const d = dropAt(dx, p.splash, w, height); put(el, d.x, d.y, 0, d.k); } }
    swell.style.transform = `translateX(${-WAVE_SLIDE * ((q * 1.5) % 1)}px)`;
  });
  stage.remove();
}
