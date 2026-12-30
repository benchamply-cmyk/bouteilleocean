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

/** Code d'invitation, avec l'adresse. Il ne sert qu'à créer un compte pendant la bêta. Rempli d'avance, il se montre sans attendre le serveur. */
export function inviteField(code: string): { box: HTMLElement; value: () => { invitation?: string } } {
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, value: code });
  const box = h('label.champ', { hidden: !code }, tr('Code d\'invitation, pour créer ton compte'), input, h('span.doux', {}, tr('Déjà un compte ? Laisse ce champ vide.')));
  void getConfig().then((c) => { box.hidden = !c.beta; }).catch(() => {});
  return { box, value: () => { const invitation = inviteCode(input.value); return invitation ? { invitation } : {}; } };
}
