import { api, ApiError, session, type Block, type MyBottle } from './api.ts';
import { day, download, fill, h, poster } from './dom.ts';
import { dequeue } from '../../core/outbox.ts';
import { formatPos } from '../../core/geo.ts';
import { exportable, KML_FILE, KML_TYPE, myKml } from '../../core/kml.ts';
import { sendWaiting, waiting } from './horsligne.ts';
import { claimFinds } from './trouvailles.ts';
import { motifLabel } from '../../core/textes.ts';
import { termsForm } from './textes.ts';
import { traceBox } from './trace.ts';
import { deviceName, devicesBox, protect } from './appareils.ts';
import { trailList } from './parcours.ts';
import { forgetNews, freshNews } from './nouvelles.ts';
import { again, go } from './nav.ts';
import { LANG, tr } from '../../core/langue.ts';

/** Bouteilles gardées sur l'appareil en attendant le réseau. */
function waitingList(): HTMLElement | null {
  const list = waiting();
  if (!list.length) return null;
  const box = h('section.attente', {}, h('h2', {}, tr('En attente de réseau')), h('ul.miennes', {}, ...list.map((w) => h('li', {}, poster(w.draft, 'span.affichette.mini'), h('div.large', {},
    h('strong', {}, w.draft.title || tr('Sans titre')), h('span.detail', {}, w.error ? tr`Refusée : ${w.error}` : tr`${formatPos({ lat: w.draft.lat!, lon: w.draft.lon! })}, jetée le ${day(w.dropped_at)}`)),
    h('button.lien', { type: 'button', onclick: () => {
      localStorage.setItem('brouillon', JSON.stringify({ ...w.draft, opens_at: w.opens_at, expires_at: w.expires_at }));
      dequeue(localStorage, w.draft.id);
      go('/ecrire');
    } }, tr('Reprendre'))))));
  if (session.get()) box.append(h('button.contour', { type: 'button', onclick: () => void sendWaiting() }, tr('Envoyer maintenant')));
  return box;
}

export function loginPage(back: string): HTMLElement {
  const page = h('main.page.connexion');
  const error = h('p.erreur', { role: 'alert' });
  const form = (submit: () => Promise<void>, ...children: (Node | string)[]) => {
    const b = h('button.bouton.grand', { type: 'submit' }, tr('Continuer'));
    return h('form', { onsubmit: async (e: Event) => {
      e.preventDefault(); b.disabled = true; error.textContent = '';
      try { await submit(); } catch (x) { error.textContent = (x as Error).message; }
      b.disabled = false;
    } }, ...children, error, b);
  };
  const askEmail = (value = '') => {
    const email = h('input', { type: 'email', required: true, autocomplete: 'email', value });
    fill(page, h('header.affiche.houle.nuit', {}, h('h1', {}, tr('Connexion'))), waitingList(), h('p.doux', {}, tr('On t\'envoie un code par e-mail. Pas de mot de passe à retenir.'), ' ', tr('Cet appareil reste ensuite connecté, sauf si tu ne l\'utilises pas pendant 6 mois.')),
      form(async () => { await api('POST', '/auth/code', { email: email.value, lang: LANG }); askCode(email.value); }, h('label.champ', {}, tr('Ton adresse e-mail'), email)));
    email.focus();
  };
  const askCode = (email: string) => {
    const code = h('input.code', { inputMode: 'numeric', autocomplete: 'one-time-code', required: true, maxLength: 7 });
    fill(page, h('h1', {}, tr('Ton code')), h('p.doux', {}, tr`Si ${email} fait partie des testeurs, un code à 6 chiffres vient d'arriver. Regarde aussi dans les indésirables.`),
      form(async () => {
        const r = await api<{ token: string; terms?: boolean }>('POST', '/auth/verify', { email, code: code.value, lang: LANG, device: deviceName() });
        session.set(r.token);
        await protect();
        void sendWaiting();
        void claimFinds().catch(() => {});
        if (r.terms === false) fill(page, h('h1', {}, tr('Avant de commencer')), termsForm(() => go(back)));
        else go(back);
      }, h('label.champ', {}, tr('Code à 6 chiffres'), code)),
      h('button.lien', { type: 'button', onclick: () => askEmail(email) }, tr('Changer d\'adresse ou recevoir un autre code')));
    code.focus();
  };
  askEmail();
  return page;
}

const STATUS = { brouillon: tr('Brouillon'), en_mer: tr('En mer'), arrivee: tr('Arrivée'), ouverte: tr('Ouverte'), finie: tr('Terminée') };

export function accountPage(): HTMLElement {
  const list = h('ul.miennes', {}, h('li', {}, tr('Chargement…')));
  const error = h('p.erreur', { role: 'alert' });
  let lost = false;
  const fail = (e: Error) => { lost = e instanceof ApiError && e.status === 0; if (!session.get()) go('/connexion'); else { error.textContent = e.message; if (list.textContent === tr('Chargement…')) list.replaceChildren(); } };
  /** Demande une confirmation dans la page, au second appui. */
  const confirm = (label: string, sure: string, act: () => Promise<void>) => {
    const b = h('button.lien', { type: 'button', onclick: async () => {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = sure; b.classList.add('danger'); return; }
      b.disabled = true;
      await act().catch(fail);
    } }, label);
    return b;
  };
  const paths = h('div'), earth = h('section');
  const load = () => api<{ bottles: MyBottle[] }>('GET', '/bottles').then(({ bottles }) => {
    fill(paths, trailList(bottles));
    fill(earth, ...(exportable(bottles).length ? [h('h2', {}, tr('Mes bouteilles dans Google Earth')),
      h('p.doux', {}, tr('Un fichier avec le titre, la date et la position exacte de tes bouteilles jetées, privées comprises : garde-le pour toi. Dans Google Earth, retire l\'import précédent avant d\'importer ce fichier.')),
      h('button.contour', { type: 'button', onclick: () => download(KML_FILE, KML_TYPE, myKml(bottles)) }, tr('Exporter mes bouteilles'))] : []));
    const fresh = freshNews(bottles);
    fill(list, ...bottles.map((b) => h('li', {}, h('a', { href: `/ecrire/${b.id}` }, poster(b, 'span.affichette.mini'), h('span', {}, h('strong', {}, b.title || (b.num ? tr`Bouteille n° ${b.num}` : tr('Sans titre'))),
      h('span.detail', {}, b.suspended ? tr`Signalée, retirée pour vérification. Motif : ${motifLabel(b.motif ?? '')}`
        : b.status === 'brouillon' ? STATUS.brouillon
        : b.held ? tr('En vérification avant de paraître sur la carte')
        : b.status === 'finie' ? tr`${STATUS.finie} le ${day(b.expires_at!)}`
        : tr`${b.visibility === 'publique' ? (b.found ? tr`Trouvée ${b.found} fois` : tr('Sur la carte')) : STATUS[b.status]}, jetée le ${day(b.thrown_at!)}`), fresh[b.id] ? h('span.etiquette', {}, tr('Nouveau')) : null)),
      b.suspended ? null : confirm(tr('Supprimer'), tr('Supprimer pour toujours ?'), async () => { await api('DELETE', `/bottles/${b.id}`); await load(); }))));
    if (!bottles.length) fill(list, h('li.vide', {}, h('p', {}, tr('Aucune bouteille pour l\'instant.')), h('a.bouton', { href: '/ecrire' }, tr('Écrire la première'))));
  }).catch(fail);
  /** Page ouverte pendant une coupure : elle se complète seule au retour du réseau, ou au bouton. */
  const comeBack = (): void => {
    const retry = async (tell: boolean) => {
      stop();
      if (!error.isConnected) return;
      try { await api('GET', '/bottles'); again(); } catch (e) { if (e instanceof ApiError && e.status === 0) { if (tell) error.textContent = e.message; comeBack(); } else fail(e as Error); }
    };
    const seen = () => { if (document.visibilityState === 'visible') void retry(false); };
    const timer = setInterval(seen, 10_000);
    const stop = () => { clearInterval(timer); removeEventListener('online', seen); document.removeEventListener('visibilitychange', seen); };
    addEventListener('online', seen);
    document.addEventListener('visibilitychange', seen);
    fill(list, h('li.vide', {}, h('button.contour', { type: 'button', onclick: () => void retry(true) }, tr('Réessayer'))));
  };
  void load().then(() => { if (lost) comeBack(); });
  const who = h('p.doux');
  const manage = h('span'), accord = h('section');
  const mail = h('input', { type: 'checkbox', onchange: () => { mail.disabled = true; void api('PATCH', '/me', { mail_news: mail.checked }).catch((e: Error) => { mail.checked = !mail.checked; fail(e); }).finally(() => { mail.disabled = false; }); } });
  api<{ email: string; moderator: boolean; terms?: boolean; mail_news?: boolean }>('GET', '/me').then((m) => {
    mail.checked = !!m.mail_news;
    who.textContent = m.email;
    if (m.terms === false) fill(accord, h('h2', {}, tr('Conditions d\'utilisation')), termsForm(() => accord.replaceChildren()));
    if (m.moderator) manage.append(h('a', { href: '/moderation' }, tr('Modération')));
  }).catch(() => {});
  const blocked = h('section');
  const loadBlocked = (): Promise<void> => api<{ blocks: Block[] }>('GET', '/blocks').then(({ blocks }) => {
    fill(blocked, blocks.length ? h('h2', {}, tr('Personnes bloquées')) : null, blocks.length ? h('ul.miennes', {}, ...blocks.map((k) => h('li', {}, h('span', {}, k.label),
      h('button.lien', { type: 'button', onclick: () => void api('DELETE', `/blocks/${k.id}`).then(loadBlocked).catch(fail) }, tr('Débloquer'))))) : null);
  });
  void loadBlocked().catch(() => {});
  return h('main.page', {}, h('h1', {}, tr('Mes bouteilles')), accord, waitingList(), error, list, paths, earth, traceBox(), blocked, h('section.compte', {}, h('h2', {}, tr('Mon compte')), who, h('label.coche', {}, mail, tr('M\'écrire quand on trouve une de mes bouteilles, au plus une fois par jour et par bouteille')), manage, devicesBox(),
    h('button.lien', { type: 'button', onclick: async () => { await api('POST', '/logout').catch(() => {}); session.set(null); localStorage.removeItem('mes-publiques'); forgetNews(); go('/carte'); } }, tr('Me déconnecter')),
    h('button.lien', { type: 'button', onclick: () => void api<object>('GET', '/me/export').then((all) => download('bouteille-ocean-mes-donnees.json', 'application/json', JSON.stringify(all, null, 2))).catch(fail) }, tr('Télécharger mes données')),
    confirm(tr('Supprimer mon compte'), tr('Supprimer le compte et toutes ses bouteilles ?'), async () => { await api('DELETE', '/me'); session.set(null); go('/carte'); })));
}
