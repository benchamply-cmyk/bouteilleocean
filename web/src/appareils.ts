import { api, session } from './api.ts';
import { day, fill, h } from './dom.ts';
import type { Device } from '../../core/types.ts';
import { go } from './nav.ts';
import { tr } from '../../core/langue.ts';

/** « Safari · Mac » : assez pour reconnaître un appareil, rien de plus précis. */
export function deviceName(ua = navigator.userAgent): string {
  const on = [['iPhone', /iPhone/], ['iPad', /iPad/], ['Android', /Android/], ['Mac', /Macintosh/], ['Windows', /Windows/], ['Linux', /Linux/]] as [string, RegExp][];
  const by = [['Edge', /Edg/], ['Firefox', /Firefox|FxiOS/], ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/]] as [string, RegExp][];
  return [by, on].map((l) => l.find(([, re]) => re.test(ua))?.[0]).filter(Boolean).join(' · ');
}

const member = async (): Promise<boolean> => (await api<{ member: boolean }>('GET', '/auth/session')).member;

/** Met la clé dans le cookie, puis l'oublie seulement si le serveur reconnaît bien le navigateur sans elle. */
export async function protect(): Promise<void> {
  const token = session.token();
  if (!token) return;
  try {
    await api('POST', '/auth/cookie', { device: deviceName() });
    const r = await fetch('/api/auth/session', { headers: { 'X-BO': '1' } });
    if (r.ok && ((await r.json()) as { member?: boolean }).member === true && session.token() === token) session.trust();
  } catch { /* la clé reste où elle est, nouvel essai à la prochaine visite */ }
}

/** Au démarrage. Vrai si la page vient d'apprendre qu'elle est connectée. */
export async function recover(): Promise<boolean> {
  if (session.token()) { await protect(); return false; }
  if (!session.unknown()) return false;
  const yes = await member().catch(() => null);
  if (yes === null || !session.unknown()) return false;
  if (yes) session.trust(); else session.set(null);
  return yes;
}

/** Appareils connectés au compte, dans « Mon compte ». */
export function devicesBox(): HTMLElement {
  const box = h('div');
  const error = h('p.erreur', { role: 'alert' });
  const act = (path: string, here: boolean) => async () => {
    error.textContent = '';
    try { await api('DELETE', path); if (here) { session.set(null); go('/connexion'); } else await load(); } catch (e) { error.textContent = (e as Error).message; }
  };
  const load = async (): Promise<void> => {
    const { sessions } = await api<{ sessions: Device[] }>('GET', '/me/sessions');
    fill(box, h('h3', {}, tr('Appareils connectés')), h('ul.miennes', {}, ...sessions.map((s) => h('li', {}, h('span', {}, h('strong', {}, s.device || tr('Appareil sans nom')),
      h('span.detail', {}, s.current ? tr('Cet appareil') : s.seen_at ? tr`Utilisé le ${day(s.seen_at)}` : tr('Pas utilisé récemment'))),
      s.current ? null : h('button.lien', { type: 'button', onclick: act(`/me/sessions/${s.id}`, false) }, tr('Déconnecter'))))),
      error, sessions.length > 1 ? h('button.contour', { type: 'button', onclick: act('/me/sessions', false) }, tr('Déconnecter tous les autres')) : null);
  };
  void load().catch(() => {});
  return box;
}
