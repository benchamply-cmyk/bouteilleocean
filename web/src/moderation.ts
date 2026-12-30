import { MOTIFS, motifLabel } from '../../core/textes.ts';
import { googleMapsUrl } from '../../core/geo.ts';
import { api, type FileView } from './api.ts';
import { day, fill, h } from './dom.ts';
import { filesView } from './fichiers.ts';

type Report = { reason: string; kind: string; created_at: string };
type Item = { id: string; account: string | null; blocked: boolean; reports: Report[] };
type Bottle = Item & { num: number; title: string; body: string; preview: string; phrase: string; legs?: { title: string; body: string; from: string; files: FileView[] }[]; spot: string; city: string; cover: string | null; hints: string[]; from: string; lat: number; lon: number; thrown_at: string; visibility: string; suspended: boolean; held: boolean; files: FileView[] };
type Note = Item & { name: string; note: string; photo: string | null; found_at: string; bottle: string };
type Queue = { stats: { label: string; week: number; total: number | null }[]; bottles: Bottle[]; notes: Note[]; blocked: { id: string; name: string; email: string }[] };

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
  const decide = (kind: 'bouteilles' | 'mots', x: Item, keep: string) => {
    // Le motif choisi part dans l'e-mail à l'auteur.
    const why = h('select', {}, ...MOTIFS.map((m) => h('option', { value: m.id }, m.label)));
    why.value = x.reports[0]?.kind || 'autre';
    return h('div', {}, h('label.champ', {}, 'Motif donné en cas de suppression ou de blocage', why), h('div.actions', {},
    act(keep, null, `/moderation/${kind}/${x.id}`, () => ({ action: 'garder' })),
    act('Supprimer', 'Supprimer pour toujours ?', `/moderation/${kind}/${x.id}`, () => ({ action: 'supprimer', motif: why.value })),
    x.account && !x.blocked ? act('Bloquer le compte', 'Bloquer ce compte ?', `/moderation/comptes/${x.account}`, () => ({ blocked: true, motif: why.value })) : null,
    x.blocked ? h('span.doux', {}, 'Compte bloqué') : null));
  };
  const bottle = (b: Bottle) => h('li', {}, h('h3', {}, b.title || `Bouteille n° ${b.num}`),
    h('p.doux', {}, `${b.held ? 'Attend ton accord avant de paraître' : b.suspended ? 'Signalée et retirée' : 'Signalée, toujours visible'}. ${b.visibility === 'publique' ? 'Publique' : 'Privée'}, par ${b.from || 'personne sans signature'}, le ${day(b.thrown_at)}.`),
    reasons(b.reports), b.body ? h('p.mot', {}, b.body) : null, b.preview ? h('p', {}, `Aperçu : ${b.preview}`) : null, b.phrase ? h('p', {}, `Phrase à découvrir : ${b.phrase}`) : null, b.hints.length ? h('p', {}, `Indices : ${b.hints.join(' / ')}`) : null,
    b.spot || b.city ? h('p', {}, `Lieu : ${[b.spot, b.city].filter(Boolean).join(', ')}`) : null, b.cover ? h('img.souvenir', { src: b.cover, alt: 'Photo du lieu' }) : null,
    filesView(b.files), ...(b.legs ?? []).map((l) => h('div', {}, h('p.doux', {}, `Message d'avant, par ${l.from || 'personne sans signature'} :`), h('p.mot', {}, [l.title, l.body].filter(Boolean).join('. ')), filesView(l.files))), h('a', { href: googleMapsUrl(b), target: '_blank', rel: 'noopener' }, 'Voir le lieu'), decide('bouteilles', b, b.held ? 'Accepter' : 'Garder en ligne'));
  const note = (n: Note) => h('li', {}, h('h3', {}, `Mot de ${n.name || 'quelqu\'un'}`), h('p.doux', {}, `Laissé dans « ${n.bottle} », le ${day(n.found_at)}.`),
    reasons(n.reports), n.note ? h('p.mot', {}, n.note) : null, n.photo ? h('img.souvenir', { src: n.photo, alt: 'Photo signalée' }) : null, decide('mots', n, 'Remettre'));
  const week = (stats: Queue['stats']) => h('section', {}, h('h2', {}, 'La semaine'), h('table.bilan', {},
    h('thead', {}, h('tr', {}, h('th', {}, h('span', {}, '')), h('th', { scope: 'col' }, '7 jours'), h('th', { scope: 'col' }, 'Total'))),
    h('tbody', {}, ...stats.map((s) => h('tr', {}, h('th', { scope: 'row' }, s.label), h('td', {}, String(s.week)), h('td', {}, s.total === null ? '' : String(s.total)))))));
  const load = () => api<Queue>('GET', '/moderation').then((q) => fill(page, h('h1', {}, 'Modération'), error,
    q.bottles.length + q.notes.length ? null : h('p', {}, 'Rien à vérifier.'),
    q.bottles.length ? h('section', {}, h('h2', {}, 'Bouteilles'), h('ul.file', {}, ...q.bottles.map(bottle))) : null,
    q.notes.length ? h('section', {}, h('h2', {}, 'Mots laissés'), h('ul.file', {}, ...q.notes.map(note))) : null,
    q.blocked.length ? h('section', {}, h('h2', {}, 'Comptes bloqués'), h('ul.file', {}, ...q.blocked.map((u) => h('li', {}, h('p', {}, `${u.name || 'Sans signature'}, ${u.email}`), act('Débloquer', null, `/moderation/comptes/${u.id}`, () => ({ blocked: false })))))) : null,
    week(q.stats)));
  load().catch((e: Error) => fill(page, h('h1', {}, 'Rien à cet endroit'), h('p', { role: 'alert' }, e.message), h('a', { href: '/carte' }, 'Revenir à la carte')));
  return page;
}
