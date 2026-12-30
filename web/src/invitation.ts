import { getConfig, session } from './api.ts';
import { h } from './dom.ts';

/** Pendant la bêta, seules les adresses invitées ont un compte. À dire avant d'écrire, pas au moment de jeter. Vide pour une personne connectée, ou une fois la bêta finie. */
export function inviteNote(text: string): HTMLElement {
  const box = h('p.invitation', { hidden: true }, text);
  if (!session.get()) void getConfig().then((c) => { box.hidden = !c.beta; }).catch(() => {});
  return box;
}
