import { logbookHead } from './carnet.ts';
import { api, ApiError, session, type Block, type MyBottle } from './api.ts';
import { day, download, fill, h, poster, said } from './dom.ts';
import { dequeue } from '../../core/outbox.ts';
import { formatPos } from '../../core/geo.ts';
import { exportable, KML_FILE, KML_TYPE, myKml } from '../../core/kml.ts';
import { sendWaiting, waiting } from './horsligne.ts';
import { claimFinds } from './trouvailles.ts';
import { motifLabel } from '../../core/textes.ts';
import { termsForm } from './textes.ts';
import { traceBox } from './trace.ts';
import { tripBox } from './traversee.ts';
import type { Entered, Need } from '../../core/types.ts';
import { passwordBox, passwordForm } from './motdepasse.ts';
import { deviceName, devicesBox, protect } from './appareils.ts';
import { trailList } from './parcours.ts';
import { forgetNews, freshNews } from './nouvelles.ts';
import { sixDigits } from '../../core/invitation.ts';
import { inviteField } from './invitation.ts';
import { inviteBox } from './inviter.ts';
import { again, go } from './nav.ts';
import { LANG, tr } from '../../core/langue.ts';

/** Bouteilles gardées sur l'appareil en attendant le réseau. */
function waitingList(): HTMLElement | null {
  const list = waiting();
  if (!list.length) return null;
  const box = h('section.attente', {}, h('h2', {}, tr('En attente de réseau')), h('ul.miennes', {}, ...list.map((w) => h('li', {}, poster(w.draft, 'span.affichette.mini'), h('div.large', {},
    said('strong', w.draft.title, tr('Sans titre')), h('span.detail', {}, w.error ? tr`Refusée : ${w.error}` : tr`${formatPos({ lat: w.draft.lat!, lon: w.draft.lon! })}, jetée le ${day(w.dropped_at)}`)),
    h('button.lien', { type: 'button', onclick: () => {
      localStorage.setItem('brouillon', JSON.stringify({ ...w.draft, opens_at: w.opens_at, expires_at: w.expires_at }));
      dequeue(localStorage, w.draft.id);
      go('/ecrire');
    } }, tr('Reprendre'))))));
  if (session.get()) box.append(h('button.contour', { type: 'button', onclick: () => void sendWaiting() }, tr('Envoyer maintenant')));
  return box;
}

/** Demande de code en cours, et invitation reçue : aller lire son e-mail ferme souvent la page, qui reprend alors au même endroit. */
const ASKED = 'code-demande', INVITED = 'invitation';
type Asked = { email: string; at: number };
const asked = (): Asked | null => {
  try { const a = JSON.parse(localStorage.getItem(ASKED) ?? 'null') as Asked | null; return a && Date.now() - a.at < 30 * 60_000 ? a : null; } catch { return null; }
};

/**
 * Une seule case, e-mail ou téléphone, pour créer son compte comme pour y revenir. Le reste (mot de passe, code, invitation) ne se montre que si le serveur le demande.
 * `byCode` : choisir un mot de passe après un code par e-mail. `invitation` : code reçu dans un lien, envoyé sans être montré.
 */
export function loginPage(back: string, byCode = false, invitation = localStorage.getItem(INVITED) ?? ''): HTMLElement {
  if (invitation) localStorage.setItem(INVITED, invitation);
  const page = h('main.page.connexion');
  const error = h('p.erreur', { role: 'alert' });
  const form = (submit: () => Promise<void>, ...children: (Node | string | null)[]) => {
    const b = h('button.bouton.grand', { type: 'submit' }, tr('Continuer'));
    return h('form', { onsubmit: async (e: Event) => {
      e.preventDefault(); b.disabled = true; error.textContent = '';
      try { await submit(); } catch (x) { error.textContent = (x as Error).message; }
      b.disabled = false;
    } }, ...children, error, b);
  };
  const head = () => h('header.affiche.houle.nuit', {}, h('h1', {}, invitation ? tr('Bienvenue à bord') : tr('Connexion')));
  const other = (label: string, act: () => void) => h('button.lien', { type: 'button', onclick: () => { error.textContent = ''; act(); } }, label);
  const idField = (value: string) => h('input', { type: 'text', inputMode: 'email', name: 'username', required: true, autocomplete: 'username', autocapitalize: 'none', spellcheck: false, value });
  const enter = async (r: Entered, next: () => void) => {
    session.set(r.token);
    localStorage.removeItem(ASKED);
    localStorage.removeItem(INVITED);
    await protect();
    void sendWaiting();
    void claimFinds().catch(() => {});
    if (r.terms === false) fill(page, h('h1', {}, tr('Avant de commencer')), termsForm(next)); else next();
  };
  /** Le serveur ouvre le compte, le crée, ou dit ce qui manque. */
  const open = async (id: string, code: string) => {
    const r = await api<Entered & Need>('POST', '/auth/simple', { email: id, ...(code ? { invitation: code } : {}), lang: LANG, device: deviceName() });
    if (r.need === 'password') askPassword(id);
    else if (r.need === 'code') { await send(id); askCode(id); }
    else if (r.need === 'invitation') askInvite(id);
    else await enter(r, () => (r.created ? void ready(id) : go(back)));
  };
  const start = (value = '') => {
    localStorage.removeItem(ASKED);
    const id = idField(value);
    fill(page, head(), waitingList(), h('p', {}, h('strong', {}, invitation ? tr('Quelqu\'un t\'invite sur Bouteille Ocean. Ton e-mail ou ton numéro suffit pour monter à bord.') : tr('Un compte pour jeter tes bouteilles et garder ton carnet. Pour chercher, pas besoin.'))),
      form(async () => {
        // Un lien d'invitation périmé ou mal copié : la case s'ouvre pour le corriger.
        try { await open(id.value, invitation); } catch (x) { if (!(invitation && x instanceof ApiError && x.status === 403)) throw x; askInvite(id.value); error.textContent = x.message; }
      }, h('label.champ', {}, tr('E-mail ou numéro de téléphone'), id)),
      h('p.doux', {}, tr('La même case sert à créer ton compte et à y revenir. Sans mot de passe, qui connaît ton e-mail ou ton numéro peut ouvrir ton compte. Tu peux en ajouter un ensuite dans « Mon compte ».')));
    id.focus();
  };
  const askInvite = (id: string) => {
    const invited = inviteField(invitation);
    fill(page, h('h1', {}, tr('Première fois ?')), h('p', {}, tr`Pas encore de compte pour ${id}. Il se crée avec ton invitation.`),
      form(() => open(id, invited.value()), invited.box), other(tr('Changer d\'adresse ou de numéro'), () => start(id)));
    invited.box.querySelector('input')!.focus();
  };
  const askPassword = (value: string) => {
    const id = idField(value);
    const password = h('input', { type: 'password', name: 'current-password', required: true, autocomplete: 'current-password' });
    fill(page, head(), form(async () => enter(await api<Entered>('POST', '/auth/password', { email: id.value, password: password.value, lang: LANG, device: deviceName() }), () => go(back)),
      h('label.champ', {}, tr('E-mail ou numéro de téléphone'), id), h('label.champ', {}, tr('Mot de passe'), password)),
      value.includes('@') ? other(tr('Recevoir un code par e-mail'), () => void send(value).then(() => askCode(value), (x: Error) => { error.textContent = x.message; })) : null,
      other(tr('Changer d\'adresse ou de numéro'), () => start(value)));
    password.focus();
  };
  const send = async (email: string) => {
    await api('POST', '/auth/code', { email, lang: LANG });
    localStorage.setItem(ASKED, JSON.stringify({ email, at: Date.now() } satisfies Asked));
  };
  const askEmail = () => {
    const email = h('input', { type: 'email', name: 'username', required: true, autocomplete: 'username' });
    fill(page, h('h1', {}, tr('Mot de passe')), h('p.doux', {}, tr('On t\'envoie un code par e-mail. Tu pourras ensuite choisir un mot de passe, à enregistrer sur ton appareil.')),
      form(async () => { await send(email.value); askCode(email.value); }, h('label.champ', {}, tr('Ton adresse e-mail'), email)));
    email.focus();
  };
  const askCode = (email: string) => {
    // Collé avec du texte autour, seul le code est gardé. Complet, il part sans autre appui.
    const code = h('input.code', { inputMode: 'numeric', autocomplete: 'one-time-code', required: true, oninput: () => {
      const n = sixDigits(code.value);
      if (n) { code.value = n; code.form!.requestSubmit(); }
    } });
    const told = h('p', { role: 'status' });
    const resend = h('button.contour', { type: 'button', onclick: async () => {
      resend.disabled = true; error.textContent = told.textContent = '';
      try { await send(email); told.textContent = tr('E-mail renvoyé. Si deux e-mails arrivent, leur code est le même.'); } catch (x) { error.textContent = (x as Error).message; }
      resend.disabled = false;
    } }, tr('Renvoyer l\'e-mail'));
    fill(page, h('h1', {}, tr('Ton code')), h('p', {}, tr`Un e-mail part vers ${email}. Le code à 6 chiffres est dans son objet. Tu peux quitter cette page pour le lire, puis revenir.`),
      form(async () => enter(await api<Entered>('POST', '/auth/verify', { email, code: code.value, lang: LANG, device: deviceName() }), () => (byCode ? choose(email) : go(back))), h('label.champ', {}, tr('Code à 6 chiffres'), code)),
      h('p.doux', {}, tr('Rien reçu ? Vérifie l\'adresse ci-dessus, puis les indésirables et l\'onglet « Promotions ». L\'e-mail peut mettre quelques minutes.')), resend, told,
      other(tr('Changer d\'adresse ou de numéro'), () => start(email)));
    code.focus();
  };
  /** Compte créé : l'app se propose ici, pour que l'invitation soit le seul lien à recevoir. */
  const ready = async (id: string) => {
    const install = await api<{ install?: string }>('GET', '/me').then((m) => m.install, () => '');
    if (!install) { go(back); return; }
    fill(page, h('h1', {}, tr('Ton compte est prêt')), h('p', {}, tr`Sur iPhone, installe l'app, puis entre avec : ${id}.`),
      h('a.bouton.grand', { href: install, target: '_blank', rel: 'noopener' }, tr('Installer l\'app iPhone')), h('a.contour.grand', { href: '/carte' }, tr('Continuer sur le site')));
  };
  const choose = (email: string) => fill(page, h('h1', {}, tr('Mot de passe')), passwordForm(email, false, () => go(back)), other(tr('Revenir à mon compte'), () => go(back)));
  const waited = asked();
  if (waited) askCode(waited.email); else if (byCode) askEmail(); else start();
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
    fill(list, ...bottles.map((b) => h('li', {}, h('a', { href: `/ecrire/${b.id}` }, poster(b, 'span.affichette.mini'), h('span', {}, said('strong', b.title, b.num ? tr`Bouteille n° ${b.num}` : tr('Sans titre')),
      h('span.detail', {}, b.suspended ? tr`Signalée, retirée pour vérification. Motif : ${motifLabel(b.motif ?? '')}`
        : b.status === 'brouillon' ? STATUS.brouillon
        : b.held ? tr('En vérification avant de paraître sur la carte')
        : b.status === 'finie' ? tr`${STATUS.finie} le ${day(b.expires_at!)}`
        : tr`${b.visibility === 'publique' ? (b.found ? tr`Trouvée ${b.found} fois` : tr('Sur la carte')) : STATUS[b.status]}, jetée le ${day(b.thrown_at!)}`), fresh[b.id] ? h('span.etiquette', {}, tr('Nouveau')) : null)),
      b.suspended ? null : confirm(tr('Supprimer'), tr('Supprimer pour toujours ?'), async () => { await api('DELETE', `/bottles/${b.id}`); await load(); }))));
    if (!bottles.length) fill(list, h('li.vide', {}, h('p', {}, tr('Aucune bouteille pour l\'instant.')), h('a.bouton', { href: '/ecrire' }, tr('Jeter la première'))));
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
  const remove = h('span', {}, confirm(tr('Supprimer mon compte'), tr('Supprimer le compte et toutes ses bouteilles ?'), async () => { await api('DELETE', '/me'); session.set(null); go('/carte'); }));
  const secret = h('div'), manage = h('span'), guests = h('div'), trip = h('div'), accord = h('section');
  const mail = h('input', { type: 'checkbox', onchange: () => { mail.disabled = true; void api('PATCH', '/me', { mail_news: mail.checked }).catch((e: Error) => { mail.checked = !mail.checked; fail(e); }).finally(() => { mail.disabled = false; }); } });
  api<{ email: string; moderator: boolean; terms?: boolean; mail_news?: boolean; password?: boolean; simple?: boolean; proof?: string }>('GET', '/me').then((m) => {
    mail.checked = !!m.mail_news;
    // Un compte créé avec un numéro n'a pas d'adresse où écrire.
    if (!m.email.includes('@')) mail.closest('label')?.remove();
    who.textContent = m.email;
    secret.append(passwordBox(m.email, !!m.password, !!m.simple && m.proof !== 'code'));
    if (m.proof === 'code') remove.replaceChildren(h('a', { href: '/connexion?code=1&retour=/mes-bouteilles' }, tr('Supprimer mon compte : confirme d\'abord ton e-mail')));
    if (m.terms === false) fill(accord, h('h2', {}, tr('Conditions d\'utilisation')), termsForm(() => accord.replaceChildren()));
    if (m.moderator) { manage.append(h('a', { href: '/moderation' }, tr('Modération'))); guests.append(inviteBox()); trip.append(tripBox()); }
  }).catch(() => {});
  const blocked = h('section');
  const loadBlocked = (): Promise<void> => api<{ blocks: Block[] }>('GET', '/blocks').then(({ blocks }) => {
    fill(blocked, blocks.length ? h('h2', {}, tr('Personnes bloquées')) : null, blocks.length ? h('ul.miennes', {}, ...blocks.map((k) => h('li', {}, h('span', {}, k.label),
      h('button.lien', { type: 'button', onclick: () => void api('DELETE', `/blocks/${k.id}`).then(loadBlocked).catch(fail) }, tr('Débloquer'))))) : null);
  });
  void loadBlocked().catch(() => {});
  return h('main.page', {}, logbookHead('jetees'), accord, waitingList(), error, list, paths, earth, traceBox(), trip, guests, blocked, h('section.compte', {}, h('h2', {}, tr('Mon compte')), who, h('label.coche', {}, mail, tr('M\'écrire quand on trouve une de mes bouteilles, au plus une fois par jour et par bouteille')), manage, secret, devicesBox(),
    h('button.lien', { type: 'button', onclick: async () => { await api('POST', '/logout').catch(() => {}); session.set(null); localStorage.removeItem('mes-publiques'); forgetNews(); go('/carte'); } }, tr('Me déconnecter')),
    h('button.lien', { type: 'button', onclick: () => void api<object>('GET', '/me/export').then((all) => download('bouteille-ocean-mes-donnees.json', 'application/json', JSON.stringify(all, null, 2))).catch(fail) }, tr('Télécharger mes données')),
    remove));
}
