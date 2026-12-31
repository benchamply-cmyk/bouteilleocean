import { MOTIFS, motifLabel } from '../../core/textes.ts';
import { googleMapsUrl } from '../../core/geo.ts';
import { api, session, type FileView } from './api.ts';
import { day, fill, h, sureButton } from './dom.ts';
import { filesView } from './fichiers.ts';

type Report = { reason: string; kind: string; created_at: string };
type Item = { id: string; account: string | null; blocked: boolean; reports: Report[] };
type Bottle = Item & { num: number; title: string; body: string; preview: string; phrase: string; legs?: { title: string; body: string; from: string; files: FileView[] }[]; spot: string; city: string; cover: string | null; hints: string[]; from: string; lat: number; lon: number; thrown_at: string; visibility: string; suspended: boolean; held: boolean; files: FileView[] };
type Note = Item & { name: string; note: string; photo: string | null; found_at: string; bottle: string };
type Queue = { stats: { label: string; week: number; total: number | null }[]; bottles: Bottle[]; notes: Note[]; blocked: { id: string; name: string; email: string }[]; decisions: Decision[] };
type Decision = { at: string; action: string; item: string; label: string; motif: string; moderator: string | null; author: string | null };

/** Un motif de plus que pour un signalement, le même que DECISIONS dans server/lib/Api.php. */
const CONFIG = { id: 'config', label: 'Bouteille mal configurée ou jetée pour un essai' };
const whyLabel = (id: string) => (id === CONFIG.id ? CONFIG.label : motifLabel(id));
/** Le motif choisi part dans l'e-mail à l'auteur. */
const whyBox = (first: string) => {
  const why = h('select', {}, ...[...MOTIFS, CONFIG].map((m) => h('option', { value: m.id }, m.label)));
  why.value = first;
  return why;
};

/** Sous une bouteille de la carte, pour un compte de modération seulement. Le serveur revérifie ce droit à la suppression. */
export function moderatorBox(id: string, gone: () => void): HTMLElement {
  const box = h('div');
  if (session.get()) void api<{ moderator: boolean }>('GET', '/me').then((m) => {
    if (!m.moderator) return;
    const why = whyBox(CONFIG.id), error = h('p.erreur', { role: 'alert' });
    const remove = sureButton('Supprimer cette bouteille', 'Supprimer pour toujours ?', () => api('POST', `/moderation/bouteilles/${id}`, { action: 'supprimer', motif: why.value }).then(gone, (e: Error) => { error.textContent = e.message; remove.disabled = false; }));
    fill(box, h('details.corriger', {}, h('summary', {}, 'Modération'), h('label.champ', {}, 'Motif, envoyé à l\'auteur par e-mail', why), remove, error, h('p', {}, h('a', { href: '/moderation' }, 'Toutes les bouteilles publiques'))));
  }).catch(() => {});
  return box;
}

/** File de modération. Le serveur ne la donne qu'aux comptes choisis ; pour les autres, la page n'existe pas. */
export function moderationPage(): HTMLElement {
  const page = h('main.page.moderation', {}, h('h1', {}, 'Modération'), h('p.doux', {}, 'Chargement…'));
  const error = h('p.erreur', { role: 'alert' });
  const act = (label: string, sure: string | null, path: string, body: () => unknown) => {
    const b = h(sure ? 'button.contour' : 'button.bouton', { type: 'button', onclick: async () => {
      if (sure && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = sure; return; }
      b.disabled = true; error.textContent = '';
      try { await api('POST', path, body()); await load(); } catch (e) { b.disabled = false; error.textContent = (e as Error).message; }
    } }, label);
    return b;
  };
  const reasons = (list: Report[]) => (list.length ? h('ul', {}, ...list.map((r) => h('li', {}, `${motifLabel(r.kind)}${r.reason ? ` : ${r.reason}` : ''} (${day(r.created_at)})`))) : null);
  const decide = (kind: 'bouteilles' | 'mots', x: Item, keep: string | null) => {
    const why = whyBox(x.reports[0]?.kind || (keep ? 'autre' : CONFIG.id));
    return h('div', {}, h('label.champ', {}, 'Motif donné en cas de suppression ou de blocage', why), h('div.actions', {},
    keep ? act(keep, null, `/moderation/${kind}/${x.id}`, () => ({ action: 'garder' })) : null,
    act('Supprimer', 'Supprimer pour toujours ?', `/moderation/${kind}/${x.id}`, () => ({ action: 'supprimer', motif: why.value })),
    x.account && !x.blocked ? act('Bloquer le compte', 'Bloquer ce compte ?', `/moderation/comptes/${x.account}`, () => ({ blocked: true, motif: why.value })) : null,
    x.blocked ? h('span.doux', {}, 'Compte bloqué') : null));
  };
  const title = (b: Bottle) => h('h3', {}, b.title || `Bouteille n° ${b.num}`);
  const by = (b: Bottle) => `par ${b.from || 'personne sans signature'}, le ${day(b.thrown_at)}`;
  const place = (b: Bottle) => (b.spot || b.city ? h('p', {}, `Lieu : ${[b.spot, b.city].filter(Boolean).join(', ')}`) : null);
  const see = (b: Bottle) => h('a', { href: googleMapsUrl(b), target: '_blank', rel: 'noopener' }, 'Voir le lieu');
  /** Tout le contenu, sauf le titre et le lieu. */
  const inside = (b: Bottle) => [b.body ? h('p.mot', {}, b.body) : null, b.preview ? h('p', {}, `Aperçu : ${b.preview}`) : null, b.phrase ? h('p', {}, `Phrase à découvrir : ${b.phrase}`) : null, b.hints.length ? h('p', {}, `Indices : ${b.hints.join(' / ')}`) : null,
    b.cover ? h('img.souvenir', { src: b.cover, alt: 'Photo du lieu', loading: 'lazy' }) : null,
    filesView(b.files), ...(b.legs ?? []).map((l) => h('div', {}, h('p.doux', {}, `Message d'avant, par ${l.from || 'personne sans signature'} :`), h('p.mot', {}, [l.title, l.body].filter(Boolean).join('. ')), filesView(l.files)))];
  const bottle = (b: Bottle) => h('li', {}, title(b),
    h('p.doux', {}, `${b.held ? 'Attend ton accord avant de paraître' : b.suspended ? 'Signalée et retirée' : 'Signalée, toujours visible'}. ${b.visibility === 'publique' ? 'Publique' : 'Privée'}, ${by(b)}.`),
    reasons(b.reports), ...inside(b), place(b), see(b), decide('bouteilles', b, b.held ? 'Accepter' : 'Garder en ligne'));
  /** Le contenu reste replié : la modération joue aussi. */
  const anyBottle = (b: Bottle) => h('li', {}, title(b), h('p.doux', {}, `Jetée ${by(b)}.`), place(b), see(b),
    h('details.corriger', {}, h('summary', {}, 'Lire le contenu'), ...inside(b)), h('details.corriger', {}, h('summary', {}, 'Supprimer ou bloquer'), decide('bouteilles', b, null)));
  const DONE: Record<string, string> = { garder: 'gardé', supprimer: 'supprimé', bloquer: 'bloqué', debloquer: 'débloqué' };
  const decision = (d: Decision) => h('li', {}, h('p', {}, `${day(d.at)} : ${d.item}${d.label ? ` « ${d.label} »` : ''}${d.author ? ` de ${d.author}` : ''}, ${DONE[d.action] ?? d.action}${d.item === 'bouteille' ? 'e' : ''}${d.motif ? `. Motif : ${whyLabel(d.motif)}` : ''}. Par ${d.moderator ?? 'un compte effacé'}.`));
  const note = (n: Note) => h('li', {}, h('h3', {}, `Mot de ${n.name || 'quelqu\'un'}`), h('p.doux', {}, `Laissé dans « ${n.bottle} », le ${day(n.found_at)}.`),
    reasons(n.reports), n.note ? h('p.mot', {}, n.note) : null, n.photo ? h('img.souvenir', { src: n.photo, alt: 'Photo signalée' }) : null, decide('mots', n, 'Remettre'));
  const week = (stats: Queue['stats']) => h('section', {}, h('h2', {}, 'La semaine'), h('table.bilan', {},
    h('thead', {}, h('tr', {}, h('th', {}, h('span', {}, '')), h('th', { scope: 'col' }, '7 jours'), h('th', { scope: 'col' }, 'Total'))),
    h('tbody', {}, ...stats.map((s) => h('tr', {}, h('th', { scope: 'row' }, s.label), h('td', {}, String(s.week)), h('td', {}, s.total === null ? '' : String(s.total)))))));
  const load = () => Promise.all([api<Queue>('GET', '/moderation'), api<{ bottles: Bottle[]; partial: boolean }>('GET', '/moderation/bouteilles')]).then(([q, all]) => fill(page, h('h1', {}, 'Modération'), error,
    q.bottles.length + q.notes.length ? null : h('p', {}, 'Rien à vérifier.'),
    q.bottles.length ? h('section', {}, h('h2', {}, 'Bouteilles'), h('ul.file', {}, ...q.bottles.map(bottle))) : null,
    q.notes.length ? h('section', {}, h('h2', {}, 'Mots laissés'), h('ul.file', {}, ...q.notes.map(note))) : null,
    q.blocked.length ? h('section', {}, h('h2', {}, 'Comptes bloqués'), h('ul.file', {}, ...q.blocked.map((u) => h('li', {}, h('p', {}, `${u.name || 'Sans signature'}, ${u.email}`), act('Débloquer', null, `/moderation/comptes/${u.id}`, () => ({ blocked: false })))))) : null,
    h('section', {}, h('h2', {}, 'Toutes les bouteilles publiques'), h('p.doux', {}, all.partial ? 'Les 200 plus récentes. Les privées n\'y sont pas.' : all.bottles.length ? 'Les privées n\'y sont pas.' : 'Aucune pour le moment.'), h('ul.file', {}, ...all.bottles.map(anyBottle))),
    q.decisions.length ? h('section', {}, h('h2', {}, 'Dernières décisions'), h('ul.file', {}, ...q.decisions.map(decision))) : null,
    week(q.stats)));
  load().catch((e: Error) => fill(page, h('h1', {}, 'Rien à cet endroit'), h('p', { role: 'alert' }, e.message), h('a', { href: '/carte' }, 'Revenir à la carte')));
  return page;
}
