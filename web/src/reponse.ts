import { codeOf, trophyOf, type Trophy } from '../../core/partage.ts';
import { tr } from '../../core/langue.ts';
import { api, session, type Attached, type Opened, type PublicBottle } from './api.ts';
import { h } from './dom.ts';
import { go } from './nav.ts';
import { keepFile, shrinkPhoto, upload } from './fichiers.ts';
import { inviteNote } from './invitation.ts';
import { findOf, markSigned, receiptFor } from './trouvailles.ts';
import { trophyBox } from './trophee.ts';

/** `path` : la bouteille de la carte, ou le lien privé. `signed` : cette personne a déjà répondu. */
type To = { path: string; from: string; receipt: string; signed: boolean; done: () => void };

/** Réponse à l'auteur, après l'ouverture. Une seule par bouteille, lue par lui seul. */
function replyForm(o: To): HTMLElement {
  if (o.signed) return h('p.doux', {}, tr('Tu as répondu. Ton mot est dans la bouteille.'));
  const box = h('section.carnet.reponse');
  const note = h('textarea', { maxLength: 280, rows: 3 }), who = h('input.ecrit', { maxLength: 60, autocomplete: 'given-name' });
  const error = h('p.erreur', { role: 'alert' });
  let photo: Attached | null = null;
  const pick = h('input', { type: 'file', accept: 'image/*', onchange: () => { photo = null; } });
  const send = h('button.bouton', { type: 'button', onclick: async () => {
    send.disabled = true; error.textContent = '';
    try {
      if (!note.value.trim() && !who.value.trim()) throw new Error(tr('Écris un mot ou ton prénom.'));
      const f = pick.files?.[0];
      if (f) await upload(`${o.path}/media`, (photo ??= await keepFile('photo', await shrinkPhoto(f))), { receipt: o.receipt });
      await api('POST', `${o.path}/note`, { receipt: o.receipt, note: note.value, name: who.value });
      o.done();
      box.replaceChildren(h('p', { role: 'status' }, o.from ? tr`C'est parti. ${o.from} lira ton mot dans son carnet.` : tr('C\'est parti. L\'auteur lira ton mot dans son carnet.')));
    } catch (e) { send.disabled = false; error.textContent = (e as Error).message; }
  } }, tr('Envoyer ma réponse'));
  box.append(h('h2', {}, o.from ? tr`Réponds à ${o.from}` : tr('Réponds à l\'auteur')), h('p.doux', {}, tr('Seule la personne qui a écrit la bouteille le lira.')),
    h('label.champ', {}, tr('Ton mot'), note), h('label.champ', {}, tr('Ton prénom'), who), h('label.champ', {}, tr('Une photo (facultatif)'), pick), error, send);
  return box;
}

/** Ce qu'on fait d'une bouteille ouverte : répondre, montrer sa trouvaille, puis jeter la sienne. */
const after = (to: To, trophy: () => Trophy, more: HTMLElement | null = null): HTMLElement => h('div.ensuite', {}, replyForm(to), more,
  h('section.jeu', {}, h('h2', {}, to.path.startsWith('/b/') ? tr('Dis-le au monde') : tr('Montre que tu l\'as trouvée')), h('p', {}, tr('Une image à publier ou à envoyer, sans rien dévoiler du message.')), trophyBox(trophy)),
  h('section.a-ton-tour', {}, h('h2', {}, tr('À ton tour')), h('p', {}, tr('Laisse un message quelque part, pour quelqu\'un ou pour le premier qui passe.')), h('p.actions', {}, h('a.bouton', { href: '/ecrire' }, tr('Jeter une bouteille'))),
    session.get() ? null : inviteNote(tr('Pendant la bêta, il faut une invitation pour créer un compte.'))));

/** `seen` : la bouteille telle que la carte la montre. Rien d'autre n'entre dans l'image. */
export const afterFind = (o: Opened, path: string, seen: PublicBottle | null): HTMLElement =>
  after({ path, from: o.from, receipt: o.receipt, signed: o.signed, done: () => markSigned(o.id) }, () => trophyOf(seen, path.startsWith('/b/'), findOf(o.id)?.found_at ?? new Date().toISOString()), o.relay ? relayBox(o) : null);

/** L'auteur l'a permis : qui trouve sa bouteille la jette ailleurs, avec un mot de plus. */
function relayBox(o: Opened): HTMLElement {
  const id = crypto.randomUUID(), error = h('p.erreur', { role: 'alert' });
  const send = h('button.bouton', { type: 'button', onclick: async () => {
    if (!session.get()) return go(`/connexion?retour=/carte/${o.id}`);
    send.disabled = true; error.textContent = '';
    try { await api('POST', `/carte/${o.id}/relay`, { id, receipt: o.receipt }); go(`/ecrire/${id}`); } catch (e) { send.disabled = false; error.textContent = (e as Error).message; }
  } }, tr('La jeter ailleurs'));
  return h('section.jeu', {}, h('h2', {}, tr('Fais-la voyager')), h('p', {}, tr('Ajoute ton mot et jette-la ailleurs. Celle-ci reste ici.')), send, error);
}

const KEY = 'reponses';
const answered = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } };
export function afterLetter(secret: string, from: string): HTMLElement {
  // Les mots du lien peuvent changer : seul le code désigne la bouteille.
  const id = `lettre-${codeOf(secret) ?? secret}`;
  return after({ path: `/b/${secret}`, from, receipt: receiptFor(id), signed: answered().includes(id), done: () => localStorage.setItem(KEY, JSON.stringify([...answered(), id])) }, () => trophyOf(null, true, new Date().toISOString()));
}
