// La bouteille qui redevient sable, jouée une seule fois, quand on la trouve : l'écran se trouble, le film passe, le message apparaît dessous.
import { OPENING } from '../../core/ouverture.ts';
import { tr } from '../../core/langue.ts';
import { h } from './dom.ts';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

let film: Promise<string | null> | null = null;
/** Charge le film d'avance, dès que la bouteille devient ouvrable. Un échec se retente à la prochaine ouverture. */
export function loadFilm(): Promise<string | null> {
  if (calm()) return Promise.resolve(null);
  return (film ??= fetch('/films/ouverture.mp4').then(async (r) => { if (!r.ok) throw new Error(); return URL.createObjectURL(await r.blob()); }).catch(() => { film = null; return null; }));
}

/** Joue l'ouverture par-dessus la page. `show` met le message en place, une seule fois, quand la feuille couvre l'écran, si on passe, ou si le film manque. */
export async function breakOpen(show: () => void): Promise<void> {
  let shown = false, skip = () => {};
  const once = () => { if (!shown) { shown = true; show(); } };
  const skipped = new Promise<void>((ok) => { skip = ok; });
  const video = h('video', { muted: true, playsInline: true, disablePictureInPicture: true, tabIndex: -1, 'aria-hidden': 'true' });
  const button = h('button', { type: 'button' }, tr('Passer')), stage = h('div.bris', { onclick: () => skip() }, video, button);
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape') skip(); };
  addEventListener('keydown', keys); addEventListener('popstate', skip);
  document.body.append(stage);
  try {
    if (calm()) { button.remove(); stage.classList.add('feuille-pleine'); await wait(OPENING.fade); return; }
    button.focus({ preventScroll: true });
    requestAnimationFrame(() => stage.classList.add('trouble'));
    const [src] = await Promise.race([Promise.all([Promise.race([loadFilm(), wait(OPENING.blur + OPENING.patience).then(() => null)]), wait(OPENING.blur)]), skipped.then(() => [null])]);
    if (!src) return;
    video.src = src;
    // Une lecture refusée, par exemple en économie d'énergie sur iPhone, laisse place au message.
    if (!await Promise.race([video.play().then(() => true, () => false), wait(OPENING.patience).then(() => false), skipped.then(() => false)])) return;
    stage.classList.add('joue');
    await Promise.race([skipped, wait(OPENING.full)]);
    stage.classList.add('feuille-pleine');
    await Promise.race([skipped, wait(OPENING.film - OPENING.full)]);
  } finally {
    removeEventListener('keydown', keys); removeEventListener('popstate', skip);
    once();
    stage.classList.add('fini');
    setTimeout(() => { stage.remove(); video.removeAttribute('src'); video.load(); }, OPENING.fade);
  }
}
