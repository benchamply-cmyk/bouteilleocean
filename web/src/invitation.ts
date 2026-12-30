import { getConfig, session } from './api.ts';
import { h } from './dom.ts';
import { inviteCode } from '../../core/invitation.ts';
import { tr } from '../../core/langue.ts';

/** Pendant la bêta, seules les adresses invitées ont un compte. À dire avant d'écrire, pas au moment de jeter. Vide pour une personne connectée, ou une fois la bêta finie. */
export function inviteNote(text: string): HTMLElement {
  const box = h('p.invitation', { hidden: true }, text);
  if (!session.get()) void getConfig().then((c) => { box.hidden = !c.beta; }).catch(() => {});
  return box;
}

/** Code d'invitation, demandé seulement à la création d'un compte arrivé sans lien d'invitation. */
export function inviteField(code: string): { box: HTMLElement; value: () => string } {
  const input = h('input', { type: 'text', required: true, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, value: code });
  return { box: h('label.champ', {}, tr('Ton invitation'), input, h('span.doux', {}, tr('Colle le lien ou le code que tu as reçu.'))), value: () => inviteCode(input.value) };
}
