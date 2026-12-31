import { askCopy, coverPreview, firstOffer, flushCopies, lastChoice, STYLES, styleName, waitingCopies, type Format, type What } from '../../core/garder.ts';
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
    let format: Format = last.format, style = last.style;
    const email = h('input', { type: 'email', required: true, autocomplete: 'email', maxLength: 254, value: last.email });
    if (!last.email && session.get()) api<{ email: string }>('GET', '/me').then((m) => { if (!email.value && m.email.includes('@')) email.value = m.email; }).catch(() => {});
    const heading = h('input', { maxLength: 60, value: last.title, placeholder: tr('Celui du style'), oninput: () => draw() }), who = h('input', { maxLength: 60, autocomplete: 'given-name', value: last.name ?? '', oninput: () => { named = true; draw(); } });
    let named = last.name !== undefined;
    if (what.book && !named) api<{ name: string }>('GET', '/me').then((m) => { if (!named) who.value = m.name; }).catch(() => {});
    const preview = coverPreview(api, (c) => { for (const v of STYLES) box.querySelector<HTMLImageElement>(`[data-style=${v}]`)?.setAttribute('src', c[v]); }, LANG);
    const draw = () => preview(named ? who.value.trim() : undefined, heading.value.trim());
    const pick = (v: Format, name: string, hint: string) => h('label', {}, h('input', { type: 'radio', name: 'format-copie', checked: v === format, onchange: () => { format = v; } }), h('span', {}, h('strong', {}, name), ' ', h('small', {}, hint)));
    const error = h('p.erreur', { role: 'alert' }), send = h('button.bouton', { type: 'submit' }, tr('Envoyer'));
    fill(box, title(what.book ? tr('Où envoyer ton recueil ?') : tr('Où envoyer la copie ?')), h('form', { onsubmit: async (e: Event) => {
      e.preventDefault();
      send.disabled = true; error.textContent = '';
      try {
        const done = await askCopy(localStorage, api, { ...what, email: email.value.trim(), format: what.book ? 'epub' : format, ...(what.book ? { style, title: heading.value.trim(), ...(named ? { name: who.value.trim() } : {}) } : {}), lang: LANG, ref }, waiting().some((w) => what.book || w.draft.id === what.id));
        fill(box, h('p', { role: 'status', tabIndex: -1 }, done === 'envoyee' ? what.book ? tr`Recueil envoyé à ${email.value.trim()}. S'il n'arrive pas, regarde dans les indésirables.` : tr`Copie envoyée à ${email.value.trim()}. Si elle n'arrive pas, regarde dans les indésirables.` : what.book ? tr('C\'est noté. Ton recueil partira au retour du réseau, après tes bouteilles.') : tr('La copie est notée. Elle partira au retour du réseau, après la bouteille.')), h('button.lien', { type: 'button', onclick: leave }, tr('Fermer')));
        box.querySelector('p')!.focus();
      } catch (x) { send.disabled = false; error.textContent = (x as Error).message; }
    } }, h('label.champ', {}, tr('Adresse e-mail, la tienne ou une autre'), email),
      what.book ? h('fieldset.garder-styles', {}, h('legend', {}, tr('Choisis son style')), ...STYLES.map((v) => h('label', {}, h('input', { type: 'radio', name: 'style-recueil', checked: v === style, onchange: () => { style = v; } }), h('img', { src: `/images/recueil-${v}.webp`, alt: '', width: 240, height: 320, 'data-style': v }), h('span', {}, styleName(v))))) : null,
      what.book ? h('div.garder-couverture', {}, h('label.champ', {}, tr('Titre'), heading), h('label.champ', {}, tr('Ton prénom'), who)) : null,
      what.book ? h('p.doux', {}, tr('C\'est un ePub : il s\'ouvre dans Livres, ou dans une liseuse.')) : h('div.garder-formats', { role: 'radiogroup', 'aria-label': tr('Format') }, pick('pdf', 'PDF', tr('à imprimer')), pick('epub', 'ePub', tr('pour une liseuse'))),
      error, h('div.garder-gestes', {}, send, h('button.lien', { type: 'button', onclick: leave }, tr('Annuler')))));
    if (what.book) draw();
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
/** Place que la question prend en bas de l'écran, avec la barre d'onglets, en pixels. */
const ROOM = 250;
/** Question posée une seule fois par bouteille, après un jet ou une ouverture. `letter` : elle attend que la fin de cette lettre soit lue, pour ne jamais la cacher. */
export function offerCopy(what: What, letter?: HTMLElement | null): void {
  const ask = () => { if (!sheet && firstOffer(localStorage, what)) show(what, false); };
  if (!letter) return ask();
  let read = 0;
  const timer = setInterval(() => {
    if (!letter.isConnected) return clearInterval(timer);
    read = letter.getBoundingClientRect().bottom <= innerHeight - ROOM ? read + 1 : 0;
    if (read >= 4) { clearInterval(timer); ask(); }
  }, 450);
}

/** Le recueil de toutes ses bouteilles, sous le carnet de bord. Il demande un compte avec un mot de passe. */
export function bookBox(): HTMLElement {
  const box = h('section', { hidden: true });
  if (session.get()) api<{ password?: boolean }>('GET', '/me').then((m) => {
    const b = h('button.contour', { type: 'button', onclick: () => show({ book: true }, true, b) }, tr('Recevoir mon recueil'));
    fill(box, h('h2', {}, tr('Le recueil de mes bouteilles')), h('p.doux', {}, tr('Un livre à garder : une carte ancienne par bouteille, jetée ou trouvée. Redemande-le quand tu veux, il grandit avec ton voyage.')),
      m.password ? b : h('p', {}, tr('Il est réservé aux comptes avec un mot de passe. '), h('a', { href: '/connexion?code=1&retour=/passeport' }, tr('Choisir un mot de passe'))));
    box.hidden = false;
  }).catch(() => {});
  return box;
}

/** Envoie les copies demandées sans réseau, après les bouteilles. */
export const sendCopies = async (): Promise<void> => {
  if (!waitingCopies(localStorage).length) return;
  const work = async () => { await flushCopies(localStorage, api, waiting().map((w) => w.draft.id), !!session.get()); };
  await (navigator.locks ? navigator.locks.request('copies', { ifAvailable: true }, (lock) => (lock ? work() : undefined)) : work());
};
