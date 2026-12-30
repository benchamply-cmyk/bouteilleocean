import { getConfig } from './api.ts';
import { h } from './dom.ts';
import { globe } from './globe.ts';
import { go } from './nav.ts';
import type { MapView } from './map.ts';
import type { GlobeEvent, GlobeState } from '../../core/globe.ts';

type Bridge = { ReactNativeWebView?: { postMessage(text: string): void }; boGlobe?: (s: GlobeState) => void };

/** Vue 3D montrée à l'intérieur de l'app, sans menu. L'app donne les bouteilles, déjà filtrées et sans celles des personnes bloquées. */
export function globePage(): HTMLElement {
  const w = window as unknown as Bridge, page = h('main.globe-app');
  const app = w.ReactNativeWebView;
  // Hors de l'app, cette page n'a rien à montrer. Dans l'app, choisir « Google Earth » vaut accord, comme le dit son menu.
  if (!app) { queueMicrotask(() => go('/carte')); return page; }
  const tell = (e: GlobeEvent) => app.postMessage(JSON.stringify(e));
  let view: Promise<MapView> | null = null;
  const fail = () => tell({ t: 'echec' });
  w.boGlobe = (s) => {
    if (view) return void view.then((v) => { v.setMarkers(s.markers); v.setTrace?.(s.trace ?? []); }).catch(() => {});
    view = getConfig().then(({ google_maps_key: key }) => {
      if (!key) throw new Error('clé absente');
      return globe(key, {
        onSelect: (id) => tell({ t: 'bouteille', id }), onStack: (ids) => tell({ t: 'groupe', ids }), onPick: (p) => tell({ t: 'point', p }),
        onMove: () => void view!.then((v) => tell({ t: 'lieu', ...v.sight() })),
      }, s.sight, fail);
    });
    (window as unknown as { gm_authFailure: () => void }).gm_authFailure = fail;
    view.then((v) => { page.replaceChildren(v.el); v.setMarkers(s.markers); v.setTrace?.(s.trace ?? []); tell({ t: 'affiche' }); }).catch(fail);
  };
  tell({ t: 'pret' });
  return page;
}
