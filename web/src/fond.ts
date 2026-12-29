import { getConfig } from './api.ts';
import { h } from './dom.ts';
import { globe } from './globe.ts';
import { googleMap, type Flat, type FlatView } from './google.ts';
import { CoastMap, type MapEvents, type MapView, type Marker } from './map.ts';
import type { TraceLine } from '../../core/trace.ts';
import { EARTH_PROJECT, OUT, read3d, type Point } from '../../core/geo.ts';
import { tr } from '../../core/langue.ts';

const CONSENT = 'carte-google', CHOICE = 'carte-affichage';
type Kind = Flat | '3d' | 'simple';
const KINDS: [Kind, string][] = [['roadmap', tr('Plan')], ['satellite', tr('Satellite')], ['hybrid', tr('Satellite et noms')], ['terrain', tr('Relief')], ['3d', tr('Vue 3D')], ['simple', tr('Carte simple')]];
/** Pas un affichage : un lien vers le projet Google Earth, qui quitte le site et n'est donc jamais retenu. */
const EARTH = 'earth';
/** Dernier affichage à plat choisi, « Plan » au départ comme dans l'app. La vue 3D n'est pas retenue : facturée à part, elle ne s'ouvre qu'à la demande. */
const lastFlat = (): Flat => { const k = localStorage.getItem(CHOICE); return k === 'satellite' || k === 'hybrid' || k === 'terrain' ? k : 'roadmap'; };

/** Carte du site, remplacée par Google Maps si la personne l'accepte. L'affichage choisi est retenu. */
export function chooseMap(ev: MapEvents, wanted: ReturnType<typeof read3d> = null): MapView {
  const el = h('div.fond');
  const coast = new CoastMap(ev);
  let view: MapView = coast, flat: FlatView | null = null, relief: Promise<MapView> | null = null, shown: Kind = 'simple', asked = 0;
  const state = { markers: [] as Marker[], selected: undefined as string | undefined, user: null as Point | null, trace: [] as TraceLine[] };
  const note = h('p.avis', { role: 'status', hidden: true });
  const bar = h('div.choix-carte', { hidden: true });
  el.append(view.el, bar, note);

  const say = (text: string) => { note.textContent = text; note.hidden = !text; };
  /** `follow` à faux : la carte quittée est en panne et ne sait plus où elle regardait. */
  const swap = (next: MapView, follow = true) => {
    if (next === view) return;
    const sight = follow ? view.sight() : null;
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
  /** Endroit demandé en 3D par l'app, une seule fois. */
  const open3d = (key: string) => { const s = wanted!; wanted = null; view.look(s); return show(key, '3d'); };
  const offer = (key: string) => {
    bar.classList.remove('fait');
    bar.replaceChildren(h('p', {}, tr('Voir les bouteilles sur Google Maps ? Google recevra ton adresse IP et tes déplacements sur la carte.')),
      h('button', { type: 'button', onclick: () => { localStorage.setItem(CONSENT, '1'); void (wanted ? open3d(key) : show(key, lastFlat())); } }, wanted ? tr('Ouvrir la vue 3D') : tr('Ouvrir Google Maps')));
  };
  const unavailable = () => say(tr('Google Maps est indisponible. Voici la carte simple.'));
  /** Google Maps manque : la carte simple reste, le choix de la personne aussi, et un bouton relance. */
  const broken = (retry: () => void) => {
    unavailable();
    bar.classList.remove('fait');
    bar.replaceChildren(h('button', { type: 'button', onclick: retry }, tr('Réessayer Google Maps')));
    bar.hidden = false;
  };
  /** Ouvre Google Earth dans un autre onglet. Au clavier, où parcourir le menu suffit à choisir, ou si le navigateur bloque l'onglet, propose un lien. */
  const earth = (ask: boolean) => {
    const tab = ask ? null : window.open(EARTH_PROJECT, '_blank');
    if (tab) { tab.opener = null; return say(''); }
    note.replaceChildren(h('a', { href: EARTH_PROJECT, target: '_blank', rel: 'noopener', onclick: () => say('') }, `${tr('Ouvrir Google Earth')} ${OUT}`), h('br'), tr('Les bouteilles publiques que leur auteur laisse voir sur Google, dans un autre onglet.'));
    note.hidden = false;
  };
  const picker = (key: string) => {
    let typed = false;
    const select = h('select', { 'aria-label': tr('Affichage de la carte'), onkeydown: () => { typed = true; }, onpointerdown: () => { typed = false; }, onchange: () => {
      if (select.value !== EARTH) return void show(key, select.value as Kind);
      select.value = shown;
      earth(typed);
    } }, ...KINDS.map(([k, text]) => h('option', { value: k }, text)), h('option', { value: EARTH }, `${tr('Voir sur Google Earth')} ${OUT}`));
    select.value = shown;
    bar.classList.add('fait');
    bar.replaceChildren(select);
  };

  const show = async (key: string, kind: Kind): Promise<void> => {
    const mine = ++asked;
    say(kind === '3d' && !relief ? tr('La vue 3D se charge…') : '');
    if (kind === 'simple') {
      localStorage.removeItem(CONSENT);
      shown = kind;
      swap(coast);
      return offer(key);
    }
    try {
      // Google n'annonce une clé refusée qu'après avoir affiché la carte.
      (window as unknown as { gm_authFailure: () => void }).gm_authFailure = () => {
        asked++; flat = relief = null; shown = 'simple';
        swap(coast, false);
        // Google garde son refus jusqu'au prochain chargement de la page.
        broken(() => location.reload());
      };
      if (kind === '3d') {
        const made = await (relief ??= globe(key, ev, view.sight(), () => {
          void relief?.then((r) => r.el.remove());
          relief = null;
          if (shown === '3d') void show(key, lastFlat()).then(() => say(tr('La vue 3D n\'est pas disponible sur cet appareil.')));
        }));
        if (mine !== asked) return;
        swap(made);
      } else {
        const made = (flat ??= await googleMap(key, ev, kind));
        if (mine !== asked) return;
        made.setType(kind);
        swap(made);
        localStorage.setItem(CHOICE, kind);
      }
      shown = kind;
      say('');
    } catch (e) {
      if (mine !== asked) return;
      if (kind === '3d') relief = null;
      say(kind === '3d' ? tr('La vue 3D ne se charge pas. Réessaie plus tard.') : (e as Error).message);
      if (shown === 'simple') return;
    }
    picker(key);
  };
  const start = (): Promise<void> => getConfig().then(({ google_maps_key: key }) => {
    if (!key) return unavailable();
    say('');
    bar.hidden = false;
    offer(key);
    if (localStorage.getItem(CONSENT)) return wanted ? open3d(key) : show(key, lastFlat());
    // Hors ligne, la carte simple est prévue : pas de message de panne.
  }).catch(() => { if (navigator.onLine) broken(() => void start()); });
  requestAnimationFrame(() => { if (wanted) view.look(wanted); });
  void start();

  return {
    el,
    setMarkers(m, s) { state.markers = m; state.selected = s; view.setMarkers(m, s); },
    setUser(p) { state.user = p; view.setUser(p); },
    setTrace(l) { state.trace = l; view.setTrace?.(l); },
    center(p, z) { view.center(p, z); },
    sight: () => view.sight(),
    look(s) { view.look(s); },
  };
}
