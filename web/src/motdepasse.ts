import { api } from './api.ts';
import { h } from './dom.ts';
import { tr } from '../../core/langue.ts';

const MIN = 10;

/**
 * Choix d'un mot de passe. L'adresse est dans le formulaire pour que le navigateur ou le gestionnaire enregistre les deux ensemble.
 * `old` : demander aussi le mot de passe actuel, sur un appareil connecté depuis longtemps.
 */
export function passwordForm(email: string, old: boolean, done: () => void): HTMLElement {
  const error = h('p.erreur', { role: 'alert' });
  const user = h('input', { type: 'text', name: 'username', autocomplete: 'username', value: email, readOnly: true });
  const now = h('input', { type: 'password', name: 'current-password', autocomplete: 'current-password', required: true });
  const next = h('input', { type: 'password', name: 'new-password', autocomplete: 'new-password', required: true, minLength: MIN });
  const b = h('button.bouton', { type: 'submit' }, tr('Enregistrer le mot de passe'));
  return h('form', { onsubmit: async (e: Event) => {
    e.preventDefault(); b.disabled = true; error.textContent = '';
    try { await api('PUT', '/me/password', { password: next.value, ...(old ? { old: now.value } : {}) }); done(); } catch (x) { error.textContent = (x as Error).message; }
    b.disabled = false;
  } }, h('label.champ', {}, tr('E-mail ou numéro de téléphone'), user), old ? h('label.champ', {}, tr('Mot de passe actuel'), now) : null,
  h('label.champ', {}, tr`Nouveau mot de passe, ${MIN} caractères au moins`, next), error, b);
}

/** Dans « Mon compte ». Un compte simple choisit tout de suite son mot de passe ; sinon, ou s'il est oublié, un code par e-mail le permet. */
export function passwordBox(email: string, has: boolean, simple: boolean): HTMLElement {
  const box = h('div');
  const phone = !email.includes('@'), byCode = phone ? null : h('a', { href: '/connexion?code=1&retour=/mes-bouteilles' }, has ? tr('Mot de passe oublié') : tr('Choisir un mot de passe'));
  const done = () => box.replaceChildren(h('p', { role: 'status' }, tr('Mot de passe enregistré. Tes autres appareils sont déconnectés.')));
  const open = h('button.lien', { type: 'button', onclick: () => box.replaceChildren(phone ? h('p.doux', {}, tr('Avec un numéro seul, un mot de passe oublié ne se retrouve pas : note-le bien.')) : '', passwordForm(email, has, done), has && byCode ? byCode : '') }, has ? tr('Changer de mot de passe') : tr('Ajouter un mot de passe'));
  if (simple) box.append(h('p.doux', {}, tr('Ton compte s\'ouvre avec ton e-mail ou ton numéro, sans rien d\'autre. Un mot de passe le protège.')));
  box.append(has || simple || !byCode ? open : byCode);
  return box;
}
