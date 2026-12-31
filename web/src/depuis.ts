import { countsAt, dateOf, dayOf, dotsAt, firstDay, steps, TEINTE, type Depuis } from '../../core/depuis.ts';
import { LOCALE, tr } from '../../core/langue.ts';
import { api } from './api.ts';
import { day, h } from './dom.ts';
import type { MapView } from './map.ts';

/** Toutes les bouteilles depuis le début : le nombre, les petits points, et la carte qui se remplit. */
export async function sinceBox(map: Pick<MapView, 'setDots'>): Promise<{ el: HTMLElement; stop: () => void }> {
  const d = await api<Depuis>('GET', '/carte/depuis'), first = firstDay(d), today = dayOf(Date.now());
  if (first === null) return { el: h('p', {}, tr('Pas encore de bouteille ici.')), stop: () => {} };
  const n = (v: number) => v.toLocaleString(LOCALE), dot = (color: string) => h('span.point', { style: `background:${color}`, 'aria-hidden': 'true' });
  const total = h('h2'), when = h('p.doux'), thrown = h('span'), opened = h('span');
  const slider = h('input', { type: 'range', min: String(first), max: String(today), value: String(today), 'aria-label': tr('Jour montré'), oninput: () => { stop(); show(Number(slider.value)); } });
  let timer = 0;
  const show = (at: number) => {
    const c = countsAt(d, at);
    map.setDots?.(dotsAt(d, at));
    slider.value = String(at); slider.setAttribute('aria-valuetext', day(dateOf(at)));
    total.textContent = c.thrown > 1 ? tr`${n(c.thrown)} bouteilles jetées` : tr`${n(c.thrown)} bouteille jetée`;
    thrown.textContent = tr`Jetée`;
    opened.textContent = tr`Ouverte (${n(c.opened)})`;
    when.textContent = at >= today ? tr`Depuis le ${day(dateOf(first))}.` : tr`Le ${day(dateOf(at))}.`;
  };
  const stop = () => { clearInterval(timer); timer = 0; replay.textContent = tr('Rejouer depuis le début'); };
  const replay = h('button.bouton', { type: 'button', onclick: () => {
    if (timer) return stop();
    const list = steps(first, today);
    let i = 0;
    show(list[0]);
    replay.textContent = tr('Arrêter');
    timer = window.setInterval(() => { if (++i >= list.length || !replay.isConnected) return stop(); show(list[i]); }, 150);
  } });
  stop();
  show(today);
  return { stop, el: h('div.depuis', {}, total, when, h('ul.legende', {}, h('li', {}, dot(TEINTE.jetee), thrown), h('li', {}, dot(TEINTE.ouverte), opened)), slider, h('div.actions', {}, replay),
    h('p.doux', {}, tr('Les bouteilles privées comptent dans le total, mais leur lieu ne se montre jamais. Une bouteille terminée garde un point, sans son lieu exact.'))) };
}
