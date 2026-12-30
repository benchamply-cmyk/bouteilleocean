import { getConfig } from './api.ts';
import { h, menuIcon } from './dom.ts';
import { globe } from './globe.ts';
import { googleMap } from './google.ts';
import { CoastMap, type MapEvents, type MapView, type Marker } from './map.ts';
import type { TraceLine } from '../../core/trace.ts';
import { EARTH_PROJECT, OUT, read3d, type Point } from '../../core/geo.ts';
import { VUES, type Vue } from '../../core/affichages.ts';
import { tr } from '../../core/langue.ts';

/** Accord pour Google : « 1 » donné, « 0 » refusé ou retiré. Sans réponse, la carte le demande au premier mouvement. */
const CONSENT = 'carte-google';
const agreed = () => localStorage.getItem(CONSENT);

export type Ground = MapView & { /** La personne cherche : Google Maps prend le relais, comme après un mouvement. */ wake(): void; /** Montre un endroit, large de `km`, y compris si la carte de Google ne s'ouvre qu'ensuite. */ goTo(p: Point, km: number): void };

/** Attentes entre deux essais quand il y a du réseau mais que Google ou le serveur ne répond pas. */
const PAUSES = [5_000, 20_000, 60_000, 300_000];
/** Vrai si quelque chose répond, même une erreur : `navigator.onLine` reste vrai sur un wifi de bord sans liaison. */
const connected = async (): Promise<boolean> => navigator.onLine && fetch('/api/config', { cache: 'no-store', signal: AbortSignal.timeout(8_000) }).then(() => true, () => false);

/** Carte du site. Elle s'ouvre sur le dessin de Bouteille Ocean, puis passe à Google Maps au premier mouvement si la personne l'accepte. */
export function chooseMap(ev: MapEvents, wanted: ReturnType<typeof read3d> = null): Ground {
  const el = h('div.fond');
  let key = '', stirred = false, busy = false, shown: Vue = 'ocean', asked = 0;
  let flat: MapView | null = null, relief: Promise<MapView> | null = null;
  const state = { markers: [] as Marker[], selected: undefined as string | undefined, user: null as Point | null, trace: [] as TraceLine[] };
  // Endroit demandé : la carte dessinée est trop grossière pour s'en approcher autant, celle de Google le fera.
  let aim: { p: Point; km: number } | null = null;
  const wake = () => {
    if (!key) { stirred = true; return; }
    if (shown !== 'ocean' || busy || !navigator.onLine) return;
    if (agreed() === '1') void show('maps'); else if (agreed() === null && offer.hidden) propose('maps');
  };
  const coast = new CoastMap({ ...ev, onMove: () => { aim = null; wake(); } });
  let view: MapView = coast;
  const note = h('p.avis', { role: 'status', hidden: true }), offer = h('div.choix-carte', { hidden: true });
  const select = h('select', { 'aria-label': tr('Affichage de la carte'), onchange: () => choose(select.value as Vue) }, ...VUES.map(([v, text]) => h('option', { value: v }, text)));
  /** Projet partagé, dans Google Earth lui-même. */
  const project = h('a', { href: EARTH_PROJECT, target: '_blank', rel: 'noopener', hidden: true }, `${tr('Ouvrir Google Earth')} ${OUT}`);
  const bar = h('div.choix-carte.fait', { hidden: true }, select, project);
  /** Sans connexion, et seulement alors : une petite icône sur la carte. */
  const off = h('button.sans-reseau', { type: 'button', hidden: true, title: tr('Sans connexion. Appuie pour réessayer.'), 'aria-label': tr('Sans connexion. Appuie pour réessayer.') }, menuIcon('coupe'));
  el.append(view.el, bar, note, off, offer);

  const say = (text: string) => { note.textContent = text; note.hidden = !text; };
  const mark = (v: Vue) => { shown = v; select.value = v; project.hidden = v !== 'earth'; };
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
  };
  /** Attend la fin d'un geste : la carte qu'on tient ne disparaît pas sous le doigt. */
  const released = async () => { while (view.held?.()) await new Promise((ok) => setTimeout(ok, 60)); };

  const answer = (yes: boolean) => { localStorage.setItem(CONSENT, yes ? '1' : '0'); offer.hidden = true; };
  const propose = (v: 'maps' | 'earth') => {
    offer.replaceChildren(h('p', {}, ev.onPick && v === 'maps' ? tr('Voir les rues sur cette carte ? Elles viennent de Google Maps : Google recevra ton adresse IP et tes déplacements sur la carte.') : tr('Voir les bouteilles sur Google Maps ? Google recevra ton adresse IP et tes déplacements sur la carte.')),
      h('button', { type: 'button', onclick: () => { answer(true); void show(v); } }, v === 'earth' ? tr('Ouvrir la vue 3D') : ev.onPick ? tr('Voir les rues ici') : tr('Ouvrir Google Maps')),
      h('button', { type: 'button', onclick: () => { answer(false); wanted = null; } }, tr('Garder cette carte')));
    offer.hidden = false;
  };
  const choose = (v: Vue) => {
    if (v === shown) return;
    if (v === 'ocean') { asked++; busy = false; retry = null; answer(false); say(''); mark(v); return swap(coast); }
    if (agreed() === '1') return void show(v);
    select.value = shown;
    propose(v);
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

  const show = async (v: 'maps' | 'earth'): Promise<void> => {
    const mine = ++asked;
    busy = true;
    offer.hidden = true;
    retry = null;
    say(v === 'earth' && !relief ? tr('La vue 3D se charge…') : '');
    // Google n'annonce une clé refusée qu'après avoir affiché la carte. Il garde son refus jusqu'au prochain chargement de la page.
    (window as unknown as { gm_authFailure: () => void }).gm_authFailure = () => {
      asked++; flat = relief = null; busy = true;
      swap(coast, false);
      mark('ocean');
      bar.hidden = true;
      broken(null);
    };
    try {
      if (v === 'earth') {
        if (wanted) { view.look(wanted); wanted = null; }
        const made = await (relief ??= globe(key, ev, view.sight(), () => {
          void relief?.then((r) => r.el.remove());
          relief = null;
          if (shown === 'earth') void show('maps').then(() => say(tr('La vue 3D n\'est pas disponible sur cet appareil.')));
        }));
        if (mine !== asked) return;
        swap(made);
      } else {
        const made = (flat ??= await googleMap(key, ev));
        await released();
        if (mine !== asked) return;
        swap(made);
      }
      mark(v);
      say('');
      busy = false;
      tries = 0;
    } catch (e) {
      if (mine !== asked) return;
      select.value = shown;
      if (v === 'earth') { relief = null; busy = false; return say(tr('La vue 3D ne se charge pas. Réessaie plus tard.')); }
      // `busy` reste vrai : sans cela, chaque mouvement relancerait un chargement qui échoue.
      broken(() => void show(v));
    }
  };
  const start = (): Promise<void> => getConfig().then((c) => {
    if (!c.google_maps_key) return say('');
    key = c.google_maps_key;
    say('');
    bar.hidden = false;
    // Endroit demandé en 3D par une adresse du site.
    if (wanted) return agreed() === '1' ? show('earth') : propose('earth');
    if (stirred) wake();
  }).catch(() => broken(() => void start()));
  requestAnimationFrame(() => { if (wanted) view.look(wanted); });
  void start();

  return {
    el, wake,
    setMarkers(m, s) { state.markers = m; state.selected = s; view.setMarkers(m, s); },
    setUser(p) { state.user = p; view.setUser(p); },
    setTrace(l) { state.trace = l; view.setTrace?.(l); },
    center(p, z) { view.center(p, z); wake(); },
    goTo(p, km) { aim = { p, km }; if (view === coast) coast.center(p, 40); else view.look(aim); wake(); },
    sight: () => view.sight(),
    look(s) { view.look(s); },
  };
}
