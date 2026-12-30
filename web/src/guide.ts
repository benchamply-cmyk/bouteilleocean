// « Guidez-moi », sur le site : carte des environs qui marche sans réseau, tracé de la marche, et ce que l'auteur en voit.
import { bearing, distanceKm, frame, windOf, type Point } from '../../core/geo.ts';
import { addStep, COLORS, CREDIT, fit, GUIDE, GUIDE_R, GUIDE_SHOWS, inside, labels, layers, lengthKm, local, nearby, trailPath, type PlanData, type SharedTrail, type Trail, type View } from '../../core/plan.ts';
import { metres, ZONE_M } from '../../core/recap.ts';
import { LOCALE, tr } from '../../core/langue.ts';
import type { Guide, MyBottle, Opened, PublicBottle } from '../../core/types.ts';
import { api } from './api.ts';
import { day, fill, h } from './dom.ts';
import { chooseMap } from './fond.ts';
import type { Fix } from './position.ts';

const load = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T; } catch { return null; } };
/** La mémoire du navigateur peut être pleine ou refusée : la page marche quand même, le temps de la visite. */
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* pas gardé */ } };
const away = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} km`);

export const trailOf = (id: string): Trail => load<Trail>(`chemin:${id}`) ?? [];
const keepTrail = (id: string, t: Trail) => save(`chemin:${id}`, t);

/** Carte des environs, gardée sur l'appareil dès la première visite. Elle se redemande si l'auteur a changé la position montrée. */
export async function planOf(id: string, base: string, at: Point): Promise<PlanData> {
  const kept = load<PlanData>(`plan:${id}`);
  if (kept && kept.lat === at.lat && kept.lon === at.lon) return kept;
  const { plan } = await api<{ plan: PlanData }>('GET', `${base}/plan`);
  save(`plan:${id}`, plan);
  return plan;
}

const svg = (tag: string, props: Record<string, string | number>): SVGElement => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) el.setAttribute(k, String(v)); return el; };

/** Dessin de la carte : on la déplace du doigt, on zoome avec ses boutons. */
export function planView(plan: PlanData, name: string, zone: number): { el: HTMLElement; draw: (me: Fix | null, trails: Trail[]) => void } {
  const night = matchMedia('(prefers-color-scheme: dark)').matches, k = COLORS[night ? 'nuit' : 'jour'], all = layers(plan, night);
  const map = svg('svg', { role: 'img', 'aria-label': tr`Carte des environs de ${name}`, preserveAspectRatio: 'xMidYMid slice' }) as SVGSVGElement;
  const ground = all.map((s) => svg('path', { d: s.d, fill: s.fill ?? 'none', 'fill-rule': 'evenodd', ...(s.stroke ? { stroke: s.stroke, 'stroke-width': s.w!, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', ...(s.dash ? { 'stroke-dasharray': s.dash.join(' '), 'stroke-linecap': 'butt' } : {}) } : {}) }));
  const over = svg('g', {});
  map.style.background = k.terre;
  map.append(...ground, over);
  let view: View = fit(plan, [{ x: 0, y: 0 }]), me: Fix | null = null, trails: Trail[] = [], mine = true;
  const paint = () => {
    const wide = map.clientWidth || 360, tall = map.clientHeight || 320, mpp = (2 * view.half) / Math.min(wide, tall), w = wide * mpp, t = tall * mpp;
    map.setAttribute('viewBox', `${view.x - w / 2} ${view.y - t / 2} ${w} ${t}`);
    const user = me && local(plan, me), line = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    over.replaceChildren(
      ...(zone ? [svg('circle', { r: zone, fill: 'rgb(255 212 71 / .35)', stroke: '#063A4F', 'stroke-width': 3 * mpp })] : []),
      ...trails.filter((q) => q.length > 1).flatMap((q) => [['#063A4F', 8], ['#FFD447', 4]].map(([stroke, n]) => svg('path', { ...line, d: trailPath(plan, q), stroke, 'stroke-width': Number(n) * mpp }))),
      ...labels(plan, { ...view, half: w / 2 }, mpp, t / 2).map((n) => { const s = svg('text', { x: n.x, y: n.y, 'text-anchor': 'middle', 'font-size': n.size * mpp, 'font-weight': n.k === 4 ? 500 : 700, fill: k.nom, stroke: k.halo, 'stroke-width': 4 * mpp, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }); s.textContent = n.t; return s; }),
      svg('image', { href: '/images/repere.png', x: -17 * mpp, y: -46 * mpp, width: 34 * mpp, height: 46 * mpp }),
      ...(user ? [svg('circle', { cx: user.x, cy: user.y, r: 15 * mpp, fill: '#063A4F', stroke: '#fff', 'stroke-width': 3 * mpp }),
        // La flèche du point montre où marcher.
        svg('path', { d: 'M0 -9L6 7L0 3.5L-6 7Z', fill: '#FFD447', transform: `translate(${user.x} ${user.y}) scale(${mpp}) rotate(${bearing(me!, plan)})` })] : []));
  };
  const look = () => { view = fit(plan, [{ x: 0, y: 0 }, ...(me ? [local(plan, me)] : []), ...trails.flat().map(([lat, lon]) => local(plan, { lat, lon }))]); };
  const zoom = (f: number) => { mine = false; view = inside(plan, { ...view, half: view.half * f }); paint(); };
  let held: { x: number; y: number; view: View } | null = null;
  map.addEventListener('pointerdown', (e) => { held = { x: e.clientX, y: e.clientY, view }; map.setPointerCapture(e.pointerId); });
  map.addEventListener('pointermove', (e) => {
    if (!held) return;
    const mpp = (2 * view.half) / Math.min(map.clientWidth, map.clientHeight);
    mine = false; view = inside(plan, { ...view, x: held.view.x - (e.clientX - held.x) * mpp, y: held.view.y - (e.clientY - held.y) * mpp }); paint();
  });
  for (const e of ['pointerup', 'pointercancel']) map.addEventListener(e, () => { held = null; });
  const button = (text: string, label: string, onclick: () => void) => h('button', { type: 'button', 'aria-label': label, title: label, onclick }, text);
  const el = h('div.plan', {}, map, h('div.plan-gestes', {}, button('+', tr('Zoomer'), () => zoom(0.6)), button('−', tr('Dézoomer'), () => zoom(1.7)), button('◎', tr('Tout revoir'), () => { mine = true; look(); paint(); })), h('small', {}, CREDIT));
  new ResizeObserver(paint).observe(map);
  return { el, draw(p, list) { me = p; trails = list; if (mine) look(); paint(); } };
}

/** Flèche, mètres et carte pendant la marche. `step` garde le tracé sur l'appareil. */
export function guideView(b: PublicBottle, base: string): { el: HTMLElement; step: (p: Fix) => void } {
  const arrow = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }) as SVGSVGElement, far = h('strong', {}), to = h('span.doux', {}), row = h('div.cap', { hidden: true }, h('span.fleche'), h('div', {}, far, to));
  arrow.append(svg('path', { d: 'M12 2l7 19-7-4.5L5 21z' }));
  row.firstElementChild!.append(arrow);
  const place = h('div', {}, h('p.doux', { role: 'status' }, tr('La carte des environs se charge…')));
  let view: ReturnType<typeof planView> | null = null, me: Fix | null = null, trail = trailOf(b.id);
  void planOf(b.id, base, b).then((plan) => {
    view = planView(plan, b.title || tr`Bouteille n° ${b.num}`, ZONE_M[b.place]);
    fill(place, view.el, h('p.doux', {}, tr('Cette carte est gardée sur ton appareil : elle marche sans réseau.')));
    view.draw(me, [trail]);
  }).catch(() => fill(place, h('p.doux', {}, tr('La carte des environs viendra avec du réseau. La flèche et la distance marchent déjà.'))));
  return { el: h('div', {}, row, place), step(p) {
    me = p;
    const next = addStep(trail, p);
    if (next !== trail) keepTrail(b.id, trail = next);
    const deg = bearing(p, b);
    row.hidden = false; arrow.style.rotate = `${deg}deg`; far.textContent = away(distanceKm(p, b)); to.textContent = tr`Vers ${windOf(deg)}, le nord en haut`;
    view?.draw(p, [trail]);
  } };
}
/** Après l'ouverture : la personne revoit son chemin, et choisit de le montrer ou non. */
export function myTrail(o: Opened, card: PublicBottle, base: string): HTMLElement | null {
  const trail = trailOf(o.id), KEY = `chemin-montre:${o.id}`;
  if (trail.length < 2 || !o.receipt) return null;
  const place = h('div'), act = h('div.actions'), status = h('p.etat', { role: 'status' }), who = o.from || tr('l\'auteur');
  void planOf(o.id, base, card).then((plan) => {
    const v = planView(plan, o.title || tr`Bouteille n° ${o.num}`, 0);
    place.append(v.el); v.draw(null, [trail]);
    const near = nearby(trail, card, plan.r - ZONE_M[card.place]);
    const send = async (e: Event, points: Trail) => {
      const button = e.currentTarget as HTMLButtonElement;
      button.disabled = true; status.className = 'etat'; status.textContent = '';
      try { await api('POST', `${base}/trail`, { receipt: o.receipt, points }); save(KEY, points.length > 0); draw(); } catch (x) { button.disabled = false; status.className = 'etat erreur'; status.textContent = (x as Error).message; }
    };
    const draw = () => fill(act, load<boolean>(KEY)
      ? h('button.contour', { type: 'button', onclick: (e: Event) => send(e, []) }, tr('Ne plus le montrer'))
      : near.length > 1 ? h('button.bouton', { type: 'button', onclick: (e: Event) => send(e, near) }, tr`Montrer mon chemin à ${who}`) : null);
    draw();
  }).catch(() => {});
  const box = h('section.jeu', {}, h('h2', {}, tr('Ton chemin')), h('p.doux', {}, tr`${away(lengthKm(trail))} de marche, gardés sur cet appareil. ${who} ne voit rien sans ton accord, et seulement les environs de la bouteille, jamais ton départ.`), place, act, status,
    h('button.lien', { type: 'button', onclick: () => { localStorage.removeItem(`chemin:${o.id}`); box.remove(); } }, tr('Effacer ce chemin de mon appareil')));
  return box;
}

/** Page de l'auteur : accusé de réception, carte que l'autre personne aura, chemin qu'elle a choisi de montrer, et vue 3D. */
export function authorGuide(b: MyBottle): HTMLElement {
  const base = `/b/${b.secret}`, place = h('div', {}, h('p.doux', {}, tr('La carte des environs se charge…'))), said = h('p.doux'), more = h('div.actions');
  const title = b.title || tr`Bouteille n° ${b.num}`;
  let trails: SharedTrail[] = [];
  const relief = () => {
    const lines = trails.map((t) => ({ estimated: false, points: t.points })), seen = frame([{ lat: b.lat!, lon: b.lon! }, ...trails.flatMap((t) => t.points.map(([lat, lon]) => ({ lat, lon })))]);
    const map = chooseMap({}, { p: seen.p, km: Math.max(0.6, seen.km) });
    fill(place, h('div.carte-lettre.trajet', {}, map.el));
    map.setMarkers([{ id: b.id, lat: b.lat!, lon: b.lon!, label: title, radius: 0 }]); map.setTrace?.(lines);
    more.replaceChildren();
  };
  void Promise.all([planOf(b.id, base, shownAt(b)).catch(() => null), api<{ trails: SharedTrail[] }>('GET', `/bottles/${b.id}/trails`).catch(() => ({ trails: [] }))]).then(([plan, r]) => {
    trails = r.trails;
    said.textContent = trails.length ? tr`Son chemin, montré avec son accord le ${day(trails[0].found_at)}.` : tr('Son chemin s\'affichera ici si la personne choisit de te le montrer après l\'ouverture.');
    if (!plan) return fill(place, h('p.doux', {}, tr('La carte des environs n\'est pas encore prête. Elle se fera à la prochaine visite.')));
    const v = planView(plan, title, ZONE_M[b.place!]);
    fill(place, v.el); v.draw(null, trails.map((t) => t.points));
  });
  more.append(h('button.contour', { type: 'button', onclick: relief }, tr('Voir en 3D')));
  return h('section.jeu', {}, h('h2', {}, tr('Guidez-moi')), h('p', {}, receipt(b)), said, place, more);
}
/** Accusé de réception : le lien a été ouvert, puis la bouteille. */
export const receipt = (b: MyBottle): string => [b.received_at ? tr`Lien ouvert le ${day(b.received_at)}.` : tr('Le lien n\'a pas encore été ouvert.'), b.found && b.opened_at ? tr`Bouteille ouverte sur place le ${day(b.opened_at)}.` : ''].filter(Boolean).join(' ');
/** Point montré, arrondi comme sur le serveur. */
const shownAt = (b: MyBottle): Point => { const n = b.place === 'exacte' ? 4 : b.place === 'quartier' ? 2 : 1; return { lat: Number(b.lat!.toFixed(n)), lon: Number(b.lon!.toFixed(n)) }; };

/** Choix de l'auteur : taille de la carte et ce qu'elle montre. */
export function guideEditor(start: Guide | undefined, set: (g: Guide) => void): HTMLElement {
  const g: Guide = { ...(start ?? GUIDE) };
  const r = h('select', { onchange: () => { g.r = Number(r.value); set({ ...g }); } }, ...GUIDE_R.map((m) => h('option', { value: String(m), selected: m === g.r }, tr`${metres(m)} autour`)));
  return h('div', {}, h('p.legende', {}, tr('Carte des environs, gardée sans réseau')), h('p.doux', {}, tr('La personne la reçoit avec le lien. Une flèche la guide dessus, même hors connexion.')), h('label.champ', {}, tr('Taille de la carte'), r),
    ...GUIDE_SHOWS.map(([k, label]) => h('label.oeil', {}, h('input', { type: 'checkbox', checked: g.show.includes(k), onchange: (e: Event) => { g.show = GUIDE_SHOWS.map(([s]) => s).filter((s) => (s === k ? (e.target as HTMLInputElement).checked : g.show.includes(s))); set({ ...g }); } }), label)));
}
