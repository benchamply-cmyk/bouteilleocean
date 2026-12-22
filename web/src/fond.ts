import { getConfig } from './api.ts';
import { h } from './dom.ts';
import { googleMap } from './google.ts';
import { CoastMap, type MapEvents, type MapView, type Marker } from './map.ts';
import type { Point } from '../../core/geo.ts';

const CONSENT = 'carte-google';

/** Carte du site, remplacée par Google Maps (vue satellite) si la personne l'accepte. Le choix est retenu. */
export function chooseMap(ev: MapEvents): MapView {
  const el = h('div.fond');
  let view: MapView = new CoastMap(ev);
  const state = { markers: [] as Marker[], selected: undefined as string | undefined, user: null as Point | null, center: null as [Point, number?] | null };
  const note = h('p.avis', { role: 'status', hidden: true });
  const bar = h('div.choix-carte', { hidden: true });
  el.append(view.el, bar, note);

  const swap = (next: MapView) => {
    view = next;
    el.replaceChildren(view.el, bar, note);
    view.setMarkers(state.markers, state.selected);
    view.setUser(state.user);
    if (state.center) view.center(...state.center);
  };
  const useGoogle = async (key: string) => {
    try {
      swap(await googleMap(key, ev, () => {
        localStorage.removeItem(CONSENT);
        swap(new CoastMap(ev));
        bar.hidden = true;
        note.textContent = 'Google Maps est indisponible. Voici la carte simple.';
        note.hidden = false;
      }));
      bar.classList.add('fait');
      bar.replaceChildren(h('button', { type: 'button', onclick: () => { localStorage.removeItem(CONSENT); location.reload(); } }, 'Carte simple'));
    } catch (e) {
      note.textContent = (e as Error).message;
      note.hidden = false;
    }
  };
  void getConfig().then(({ google_maps_key: key }) => {
    if (!key) return;
    bar.hidden = false;
    if (localStorage.getItem(CONSENT)) return useGoogle(key);
    bar.append(h('p', {}, 'Voir les bouteilles sur Google Maps ? Google recevra ton adresse IP et tes déplacements sur la carte.'), h('button', { type: 'button', onclick: () => { localStorage.setItem(CONSENT, '1'); void useGoogle(key); } }, 'Ouvrir Google Maps'));
  }).catch(() => {});

  return {
    el,
    setMarkers(m, s) { state.markers = m; state.selected = s; view.setMarkers(m, s); },
    setUser(p) { state.user = p; view.setUser(p); },
    center(p, z) { state.center = [p, z]; view.center(p, z); },
  };
}
