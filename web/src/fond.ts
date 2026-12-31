import { getConfig } from './api.ts';
import { h, menuIcon } from './dom.ts';
import { globe, type Globe } from './globe.ts';
import { CoastMap, type MapEvents, type MapView, type Marker } from './map.ts';
import type { Dot } from '../../core/depuis.ts';
import type { TraceLine } from '../../core/trace.ts';
import { read3d, type Point } from '../../core/geo.ts';
import { VUES, type Vue } from '../../core/affichages.ts';
import { ARRIVE_MS } from '../../core/vol.ts';
import { tr } from '../../core/langue.ts';

/** Accord pour Google : « 1 » donné, « 0 » refusé ou retiré. Sans réponse, la carte le demande au premier mouvement. */
const CONSENT = 'carte-google';
const agreed = () => localStorage.getItem(CONSENT);

const REFUS = tr('Google refuse le globe 3D à cette adresse. Notre Carte reste là.');

export type Ground = MapView & { /** La personne cherche : le globe 3D prend le relais, comme après un mouvement. */ wake(): void; /** Montre un endroit, large de `km`, y compris si le globe ne s'ouvre qu'ensuite. */ goTo(p: Point, km: number): void; /** Descend vers un endroit sur la carte dessinée, si personne n'y a encore touché. Rien n'est demandé à Google. */ arrive(p: Point, km: number): void };

/** Attentes entre deux essais quand il y a du réseau mais que Google ou le serveur ne répond pas. */
const PAUSES = [5_000, 20_000, 60_000, 300_000];
/** Vrai si quelque chose répond, même une erreur : `navigator.onLine` reste vrai sur un wifi de bord sans liaison. */
const connected = async (): Promise<boolean> => navigator.onLine && fetch('/api/config', { cache: 'no-store', signal: AbortSignal.timeout(8_000) }).then(() => true, () => false);

/** Carte du site. Elle s'ouvre sur le dessin de Bouteille Ocean, puis passe au globe 3D de Google au premier mouvement si la personne l'accepte. */
export function chooseMap(ev: MapEvents, wanted: ReturnType<typeof read3d> = null): Ground {
  const el = h('div.fond');
  let key = '', stirred = false, busy = false, shown: Vue = 'ocean', asked = 0;
  let relief: Promise<Globe> | null = null, dead = false, refused = false;
  const state = { markers: [] as Marker[], selected: undefined as string | undefined, user: null as Point | null, trace: [] as TraceLine[], dots: [] as Dot[] };
  // Endroit demandé : la carte dessinée est trop grossière pour s'en approcher autant, le globe le fera.
  let aim: { p: Point; km: number } | null = null;
  const wake = () => {
    if (!key) { stirred = true; return; }
    if (shown !== 'ocean' || busy || dead || !navigator.onLine) return;
    if (agreed() === '1') void show(); else if (agreed() === null && offer.hidden) propose();
  };
  const coast: CoastMap = new CoastMap({ ...ev, onPick: ev.onPick && ((p) => { ev.onPick!(p); aim = { p, km: Math.min(30, coast.sight().km) }; wake(); }), onMove: () => { aim = null; wake(); } });
  let view: MapView = coast;
  const note = h('p.avis', { role: 'status', hidden: true }), offer = h('div.choix-carte', { hidden: true });
  const pills = VUES.map(([v, text]) => h('button', { type: 'button', 'aria-pressed': String(v === 'ocean'), onclick: () => choose(v) }, text));
  const bar = h('div.choix-carte.fait', { hidden: true, role: 'group', 'aria-label': tr('Affichage de la carte') }, ...pills);
  /** Sans connexion, et seulement alors : une petite icône sur la carte. */
  const off = h('button.sans-reseau', { type: 'button', hidden: true, title: tr('Sans connexion. Appuie pour réessayer.'), 'aria-label': tr('Sans connexion. Appuie pour réessayer.') }, menuIcon('coupe'));
  let taken = false;
  for (const kind of ['pointerdown', 'wheel', 'keydown']) el.addEventListener(kind, () => { taken = true; }, { capture: true, passive: true });
  el.append(view.el, bar, note, off, offer);

  const say = (text: string) => { note.textContent = text; note.hidden = !text; };
  const mark = (v: Vue) => { shown = v; pills.forEach((b, i) => b.setAttribute('aria-pressed', String(VUES[i][0] === v))); };
  /** `follow` à faux : la carte quittée est en panne et ne sait plus où elle regardait. */
  const swap = (next: MapView, follow = true) => {
    if (next === view) return;
    const sight = follow ? (view === coast && aim) || view.sight() : null;
    // Une carte quittée reste cachée dans la page : la recréer compterait un affichage de plus chez Google.
    view.el.hidden = true;
    next.el.hidden = false;
    if (!next.el.isConnected) bar.before(next.el);
    view = next;
    if (sight) view.look(sight);
    view.setMarkers(state.markers, state.selected);
    view.setUser(state.user);
    view.setTrace?.(state.trace);
    view.setDots?.(state.dots);
  };
  /** Attend la fin d'un geste : la carte qu'on tient ne disparaît pas sous le doigt. */
  const released = async () => { while (view.held?.()) await new Promise((ok) => setTimeout(ok, 60)); };

  const answer = (yes: boolean) => { localStorage.setItem(CONSENT, yes ? '1' : '0'); offer.hidden = true; };
  const propose = () => {
    offer.replaceChildren(h('p', {}, tr('Passer au globe 3D, avec le relief et les villes ? Il vient de Google, qui recevra ton adresse IP et tes déplacements sur la carte.')),
      h('button', { type: 'button', onclick: () => { answer(true); void show(); } }, tr('Ouvrir le globe 3D')),
      h('button', { type: 'button', onclick: () => { answer(false); wanted = null; } }, tr('Garder cette carte')));
    offer.hidden = false;
  };
  const choose = (v: Vue) => {
    if (v === shown) return;
    if (v === 'ocean') { asked++; busy = false; retry = null; answer(false); say(''); mark(v); return swap(coast); }
    dead = false;
    if (agreed() === '1') return void show();
    propose();
  };
  /** Ce qui reste à relancer. Google ou le serveur en panne : la carte dessinée reste, sans rien afficher, et l'essai se refait seul, de plus en plus rarement. */
  let retry: (() => void) | null = null, timer = 0, tries = 0, turn = 0;
  const sense = async (): Promise<void> => {
    const mine = ++turn;
    clearTimeout(timer);
    const up = await connected();
    if (mine !== turn) return;
    if (!el.isConnected) { removeEventListener('online', sense); removeEventListener('offline', sense); return; }
    const back = up && !off.hidden;
    off.hidden = up;
    if (!up) { timer = window.setTimeout(sense, 10_000); return; }
    if (back) tries = 0;
    if (retry) timer = window.setTimeout(() => { const r = retry; retry = null; r?.(); }, back ? 0 : PAUSES[Math.min(tries++, PAUSES.length - 1)]);
  };
  off.onclick = () => void sense();
  addEventListener('online', sense);
  addEventListener('offline', sense);
  /** L'accord donné reste. */
  const broken = (again: (() => void) | null) => { say(''); retry = again; void sense(); };

  const show = async (): Promise<void> => {
    if (refused) { mark('ocean'); return say(REFUS); }
    const mine = ++asked;
    busy = true;
    offer.hidden = true;
    retry = null;
    say(relief ? '' : tr('Le globe 3D se charge…'));
    let made: Globe | null = null;
    try {
      if (wanted) { view.look(wanted); wanted = null; }
      made = await (relief ??= globe(key, ev, (view === coast && aim) || view.sight(), (no) => {
        // L'appareil ou Google refuse la 3D : la carte dessinée reste, et le menu permet de réessayer. Google, lui, garde son refus jusqu'au prochain chargement de la page.
        void relief?.then((r) => r.el.remove());
        relief = null; dead = true; refused = !!no; busy = false; asked++;
        swap(coast, shown === 'globe' && !no);
        mark('ocean');
        say(no ? REFUS : tr('Le globe 3D n\'est pas disponible sur cet appareil.'));
      }));
      if (mine !== asked) return;
      // Le globe se dessine sous notre carte, qui reste en main jusqu'à la première image complète.
      if (!made.el.isConnected) { made.el.classList.add('dessous'); el.prepend(made.el); }
      await made.ready;
      await released();
      if (mine !== asked) return;
      swap(made);
      mark('globe');
      say('');
      busy = false;
      tries = 0;
    } catch {
      if (mine !== asked) return;
      relief = null;
      // Une panne pendant l'échange des cartes laisserait l'écran d'erreur de Google à la place de la nôtre.
      if (made && view === made) swap(coast, false);
      mark('ocean');
      // `busy` reste vrai : sans cela, chaque mouvement relancerait un chargement qui échoue.
      broken(() => void show());
    } finally { if (view === made || mine !== asked) made?.el.classList.remove('dessous'); if (made && view !== made) made.el.hidden = true; }
  };
  const start = (): Promise<void> => getConfig().then((c) => {
    if (!c.google_maps_key) return say('');
    key = c.google_maps_key;
    say('');
    bar.hidden = false;
    // Endroit demandé en 3D par une adresse du site.
    if (wanted) return agreed() === '1' ? show() : propose();
    if (stirred) wake();
  }).catch(() => broken(() => void start()));
  requestAnimationFrame(() => { if (wanted) view.look(wanted); });
  void start();

  return {
    el, wake,
    setMarkers(m, s) { state.markers = m; state.selected = s; view.setMarkers(m, s); },
    setUser(p) { state.user = p; view.setUser(p); },
    setDots(d) { state.dots = d; view.setDots?.(d); },
    setTrace(l) { state.trace = l; view.setTrace?.(l); },
    center(p, z) { view.center(p, z); wake(); },
    goTo(p, km) { aim = { p, km }; if (view === coast) coast.center(p, 40); else view.look(aim); wake(); },
    arrive(p, km) { if (view === coast && !taken) coast.fly({ p, km }, ARRIVE_MS); },
    sight: () => view.sight(),
    spot: () => view.spot?.() ?? null,
    look(s) { view.look(s); },
  };
}
