import { AGE, DOCS, MOTIFS, partsFor, TERMS, type DocId, type Motif } from '../../core/textes.ts';
import { api, getConfig } from './api.ts';
import { h } from './dom.ts';
import { tr } from '../../core/langue.ts';

/** Page d'un texte légal, partagé avec l'app. */
export function textPage(id: DocId): HTMLElement {
  const doc = DOCS[id], contact = h('p', {}, tr('Contact : adresse indisponible pour le moment.'));
  getConfig().then((c) => c.contact && contact.replaceChildren(tr('Contact : '), h('a', { href: `mailto:${c.contact}` }, c.contact))).catch(() => {});
  return h('main.page.prose', {}, h('h1', {}, doc.title),
    ...partsFor(doc, 'site').map((p) => h('section', {}, h('h2', {}, p.title), h('ul', {}, ...p.items.map((t) => h('li', {}, t))))), contact);
}

/** Accord demandé une fois par compte, et de nouveau si les conditions changent. */
export function termsForm(done: () => void): HTMLElement {
  const box = h('input', { type: 'checkbox', required: true }), error = h('p.erreur', { role: 'alert' });
  const link = (id: DocId, text: string) => h('a', { href: DOCS[id].path, target: '_blank' }, text);
  const go = h('button.bouton.grand', { type: 'submit' }, tr('Continuer'));
  return h('form.accord', { onsubmit: async (e: Event) => {
    e.preventDefault(); go.disabled = true; error.textContent = '';
    try { await api('POST', '/me/terms', { terms: TERMS }); done(); } catch (x) { error.textContent = (x as Error).message; go.disabled = false; }
  } }, h('label.coche', {}, box, h('span', {}, tr`J'ai au moins ${AGE} ans et j'accepte les `, link('conditions', tr('conditions d\'utilisation')), '.')),
    h('p.doux', {}, tr('Ce que le service garde est expliqué dans la page '), link('confidentialite', tr('Confidentialité')), '.'), error, go);
}

/** Bouton puis formulaire de signalement : un motif, et quelques mots si on veut. */
export function reportZone(label: string, what: 'message' | 'mot', send: (r: { kind: Motif; reason: string }) => Promise<{ removed?: boolean }>, sent?: () => void): HTMLElement {
  const zone = h('div.signaler');
  zone.append(h('button.lien', { type: 'button', onclick: () => {
    const radios = MOTIFS.map((m) => h('input', { type: 'radio', name: `motif-${Math.random()}`, value: m.id }));
    radios.forEach((r) => { r.name = radios[0].name; });
    const why = h('textarea', { maxLength: 500, rows: 2 }), error = h('p.erreur', { role: 'alert' });
    const go = h('button.bouton', { type: 'submit' }, tr('Envoyer le signalement'));
    zone.replaceChildren(h('form', { onsubmit: async (e: Event) => {
      e.preventDefault(); error.textContent = '';
      const kind = radios.find((r) => r.checked)?.value as Motif | undefined;
      if (!kind) { error.textContent = tr('Choisis un motif.'); return; }
      go.disabled = true;
      try {
        const { removed } = await send({ kind, reason: why.value });
        zone.replaceChildren(h('p', { role: 'status' }, what === 'mot' ? tr('Merci. Le mot est retiré de ta bouteille et sera vérifié.') : removed ? tr('Merci. La bouteille est retirée en attendant une vérification.') : tr('Merci. Une personne va vérifier la bouteille. Elle reste visible en attendant.')));
        sent?.();
      } catch (x) { go.disabled = false; error.textContent = (x as Error).message; }
    } }, h('fieldset', {}, h('legend', {}, tr('Qu\'est-ce qui ne va pas ?')), ...MOTIFS.map((m, i) => h('label.coche', {}, radios[i], m.label))),
      h('label.champ', {}, tr('Quelques mots pour aider, si tu veux'), why), error, go));
    radios[0].focus();
  } }, label));
  return zone;
}
