import { dayOf, marine, milesAt, stopAt, timeAt, course, type Course, type Stop, type Trip, type TripDates } from '../../core/voyage.ts';
import { LOCALE, tr } from '../../core/langue.ts';
import { api, getConfig, session } from './api.ts';
import { day, fill, h, sureButton } from './dom.ts';
import { chooseMap } from './fond.ts';
import { go } from './nav.ts';
import type { Scene } from './voyage/scene.ts';

/** Durée du film, en millisecondes, quelle que soit la longueur du voyage. */
const FILM_MS = 26_000;
/** Moins loin que cela, il n'y a pas encore de film à montrer. */
const FILM_NM = 5;
const MODEL = '/traversee/voilier.glb';

const whole = (x: number) => Math.round(x).toLocaleString(LOCALE);
const figure = (n: string, text: string) => h('div', {}, h('b', {}, n), text);
/** La police et les couleurs de la page sont dans son propre fichier : le reste du site ne le charge pas. */
const dress = () => { if (!document.querySelector('link[data-voyage]')) document.head.append(h('link', { rel: 'stylesheet', href: '/traversee.css', 'data-voyage': true })); };
const nameOf = (s: Stop | null, sea: boolean): string => (sea || !s ? tr('En mer') : s.name || tr('Au mouillage'));

/** Le nom du lieu, aussi grand que possible sans couper un mot ni couvrir le bateau : un quart de la hauteur au plus. */
function big(text: string): HTMLElement {
  const el = h('h1', {}, text), g = document.createElement('canvas').getContext('2d')!;
  const fit = () => {
    const box = el.closest('.traversee');
    if (!box) return;
    g.font = '900 100px "Archivo Large", "Arial Black", Arial, sans-serif';
    const em = (t: string) => g.measureText(t).width / 100 - 0.045 * t.length, words = text.split(' ').map(em);
    const w = Math.min(box.clientWidth * 0.86, 1100), tall = box.clientHeight;
    let size = Math.min(w / Math.max(...words), tall * 0.2, 170);
    const lines = () => { let n = 1, x = 0; for (const k of words) { if (x && (x + 0.25 + k) * size > w) { n++; x = 0; } x += (x ? 0.25 : 0) + k; } return n; };
    while (size > 30 && lines() * size * 0.94 > tall * 0.24) size -= 2;
    el.style.fontSize = `${Math.floor(size)}px`;
  };
  new ResizeObserver(fit).observe(el);
  void document.fonts.load('900 100px "Archivo Large"').then(fit, fit);
  return el;
}

/** Photos du bateau, sans marque ni nom, de la plus parlante à la plus proche. */
const PHOTOS: [string, string][] = [
  ['trois-quarts-avant', 'Le catamaran sous voiles noires, vu de trois quarts avant'],
  ['vue-du-ciel-arriere', 'Le catamaran en route, vu du ciel par l\'arrière'],
  ['profil', 'Le catamaran de profil, au large des côtes'],
  ['vue-du-dessus', 'Le catamaran vu du dessus, avec son pont en teck'],
  ['sous-voiles', 'Le catamaran toutes voiles dehors, devant les nuages'],
  ['etraves', 'Les deux étraves du catamaran, vues de l\'avant'],
  ['plateforme', 'La plateforme en teck à l\'arrière, au ras de l\'eau'],
];

/** Bouton qui ouvre les photos en plein écran. On les fait défiler au doigt, aux flèches ou aux boutons. */
function photosButton(): HTMLElement {
  return h('button.creux', { type: 'button', onclick: (e: Event) => {
    const strip = h('div.defile', { tabindex: '0', role: 'group', 'aria-label': tr('Photos du bateau') }, ...PHOTOS.map(([file, text], i) => h('img', { src: `/traversee/photos/${file}.webp`, alt: tr(text), width: 1800, height: 1200, loading: i > 1 ? 'lazy' : 'eager' })));
    const at = () => Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth)), count = h('output');
    const step = (d: number) => strip.scrollTo({ left: Math.max(0, Math.min(PHOTOS.length - 1, at() + d)) * strip.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const before = h('button', { type: 'button', 'aria-label': tr('Photo précédente'), onclick: () => step(-1) }, '←'), after = h('button', { type: 'button', 'aria-label': tr('Photo suivante'), onclick: () => step(1) }, '→');
    const tell = () => { const i = at(); count.textContent = `${i + 1} / ${PHOTOS.length}`; before.disabled = !i; after.disabled = i === PHOTOS.length - 1; };
    const box = h('dialog.photos', { 'aria-label': tr('Photos du bateau') }, strip, h('div.barre', {}, before, after, count, h('p', {}, tr('Photos du constructeur, retouchées.')), h('button.fermer', { type: 'button', onclick: () => box.close() }, tr('Fermer')))) as HTMLDialogElement;
    strip.onscroll = tell;
    box.onkeydown = (k) => { const d = k.key === 'ArrowRight' ? 1 : k.key === 'ArrowLeft' ? -1 : 0; if (d) { k.preventDefault(); step(d); } };
    box.onclose = () => box.remove();
    (e.currentTarget as HTMLElement).closest('.traversee')!.append(box);
    box.showModal(); tell(); strip.focus();
  } }, tr('Voir les photos'));
}

/** Entrée du menu : cachée tant qu'aucun voyage n'est publié. */
export function tripLink(a: HTMLElement): HTMLElement {
  a.hidden = true;
  void getConfig().then((c) => { a.hidden = !c.voyage; }).catch(() => {});
  return a;
}

/** Page publique du voyage : arrivée au ras de l'eau, film de la route, et globe 3D pour se promener. */
export function tripPage(): HTMLElement {
  dress();
  const canvas = h('canvas', { 'aria-hidden': 'true' }), pins = h('div.escales'), veil = h('div.fondu'), view = h('div.vue', {}, canvas, pins, veil), over = h('div.dessus');
  const page = h('main.traversee', {}, view, over);
  const wait = (text: string) => fill(over, h('div.attente', { role: 'status' }, h('p.grand-mot', {}, tr('Voyage')), h('p', {}, text)));
  wait(tr('La mer arrive…'));
  void api<{ voyage: Trip | null }>('GET', '/voyage').then(({ voyage }) => {
    if (!page.isConnected) return;
    if (voyage?.last) return play(voyage);
    fill(over, h('div.nom-lieu', {}, big(tr('Bientôt'))), h('div.bas-voyage', {}, h('p', {}, voyage ? tr`Le voyage commence. Les premières images arrivent ${voyage.delay} jours après le départ.` : tr('Aucun voyage en cours pour l\'instant.')), h('div.agir', {}, h('a.plein', { href: '/carte' }, tr('Voir la carte des bouteilles')), photosButton())));
    void openScene(null, course({ lines: [], from: null, to: null })).catch(noScene);
  }).catch((e: Error) => fill(over, h('div.nom-lieu', {}, big(tr('Voyage'))), h('div.bas-voyage', {}, h('p', { role: 'alert' }, e.message), h('div.agir', {}, h('a.plein', { href: '/carte' }, tr('Voir la carte des bouteilles'))))));
  const noScene = () => { page.classList.add('sans-3d'); };

  // Adresse gardée dans une variable : la scène et sa bibliothèque restent hors du fichier principal du site.
  const openScene = async (t: Trip | null, c: Course): Promise<Scene> => {
    const file = '/voyage.js', { open } = await import(file) as typeof import('./voyage/scene.ts'), css = getComputedStyle(page);
    const s = await open({ canvas, course: c, bottles: t?.bottles ?? [], boat: t?.last ?? null, ink: { line: css.getPropertyValue('--jaune').trim() || '#FFD447', edge: css.getPropertyValue('--nuit').trim() || '#063A4F' } });
    page.classList.add('prete');
    return s;
  };

  function play(t: Trip): void {
    const c = course(t), last = t.last!, here = stopAt(t, c, c.total), film = c.total >= FILM_NM;
    let scene: Scene | null = null, playing = false, paused = false, done = 0, clock = 0, turn = 0;
    const credit = h('p.credit-image', {}, tr('Image créée par Bottle Earth, sur le vrai relief. Catamaran modélisé d\'après photos.'));
    const start = h('button.plein', { type: 'button', hidden: true, onclick: () => void run() }, tr('Revivre le voyage'));
    const legend = h('div.recit', { 'aria-live': 'polite', hidden: true }), head = h('h2'), under = h('p');
    legend.append(head, under);
    const pause = h('button', { type: 'button', onclick: () => hold(!paused) }), slider = h('input', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': tr('Avancer dans le voyage') }), miles = h('output');
    const bar = h('div.barre', { hidden: true }, pause, slider, miles, h('button', { type: 'button', onclick: () => void finish() }, tr('Fin')));
    const rest = [h('div.nom-lieu', {}, big(nameOf(here.stop, here.sea)), h('p', {}, t.over ? tr`Arrivée, jour ${dayOf(t.start, last.at)}.` : tr`Jour ${dayOf(t.start, last.at)}. Position d'il y a ${t.delay} jours, ${marine(last)}.`)),
      h('div.bas-voyage', {}, h('div.compteurs', {}, figure(whole(c.total), tr('milles')), figure(whole(t.stops.length), t.stops.length > 1 ? tr('escales') : tr('escale')), t.bottles.length ? figure(whole(t.bottles.length), t.bottles.length > 1 ? tr('bouteilles') : tr('bouteille')) : null),
        h('div.agir', {}, start, h('button.creux', { type: 'button', onclick: () => explore() }, tr('Explorer en 3D')), photosButton()))];
    fill(over, ...rest, legend, bar, credit);

    const tags = t.stops.map((s) => { const e = h('div.escale', {}, h('span', {}, nameOf(s, false))); e.hidden = true; return { e, s, at: milesAt(c, s.from) }; });
    pins.append(...tags.map((x) => x.e));
    const hold = (on: boolean) => { paused = on; pause.textContent = on ? '▶' : '❚❚'; pause.setAttribute('aria-label', on ? tr('Reprendre') : tr('Pause')); };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fade = async (change: () => void) => {
      if (calm) return change();
      await veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, fill: 'forwards' }).finished;
      change();
      veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' });
    };
    let told = '';
    const show = (k: number) => {
      done = k;
      const nm = k * c.total, p = scene!.where(nm), now = stopAt(t, c, nm), d = dayOf(t.start, timeAt(c, nm)), text = nameOf(now.stop, now.sea), key = `${text} ${now.stop?.from}`;
      scene!.state.miles = nm;
      Object.assign(scene!.state.globe, { lat: p.lat + 1, lon: p.lon, d: 1.34 - 0.12 * k, tilt: 0.75, dx: 0, dy: view.clientWidth < 760 ? -0.05 : 0 });
      if (key !== told) { told = key; head.textContent = text; }
      under.textContent = tr`Jour ${d}`;
      slider.value = String(k * 1000);
      miles.textContent = tr`${whole(nm)} milles`;
    };
    const run = async () => {
      if (!scene) return;
      const mine = ++turn;
      // Les côtes fines attendent rarement plus d'une seconde ; sans elles, le film part quand même.
      start.disabled = true;
      await Promise.race([scene.sharpen(), new Promise((ok) => setTimeout(ok, 2500))]);
      start.disabled = false;
      await fade(() => {
        if (mine !== turn) return;
        page.classList.add('film');
        scene!.state.view = 'globe';
        rest.forEach((r) => { r.hidden = true; });
        credit.textContent = tr('Image de la Terre : Solar System Scope, d\'après la NASA.');
        legend.hidden = bar.hidden = false;
        told = ''; show(0); hold(calm); playing = true; clock = performance.now();
      });
      pause.focus();
    };
    const finish = async () => {
      const mine = ++turn;
      playing = false;
      await fade(() => {
        if (mine !== turn) return;
        page.classList.remove('film');
        scene!.state.view = 'cote'; scene!.state.miles = c.total;
        rest.forEach((r) => { r.hidden = false; });
        credit.textContent = tr('Image créée par Bottle Earth, sur le vrai relief. Catamaran modélisé d\'après photos.');
        legend.hidden = bar.hidden = true;
      });
      start.focus();
    };
    slider.oninput = () => show(Number(slider.value) / 1000);
    const tick = () => {
      const now = performance.now();
      if (playing && !paused) { const k = done + Math.min(200, now - clock) / FILM_MS; if (k >= 1) void finish(); else show(k); }
      clock = now;
      const flat = scene!.state.view === 'cote', wide = view.clientWidth;
      let left = -1e9, top = 0;
      for (const { e, s, at } of tags) {
        const q = flat || scene!.state.miles < at - 1 ? null : scene!.screen(s);
        // Deux escales trop proches à l'écran : la plus ancienne garde son nom.
        const free = q && Math.hypot(q[0] - left, q[1] - top) > 70;
        e.hidden = !free;
        if (!q || !free) continue;
        [left, top] = q;
        e.style.transform = `translate(${q[0]}px,${q[1]}px)`;
        e.classList.toggle('gauche', q[0] > wide - 130);
      }
    };

    /** Le globe de Google, avec le bateau posé dessus. L'accord de la personne se demande là-bas, comme sur la carte. */
    const explore = () => {
      const spread = Math.min(400, Math.max(6, c.total / 8)), map = chooseMap({ onSelect: (id) => go(`/carte/${id}`) }, { p: last, km: spread });
      const back = h('button.plein.retour', { type: 'button', onclick: () => { seen.disconnect(); fill(over, ...rest, legend, bar, credit); page.classList.remove('explore'); view.hidden = false; } }, tr('Revenir au voyage'));
      const seen = new MutationObserver(() => { const g = map.el.querySelector<HTMLElement>('gmp-map-3d'); if (g) { seen.disconnect(); void moor(g, t, c).catch(() => { /* sans le bateau, la route suffit */ }); } });
      seen.observe(map.el, { childList: true, subtree: true });
      map.setTrace?.(t.lines);
      map.setMarkers(t.bottles.flatMap((b) => (b.id ? [{ id: b.id, lat: b.lat, lon: b.lon, label: tr('Une bouteille du voyage'), radius: 0 }] : [])));
      page.classList.add('explore');
      view.hidden = true;
      fill(over, map.el, back);
      back.focus();
    };

    void openScene(t, c).then((s) => { scene = s; s.after = tick; start.hidden = !film; }).catch(noScene);
  }
  return page;
}

type Range3D = HTMLElement & { range: number };
/** Pose le voilier sur le globe de Google. Il grandit quand on s'éloigne, sinon il disparaîtrait à quelques centaines de mètres. */
async function moor(map: HTMLElement, t: Trip, c: Course): Promise<void> {
  const { maps } = (window as unknown as { google: { maps: { importLibrary(n: string): Promise<{ Model3DElement?: new (o: object) => HTMLElement & { scale: number } }> } } }).google;
  const { Model3DElement } = await maps.importLibrary('maps3d'), g = map as Range3D, n = c.points.length;
  if (!Model3DElement || !t.last) return;
  const a = c.points[Math.max(0, n - 2)] ?? t.last, heading = (Math.atan2((t.last.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180), t.last.lat - a.lat) * 180) / Math.PI;
  const size = () => Math.min(20_000, Math.max(1, g.range / 350));
  // Un fichier glTF a sa hauteur sur l'axe Y ; Google attend la hauteur sur Z, d'où les 270°.
  const boat = new Model3DElement({ src: new URL(MODEL, location.href).href, position: { lat: t.last.lat, lng: t.last.lon, altitude: 0 }, altitudeMode: 'CLAMP_TO_GROUND', orientation: { heading: (heading + 270) % 360, tilt: 270, roll: 0 }, scale: size() });
  map.append(boat);
  map.addEventListener('gmp-rangechange', () => { boat.scale = size(); });
}

/** Réglage du voyage public, dans « Mes bouteilles ». Le serveur ne l'ouvre qu'aux comptes de modération ; pour les autres, rien ne s'affiche. */
export function tripBox(): HTMLElement {
  const box = h('section'), error = h('p.erreur', { role: 'alert' });
  const start = h('input', { type: 'date', required: true }), end = h('input', { type: 'date' });
  const act = async (method: string, body?: unknown) => {
    error.textContent = '';
    try { draw(await api<TripDates>(method, '/moderation/voyage', body)); } catch (e) { error.textContent = (e as Error).message; }
  };
  const draw = (d: TripDates) => {
    start.value = d.start ?? ''; end.value = d.end ?? '';
    fill(box, h('h2', {}, tr('Mon voyage, visible par tous')),
      h('p.doux', {}, d.start ? tr`Publié depuis le ${day(`${d.start}T12:00:00Z`)}. Tout le monde voit ta route, avec 3 jours de retard.` : tr('Personne ne le voit encore. Une fois publié, tout le monde voit ta route, avec 3 jours de retard. Rien d\'avant le départ n\'est montré.')),
      h('p.doux', {}, tr('Une bouteille publique, elle, se voit sur la carte dès que tu la jettes, à l\'endroit choisi.')),
      h('label.champ', {}, tr('Jour du départ'), start), h('label.champ', {}, tr('Jour de l\'arrivée, si le voyage est fini'), end),
      h('div.actions', {}, h('button.contour', { type: 'button', onclick: () => void act('PUT', { start: start.value, end: end.value }) }, d.start ? tr('Enregistrer les dates') : tr('Publier mon voyage')), d.start ? h('a', { href: '/voyage' }, tr('Voir la page')) : null),
      d.start ? sureButton(tr('Retirer mon voyage'), tr('Le cacher à tout le monde ?'), () => act('DELETE')) : null, error);
  };
  if (session.get()) void api<TripDates>('GET', '/moderation/voyage').then(draw).catch(() => {});
  return box;
}
