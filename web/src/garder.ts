import { askCopy, firstOffer, flushCopies, lastChoice, waitingCopies, type Format, type What } from '../../core/garder.ts';
import { api, session } from './api.ts';
import { fill, h } from './dom.ts';
import { waiting } from './horsligne.ts';
import { LANG, tr } from '../../core/langue.ts';

let sheet: HTMLElement | null = null;
/** Referme la fenêtre, par exemple quand une autre bouteille s'affiche. */
export const closeKeep = (): void => { sheet?.remove(); sheet = null; };

/** Fenêtre en bas de l'écran. Elle ne bloque rien : le message se lit derrière. Changer de page l'enlève. */
function show(what: What, asked: boolean, back?: HTMLElement): void {
  closeKeep();
  const box = h('section.garder', { role: 'dialog', 'aria-labelledby': 'garder-titre', onkeydown: (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); } });
  const leave = () => { closeKeep(); back?.focus(); };
  const title = (text: string) => h('strong.garder-titre', { id: 'garder-titre', tabIndex: -1 }, text);
  const form = () => {
    const last = lastChoice(localStorage), ref = crypto.randomUUID();
    let format: Format = last.format;
    const email = h('input', { type: 'email', required: true, autocomplete: 'email', maxLength: 254, value: last.email });
    if (!last.email && session.get()) api<{ email: string }>('GET', '/me').then((m) => { if (!email.value) email.value = m.email; }).catch(() => {});
    const pick = (v: Format, name: string, hint: string) => h('label', {}, h('input', { type: 'radio', name: 'format-copie', checked: v === format, onchange: () => { format = v; } }), h('span', {}, h('strong', {}, name), ' ', h('small', {}, hint)));
    const error = h('p.erreur', { role: 'alert' }), send = h('button.bouton', { type: 'submit' }, tr('Envoyer'));
    fill(box, title(tr('Où envoyer la copie ?')), h('form', { onsubmit: async (e: Event) => {
      e.preventDefault();
      send.disabled = true; error.textContent = '';
      try {
        const done = await askCopy(localStorage, api, { ...what, email: email.value.trim(), format, lang: LANG, ref }, waiting().some((w) => w.draft.id === what.id));
        fill(box, h('p', { role: 'status', tabIndex: -1 }, done === 'envoyee' ? tr`Copie envoyée à ${email.value.trim()}. Si elle n'arrive pas, regarde dans les indésirables.` : tr('La copie est notée. Elle partira au retour du réseau, après la bouteille.')), h('button.lien', { type: 'button', onclick: leave }, tr('Fermer')));
        box.querySelector('p')!.focus();
      } catch (x) { send.disabled = false; error.textContent = (x as Error).message; }
    } }, h('label.champ', {}, tr('Adresse e-mail, la tienne ou une autre'), email),
      h('div.garder-formats', { role: 'radiogroup', 'aria-label': tr('Format') }, pick('pdf', 'PDF', tr('à imprimer')), pick('epub', 'ePub', tr('pour une liseuse'))),
      error, h('div.garder-gestes', {}, send, h('button.lien', { type: 'button', onclick: leave }, tr('Annuler')))));
    box.querySelector<HTMLElement>('#garder-titre')!.focus({ preventScroll: true });
  };
  if (asked) form();
  else fill(box, title(tr('Garder une copie de cette bouteille ?')), h('p.doux', {}, tr('En PDF ou en ePub, envoyée par e-mail.')),
    h('div.garder-gestes', {}, h('button.bouton', { type: 'button', onclick: form }, tr('Oui')), h('button.lien', { type: 'button', onclick: leave }, tr('Non merci'))));
  sheet = box;
  document.getElementById('app')!.append(box);
}

/** Bouton qui reste sur la page d'une bouteille. */
export function keepButton(what: What): HTMLButtonElement {
  const b = h('button.contour', { type: 'button', onclick: () => show(what, true, b) }, tr('Garder une copie'));
  return b;
}
/** Question posée une seule fois par bouteille, après un jet ou une ouverture. */
export function offerCopy(what: What): void { if (firstOffer(localStorage, what)) show(what, false); }

/** Envoie les copies demandées sans réseau, après les bouteilles. */
export const sendCopies = async (): Promise<void> => {
  if (!waitingCopies(localStorage).length) return;
  const work = async () => { await flushCopies(localStorage, api, waiting().map((w) => w.draft.id), !!session.get()); };
  await (navigator.locks ? navigator.locks.request('copies', { ifAvailable: true }, (lock) => (lock ? work() : undefined)) : work());
};
