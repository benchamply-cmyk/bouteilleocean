import { INSTAGRAM, instagramUrl, MAIL, SITE_NAME, SITE_URL } from '../../core/liens.ts';
import { tr } from '../../core/langue.ts';
import { h } from './dom.ts';

/** Nous suivre et nous écrire, en bas de chaque page. */
export const footLinks = (): HTMLElement[] => [
  ...(INSTAGRAM ? [h('a', { href: instagramUrl(INSTAGRAM), target: '_blank', rel: 'noopener' }, 'Instagram')] : []),
  h('a', { href: `mailto:${MAIL}` }, tr('Nous écrire')), h('a', { href: SITE_URL }, SITE_NAME)];
