import { inviteText } from '../../core/invitation.ts';
import { tr } from '../../core/langue.ts';
import type { Invited } from '../../core/types.ts';
import { api } from './api.ts';
import { fill, h, sureButton } from './dom.ts';

/** Dans « Mon compte », pour les comptes de modération : l'invitation à partager. Vide une fois l'inscription ouverte à tous. */
export function inviteBox(): HTMLElement {
  const box = h('section'), error = h('p.erreur', { role: 'alert' });
  const show = (all: Invited): void => {
    if (!all.invitation) return box.replaceChildren();
    const { invitation: i, codes } = all;
    const share = h('button.bouton', { type: 'button', onclick: async () => {
      if ('share' in navigator) return void navigator.share({ text: inviteText(i) }).catch(() => {});
      try { await (navigator as Navigator).clipboard.writeText(inviteText(i)); share.textContent = tr('Invitation copiée'); } catch { /* le code et le lien restent à l'écran */ }
    } }, tr('Partager l\'invitation'));
    fill(box, h('h2', {}, tr('Inviter mes proches')), h('p.code', {}, i.code), h('p.doux', {}, i.url),
      h('p.doux', {}, tr`Ce code ne périme pas et reste le même à chaque nouvelle version. Comptes créés : ${i.accounts} sur ${i.max}.`), h('p.doux', {}, tr`Demandes de code des sept derniers jours : ${codes.code} parties, ${codes.sans} sans invitation, ${codes.panne} en panne.`), error, share,
      sureButton(tr('Changer de code'), tr('Couper l\'ancien code et son lien ?'), () => api<Invited>('POST', '/moderation/invitation').then(show).catch((e: Error) => { error.textContent = e.message; })));
  };
  void api<Invited>('GET', '/moderation/invitation').then(show).catch(() => {});
  return box;
}
