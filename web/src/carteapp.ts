/** « Notre Carte » dans l'app : la même que sur le site, dans une page gardée dans l'app et qui ne demande rien au réseau. Construite par scripts/carte-app.mjs. */
import { setLoader } from './atlas.ts';
import { CoastMap, DONE_URL, givePicture, PIN_URL } from './map.ts';
import type { GlobeEvent, GlobeState } from '../../core/globe.ts';

const w = window as unknown as { ReactNativeWebView?: { postMessage(text: string): void }; boGlobe?: (s: GlobeState) => void; boFichier?: (name: string, part: string, last: boolean) => void };
const tell = (e: GlobeEvent) => w.ReactNativeWebView?.postMessage(JSON.stringify(e));

// Les fichiers viennent de l'app, par morceaux.
const asked = new Map<string, { text: string; done: (b: ArrayBuffer) => void }>();
w.boFichier = (name, part, last) => {
  const a = asked.get(name);
  if (!a) return;
  a.text += part;
  if (!last) return;
  asked.delete(name);
  const raw = atob(a.text), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  a.done(bytes.buffer);
};
const load = (name: string) => new Promise<ArrayBuffer>((done) => { asked.set(name, { text: '', done }); tell({ t: 'fichier', name }); });
setLoader(load);

const font = async (family: string, file: string, look: FontFaceDescriptors) => { document.fonts.add(await new FontFace(family, await load(`polices/${file}.woff2`), look).load()); };
const image = async (src: string) => {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([await load(src.slice(1))], { type: 'image/png' }));
  await img.decode();
  givePicture(src, img);
};

/** Fin d'un geste : l'app apprend où la carte regarde, une fois les doigts levés. */
let timer = 0, flown = 0, map: CoastMap | null = null, shown = false;
const moved = () => {
  clearTimeout(timer);
  timer = window.setTimeout(() => { if (map!.held()) moved(); else tell({ t: 'lieu', ...map!.sight() }); }, 180);
};
w.boGlobe = (s) => {
  const first = !map;
  map ??= new CoastMap({ onSelect: (id) => tell({ t: 'bouteille', id }), onStack: (ids) => tell({ t: 'groupe', ids }), onPick: (p) => tell({ t: 'point', p }), onMove: moved });
  if (first) document.body.append(map.el);
  map.setApp(s.pad ?? { top: 0, bottom: 0 }, !!s.dark);
  if (first) map.look(s.sight);
  map.setMarkers(s.markers); map.setTrace(s.trace ?? []); map.setDots(s.dots ?? []); map.setUser(s.user ?? null);
  if (s.fly && s.fly.n !== flown) { flown = s.fly.n; if (!s.fly.ms || !map.held()) map.fly(s.fly, s.fly.ms); }
  // Montrée une fois le relief d'ensemble dessiné, ou au plus tard au bout d'une seconde et demie.
  if (first) { const t0 = performance.now(), wait = () => { if (shown) return; if (map!.ready() || performance.now() - t0 > 1500) { shown = true; tell({ t: 'affiche' }); } else setTimeout(wait, 50); }; wait(); }
};
Promise.all([font('IM Fell English', 'im-fell-400-italique', { style: 'italic' }), font('IM Fell English SC', 'im-fell-sc-400', {}), font('Alegreya Sans', 'alegreya-sans-700', { weight: '700' }), image(PIN_URL), image(DONE_URL)])
  .then(() => tell({ t: 'pret' }), () => tell({ t: 'echec' }));
