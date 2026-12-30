import { api, getConfig, session } from './api.ts';
import { deviceName } from './appareils.ts';
import { fill, h } from './dom.ts';
import { again, go } from './nav.ts';
import type { Access, Entered, Mode, Ticket } from '../../core/types.ts';
import { LANG, tr } from '../../core/langue.ts';

/** Preuve gardée par cet onglet entre le départ chez Google ou Apple et le retour : sans elle, le billet du retour ne sert à rien. */
const TRIP = 'connexion-externe';
type Trip = { proof: string; back: string; link: boolean };
export type Outside = 'apple' | 'google';

export const modes = (): Promise<Mode[]> => getConfig().then((c) => c.login ?? []).catch(() => []);
export const nameOf = (m: Mode): string => ({ telephone: tr('Téléphone'), apple: tr('Apple'), google: tr('Google') })[m];
export const withLabel = (m: Outside): string => (m === 'apple' ? tr('Continuer avec Apple') : tr('Continuer avec Google'));

export async function depart(who: Outside, back: string, link = false): Promise<void> {
  const r = await api<{ url: string; proof: string }>('POST', '/auth/depart', { with: who, link, lang: LANG });
  sessionStorage.setItem(TRIP, JSON.stringify({ proof: r.proof, back, link } satisfies Trip));
  location.href = r.url;
}

/** Retour de Google ou d'Apple : null si la page n'en vient pas. L'adresse est nettoyée aussitôt. */
export function comeBack(): { back: string; swap: ((more?: object) => Promise<Ticket>) | null } | null {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!q.has('billet') && !q.has('refus')) return null;
  history.replaceState(null, '', location.pathname);
  let trip: Trip | null = null;
  try { trip = JSON.parse(sessionStorage.getItem(TRIP) ?? 'null') as Trip | null; } catch { /* mémoire illisible : on recommence */ }
  sessionStorage.removeItem(TRIP);
  const billet = q.get('billet');
  return { back: trip?.back ?? '/mes-bouteilles', swap: billet && trip ? (more = {}) => api<Ticket>('POST', '/auth/billet', { billet, proof: trip.proof, lang: LANG, device: deviceName(), ...more }) : null };
}

export const isEntered = (t: Ticket): t is Entered => 'token' in t;

/** Dans « Mon compte » : ajouter ou retirer un téléphone, Google ou Apple. Rien ne paraît tant que le serveur n'en propose aucun. */
export function accessBox(): HTMLElement {
  const box = h('div'), error = h('p.erreur', { role: 'alert' }), form = h('div');
  const run = (act: () => Promise<unknown>) => async () => { error.textContent = ''; try { await act(); } catch (e) { error.textContent = (e as Error).message; } };
  const load = async (): Promise<void> => {
    const a = await api<Access>('GET', '/me/acces');
    const all = (['telephone', 'apple', 'google'] as Mode[]).filter((m) => a.offered.includes(m) || a.linked.includes(m));
    form.replaceChildren();
    if (all.length) fill(box, h('h3', {}, tr('Autres façons de me connecter')), h('ul.miennes', {}, ...all.map((m) => h('li', {}, h('span', {}, h('strong', {}, nameOf(m))),
      a.linked.includes(m) ? h('button.lien', { type: 'button', onclick: run(async () => { await api('DELETE', `/me/acces/${m}`); await load(); }) }, tr('Retirer'))
        : h('button.lien', { type: 'button', onclick: run(async () => { if (m === 'telephone') askPhone(); else await depart(m, '/mes-bouteilles', true); }) }, tr('Ajouter'))))), form, error);
  };
  const askPhone = () => {
    const phone = h('input', { type: 'tel', autocomplete: 'tel', required: true });
    const code = h('input.code', { inputMode: 'numeric', autocomplete: 'one-time-code', required: true, maxLength: 7 });
    const send = (e: Event, act: () => Promise<unknown>) => { e.preventDefault(); void run(act)(); };
    fill(form, h('form', { onsubmit: (e: Event) => send(e, async () => {
      await api('POST', '/me/acces/telephone/code', { email: phone.value, lang: LANG });
      fill(form, h('form', { onsubmit: (x: Event) => send(x, async () => { await api('POST', '/me/acces/telephone', { email: phone.value, code: code.value }); await load(); }) },
        h('label.champ', {}, tr('Code à 6 chiffres'), code), h('button.bouton', { type: 'submit' }, tr('Continuer'))));
      code.focus();
    }) }, h('label.champ', {}, tr('Numéro de téléphone'), phone), h('button.bouton', { type: 'submit' }, tr('Recevoir un code par SMS'))));
    phone.focus();
  };
  if (session.get()) void load().catch(() => {});
  return box;
}

/** Fin d'un ajout depuis « Mon compte ». */
export const linked = (back: string): void => { if (location.pathname === back) again(); else go(back); };
