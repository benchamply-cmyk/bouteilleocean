import { getConfig, session } from './api.ts';
import { h } from './dom.ts';
import { INVITE_SUBJECT } from '../../core/textes.ts';
import { tr } from '../../core/langue.ts';

/** Pendant la bêta, seules les adresses invitées ont un compte. À dire avant d'écrire, pas au moment de jeter. Vide pour une personne connectée, ou une fois la bêta finie. */
export function inviteNote(text: string): HTMLElement {
  const box = h('div.invitation', { hidden: true });
  if (!session.get()) void getConfig().then((c) => {
    if (!c.beta) return;
    box.append(h('p', {}, h('strong', {}, tr('Pas encore invité ?')), ' ', text), c.contact ? h('a', { href: `mailto:${c.contact}?subject=${encodeURIComponent(INVITE_SUBJECT)}` }, tr('Demander une invitation')) : '');
    box.hidden = false;
  }).catch(() => {});
  return box;
}
