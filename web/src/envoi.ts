import { codeOf, firstName, letterIntro, letterSubject, letterText, letterUrl, mention, readContact, wayOf, WAYS, wayUrl, type Contact, type Way } from '../../core/partage.ts';
import { tr } from '../../core/langue.ts';
import type { MyBottle } from './api.ts';
import { fill, h } from './dom.ts';

/** Contact et mots du lien, par bouteille. Ils restent sur cet appareil : le serveur ne les reçoit pas. */
const KEY = 'envois';
type Kept = { contact?: string; words?: string };
const all = (): Record<string, Kept> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Kept>; } catch { return {}; } };
const keep = (id: string, more: Kept): void => { try { localStorage.setItem(KEY, JSON.stringify({ ...all(), [id]: { ...all()[id], ...more } })); } catch { /* stockage refusé : à redonner la prochaine fois */ } };
export const forgetSends = (): void => localStorage.removeItem(KEY);

const contactInput = (id: string, changed: (c: Contact | null) => void) => {
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, value: all()[id]?.contact ?? '', placeholder: tr('lea@exemple.fr, +33 6…, @lea'), oninput: () => { keep(id, { contact: input.value }); changed(readContact(input.value)); } });
  return input;
};

/** Pendant l'écriture : le contact, pour l'envoi juste après le jet, et la mention Instagram dans la bouteille. */
export function contactField(id: string, recipient: HTMLInputElement): HTMLElement {
  const add = h('button.lien', { type: 'button', hidden: true, onclick: () => {
    const c = readContact(input.value);
    if (c) { recipient.value = mention(recipient.value, c.value); recipient.dispatchEvent(new Event('input')); }
    add.hidden = true;
  } });
  const look = (c: Contact | null) => { add.hidden = c?.kind !== 'instagram' || recipient.value.includes('@'); if (c) add.textContent = tr`Écrire aussi @${c.value} dans la bouteille`; };
  const input = contactInput(id, look);
  look(readContact(input.value));
  return h('div.contact', {}, h('label.champ', {}, tr('Son e-mail, téléphone ou compte Instagram (facultatif)'), input),
    h('p.doux', {}, tr('Pour l\'envoyer en un geste, juste après le jet. Gardé sur cet appareil seulement.')), add);
}

/** Une fois jetée : le texte du lien, puis l'envoi par l'app de messagerie de la personne. */
export function sendBox(b: MyBottle): HTMLElement {
  const name = firstName(b.recipient), known = all()[b.id] ?? {};
  const words = h('input', { value: known.words ?? (name ? tr`Pour ${name}` : tr('Une bouteille pour toi')), maxLength: 60, oninput: () => { keep(b.id, { words: words.value }); draw(); } });
  const url = () => letterUrl(location.origin, b.secret!, words.value), label = () => words.value.trim() || tr('Une bouteille pour toi');
  const shown = h('input', { readOnly: true, 'aria-label': tr('Lien à partager'), onfocus: () => shown.select() });
  const input = contactInput(b.id, () => draw()), ways = h('div.actions'), note = h('p.doux', { role: 'status' });
  /** Collé dans un e-mail ou un document, le lien prend le texte choisi ; ailleurs, c'est l'adresse. */
  const copyLink = async () => {
    const a = h('a', { href: url() }, label());
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([url()], { type: 'text/plain' }), 'text/html': new Blob([a.outerHTML], { type: 'text/html' }) })]); }
    catch { await navigator.clipboard.writeText(url()); }
  };
  const copy = h('button.contour', { type: 'button', onclick: async () => { try { await copyLink(); note.textContent = tr('Lien copié. Dans un e-mail, il se colle avec ton texte.'); } catch { shown.focus(); } } }, tr('Copier le lien'));
  const draw = () => {
    shown.value = url();
    const c = readContact(input.value), best = wayOf(c), text = letterText(b.recipient, url());
    const order = [...WAYS].sort(([x], [y]) => Number(y === best) - Number(x === best));
    const cls = (w: Way) => (w === best ? 'a.bouton' : 'a.contour');
    fill(ways, ...order.map(([w, t]) => h(cls(w), { href: wayUrl(w, c, text, letterSubject()), target: w === 'whatsapp' || w === 'instagram' ? '_blank' : undefined, rel: 'noopener', onclick: () => {
      if (w === 'instagram') { void navigator.clipboard?.writeText(text).catch(() => {}); note.textContent = tr('Message copié. Colle-le dans la conversation : Instagram ne laisse pas une autre app le préparer.'); }
    } }, w === best && c ? tr`${t}, à ${c.kind === 'instagram' ? `@${c.value}` : c.value}` : t)),
      'share' in navigator ? h('button.contour', { type: 'button', onclick: () => navigator.share({ title: letterSubject(), text: letterIntro(b.recipient), url: url() }).catch(() => {}) }, tr('Autre app')) : null);
  };
  draw();
  return h('section.envoi', {}, h('h2', {}, name ? tr`Envoie-la à ${name}` : tr('Envoie-la')),
    h('label.champ', {}, tr('Son e-mail, téléphone ou @compte Instagram'), input), ways, note,
    codeOf(b.secret!) ? h('label.champ', {}, tr('Le texte du lien'), words) : null,
    h('div.partage', {}, shown, copy),
    h('p.doux', {}, tr('Le message part de ton téléphone, en ton nom. Son contact n\'est pas envoyé à Bouteille Ocean.')));
}
