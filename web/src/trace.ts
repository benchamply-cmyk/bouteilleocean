import { DELAY, pointsOf, type MyTrace, type SharedTrace } from '../../core/trace.ts';
import { frame } from '../../core/geo.ts';
import { tr } from '../../core/langue.ts';
import { api, session } from './api.ts';
import { day, fill, h, sureButton } from './dom.ts';
import { shareButton } from './partager.ts';
import { traceThing } from '../../core/partage.ts';
import { chooseMap } from './fond.ts';
import { locate } from './position.ts';

/** Trace du compte connecté, ou null. */
export const myTrace = async (): Promise<MyTrace | null> => (session.get() ? (await api<{ trace: MyTrace | null }>('GET', '/trace')).trace : null);

/** Réglages de la trace, dans « Mes bouteilles ». Rien ne s'affiche tant que le compte n'en a pas. */
export function traceBox(): HTMLElement {
  const box = h('section'), error = h('p.erreur', { role: 'alert' });
  const act = async (method: string, path: string, body?: unknown) => {
    error.textContent = '';
    try { await api(method, path, body); await load(); } catch (e) { error.textContent = (e as Error).message; }
  };
  const here = async () => {
    error.textContent = tr('Recherche de ta position…');
    try { const p = await locate(); await act('POST', '/trace/points', { points: [[p.lat, p.lon, Math.floor(Date.now() / 1000)]] }); } catch (e) { error.textContent = (e as Error).message; }
  };
  const draw = (t: MyTrace | null) => fill(box, ...(t ? [
    h('h2', {}, tr('La trace de mon bateau')),
    h('p.doux', {}, tr`Mise à jour le ${day(t.updated_at)}. ${t.secret ? tr('Toute personne qui a le lien peut la voir.') : tr('Toi seul la vois, sur la carte, une fois ton compte connecté.')}`),
    t.secret ? h('p.doux', {}, t.delay ? tr`Le lien ne montre pas les ${t.delay} derniers jours.` : tr('Le lien montre aussi ta dernière position.')) : null,
    h('div.actions', {}, h('button.contour', { type: 'button', onclick: () => void here() }, tr('Ajouter ma position'))),
    h('div.actions', {}, ...(t.secret
      ? [shareButton(() => traceThing(location.origin, t.secret!)), h('button.contour', { type: 'button', onclick: () => void act('DELETE', '/trace/partage') }, tr('Arrêter le partage'))]
      : [h('button.contour', { type: 'button', onclick: () => void act('POST', '/trace/partage', { delay: DELAY }) }, tr`Créer un lien, avec ${DELAY} jours de retard`),
        h('button.contour', { type: 'button', onclick: () => void act('POST', '/trace/partage', { delay: 0 }) }, tr('Créer un lien, sans retard'))])),
    sureButton(tr('Retirer ma trace'), tr('Effacer la trace et son lien ?'), () => act('DELETE', '/trace')), error] : []));
  const load = async () => draw(await myTrace());
  void load().catch(() => {});
  return box;
}

/** Page ouverte par un lien de partage, sans compte. */
export function tracePage(secret?: string): HTMLElement {
  const page = h('main.page.lettre', {}, h('p.doux', {}, tr('La trace arrive…')));
  api<SharedTrace>('GET', `/trace/${secret}`).then((t) => {
    const map = chooseMap({}), points = pointsOf(t);
    fill(page, h('h1', {}, t.name ? tr`Le trajet de ${t.name}` : tr('Un trajet en mer')),
      points.length ? h('p.doux', {}, tr`Du ${day(t.from!)} au ${day(t.to!)}. Trait plein : trajet mesuré. Pointillé : trajet estimé.`, ' ', tr('Touche la carte pour passer au globe 3D.')) : h('p', {}, tr('Rien à montrer pour l\'instant.')),
      t.delay ? h('p.doux', {}, tr`Les ${t.delay} derniers jours ne sont pas montrés.`) : null,
      h('div.carte-lettre.trajet', {}, map.el), h('a', { href: '/carte' }, tr('Voir la carte des bouteilles')));
    map.setTrace?.(t.lines);
    if (points.length) requestAnimationFrame(() => map.look(frame(points)));
  }).catch((e: Error) => fill(page, h('h1', {}, tr('Trace introuvable')), h('p', { role: 'alert' }, e.message), h('a', { href: '/carte' }, tr('Voir la carte des bouteilles'))));
  return page;
}
