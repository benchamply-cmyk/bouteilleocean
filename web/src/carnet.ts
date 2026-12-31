import { h } from './dom.ts';
import { tip } from './bulles.ts';
import { markMenu } from './nouvelles.ts';
import { tr } from '../../core/langue.ts';

/** Haut du carnet de bord, commun à ses deux pages : ce que j'ai trouvé, et ce que j'ai jeté. */
export function logbookHead(part: 'trouvees' | 'jetees'): HTMLElement {
  const thrown = h('a', { href: '/mes-bouteilles', 'aria-current': part === 'jetees' ? 'page' : undefined }, tr('Jetées'));
  void markMenu(thrown, tr('Jetées')).catch(() => {});
  const el: HTMLElement = h('div.bloc', {}, h('h1', {}, tr('Carnet de\u00a0bord')),
    h('nav.segment', { 'aria-label': tr('Carnet') }, h('a', { href: '/passeport', 'aria-current': part === 'trouvees' ? 'page' : undefined }, tr('Trouvées')), thrown));
  setTimeout(() => { if (el.isConnected) tip('carnet', [el.closest<HTMLElement>('.page') ?? el]); }, 700);
  return el;
}
