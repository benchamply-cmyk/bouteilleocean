import { logbookHead } from './carnet.ts';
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
import type { Entered, Ticket } from '../../core/types.ts';
import { passwordBox, passwordForm } from './motdepasse.ts';
import { deviceName, devicesBox, protect } from './appareils.ts';
import { accessBox, comeBack, depart, isEntered, linked, modes, withLabel, type Outside } from './externe.ts';
import { trailList } from './parcours.ts';
import { forgetNews, freshNews } from './nouvelles.ts';
import { inviteField, inviteNote } from './invitation.ts';
import { inviteBox } from './inviter.ts';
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

/** La personne préfère le code : on ne lui repropose plus de mot de passe sur cet appareil. */
const NO_PASSWORD = 'sans-mot-de-passe';

/** Connexion par mot de passe, rempli par le gestionnaire. Le code par e-mail sert la première fois et en cas d'oubli : `byCode` y mène tout de suite. `invitation` : code reçu dans un lien, déjà rempli. */
export function loginPage(back: string, byCode = false, invitation = ''): HTMLElement {
  const page = h('main.page.connexion');
  const invited = inviteField(invitation);
  const error = h('p.erreur', { role: 'alert' });
  const form = (submit: () => Promise<void>, ...children: (Node | string)[]) => {
    const b = h('button.bouton.grand', { type: 'submit' }, tr('Continuer'));
    return h('form', { onsubmit: async (e: Event) => {
      e.preventDefault(); b.disabled = true; error.textContent = '';
      try { await submit(); } catch (x) { error.textContent = (x as Error).message; }
      b.disabled = false;
    } }, ...children, error, b);
  };
  const head = () => h('header.affiche.houle.nuit', {}, h('h1', {}, tr('Connexion')));
  const why = () => h('p', {}, h('strong', {}, tr('Un compte pour jeter tes bouteilles et garder ton carnet. Pour chercher, pas besoin.')));
  const invite = () => inviteNote(tr('Pendant la bêta, les comptes sont ouverts sur invitation.'));
  const other = (label: string, act: () => void) => h('button.lien', { type: 'button', onclick: () => { error.textContent = ''; act(); } }, label);
  const enter = async (r: Entered, next: () => void) => {
    session.set(r.token);
    await protect();
    void sendWaiting();
    void claimFinds().catch(() => {});
    if (r.terms === false) fill(page, h('h1', {}, tr('Avant de commencer')), termsForm(next)); else next();
  };
  // Avec les SMS réglés, le même champ accepte un numéro. Avec Google ou Apple réglés, leurs boutons paraissent.
  const offered = modes();
  const label = () => { const t = h('span', {}, tr('Ton adresse e-mail')); void offered.then((m) => { if (m.includes('telephone')) t.textContent = tr('E-mail ou numéro de téléphone'); }); return t; };
  const address = (value: string) => { const e = h('input', { type: 'email', name: 'username', required: true, autocomplete: 'username', value }); void offered.then((m) => { if (m.includes('telephone')) { e.type = 'text'; e.inputMode = 'email'; e.autocapitalize = 'none'; } }); return e; };
  const outside = () => {
    const box = h('div.externes');
    void offered.then((m) => fill(box, ...(['apple', 'google'] as Outside[]).filter((w) => m.includes(w)).map((w) => h('button.contour.grand', { type: 'button', onclick: async () => {
      error.textContent = '';
      try { await depart(w, back); } catch (e) { error.textContent = (e as Error).message; }
    } }, withLabel(w)))));
    return box;
  };
  const askPassword = (value = '') => {
    const email = address(value);
    const password = h('input', { type: 'password', name: 'current-password', required: true, autocomplete: 'current-password' });
    fill(page, head(), waitingList(), why(),
      form(async () => enter(await api<Entered>('POST', '/auth/password', { email: email.value, password: password.value, lang: LANG, device: deviceName() }), () => go(back)),
        h('label.champ', {}, label(), email), h('label.champ', {}, tr('Mot de passe'), password)),
      h('p.doux', {}, tr('Première fois, ou pas de mot de passe ?')),
      h('button.contour.grand', { type: 'button', onclick: () => { error.textContent = ''; askEmail(email.value); } }, tr('Recevoir un code')), outside(), invite());
    (value ? password : email).focus();
  };
  const askEmail = (value = '') => {
    const email = address(value);
    fill(page, invitation ? h('header.affiche.houle.nuit', {}, h('h1', {}, tr('Bienvenue à bord'))) : head(), waitingList(), invitation ? h('p', {}, h('strong', {}, tr('Quelqu\'un t\'invite sur Bouteille Ocean. Crée ton compte avec ton e-mail : il servira aussi dans l\'app.'))) : null, h('p.doux', {}, tr('On t\'envoie un code. Tu pourras ensuite choisir un mot de passe, à enregistrer sur ton appareil.')),
      form(async () => { await api('POST', '/auth/code', { email: email.value, lang: LANG, ...invited.value() }); askCode(email.value); }, h('label.champ', {}, label(), email), invited.box),
      other(tr('J\'ai un mot de passe'), () => askPassword(email.value)));
    email.focus();
  };
  const askCode = (email: string) => {
    const code = h('input.code', { inputMode: 'numeric', autocomplete: 'one-time-code', required: true, maxLength: 7 });
    fill(page, h('h1', {}, tr('Ton code')), h('p.doux', {}, tr`Si ${email} a un compte ou une invitation, un code à 6 chiffres vient d'arriver. Regarde aussi dans les indésirables.`),
      form(async () => enter(await api<Entered>('POST', '/auth/verify', { email, code: code.value, lang: LANG, device: deviceName() }), () => (byCode || !localStorage.getItem(NO_PASSWORD) ? choose(email) : go(back))), h('label.champ', {}, tr('Code à 6 chiffres'), code)),
      other(tr('Changer d\'adresse ou recevoir un autre code'), () => askEmail(email)), inviteNote(tr('Rien reçu ? Pour créer un compte pendant la bêta, il faut un code d\'invitation.')));
    code.focus();
  };
  const choose = (email: string) => fill(page, h('h1', {}, tr('Mot de passe')), h('p.doux', {}, tr('Accepte de l\'enregistrer quand ton appareil le propose : il se remplira tout seul la prochaine fois.')),
    passwordForm(email, false, () => go(back)), h('button.lien', { type: 'button', onclick: () => { localStorage.setItem(NO_PASSWORD, '1'); go(back); } }, tr('Continuer sans mot de passe')));
  /** Google ou Apple ne répond pas de l'adresse, ou la personne a déjà un compte : un code prouve lequel, puis les deux sont reliés. */
  const proveFirst = (swap: (more?: object) => Promise<Ticket>, value: string, sent = false) => {
    if (!sent) {
      const email = address(value);
      fill(page, h('h1', {}, tr('Ton compte')), h('p.doux', {}, tr('Un code vérifie que ce compte est bien à toi. Il ne sera plus demandé ensuite.')),
        form(async () => { await api('POST', '/auth/code', { email: email.value, lang: LANG }); proveFirst(swap, email.value, true); }, h('label.champ', {}, label(), email)));
      email.focus();
      return;
    }
    const code = h('input.code', { inputMode: 'numeric', autocomplete: 'one-time-code', required: true, maxLength: 7 });
    fill(page, h('h1', {}, tr('Ton code')), h('p.doux', {}, tr`Si ${value} a un compte ou une invitation, un code à 6 chiffres vient d'arriver. Regarde aussi dans les indésirables.`),
      form(async () => arrive(swap, await swap({ email: value, code: code.value })), h('label.champ', {}, tr('Code à 6 chiffres'), code)),
      other(tr('Changer d\'adresse ou recevoir un autre code'), () => proveFirst(swap, value)));
    code.focus();
  };
  const arrive = async (swap: (more?: object) => Promise<Ticket>, t: Ticket): Promise<void> => {
    if (isEntered(t)) await enter(t, () => go(trip!.back));
    else if ('linked' in t) linked(trip!.back);
    else if (t.need === 'code') proveFirst(swap, t.email);
    else fill(page, h('h1', {}, tr('As-tu déjà un compte ?')), h('p.doux', {}, tr('Apple masque ton adresse : on ne peut pas retrouver ton compte tout seul.')),
      h('button.bouton.grand', { type: 'button', onclick: () => proveFirst(swap, '') }, tr('J\'ai déjà un compte')),
      form(async () => arrive(swap, await swap({ create: true })), h('p.doux', {}, tr('Sinon, continue pour en créer un.'))));
  };
  const trip = comeBack();
  if (trip) {
    const again = (message: string) => { if (session.get()) { go(trip.back); return; } askPassword(); error.textContent = message; };
    if (!trip.swap) queueMicrotask(() => again(tr('La connexion n\'a pas abouti. Réessaie.')));
    else { const { swap } = trip; fill(page, h('p.doux', {}, tr('Chargement…'))); void swap().then((t) => arrive(swap, t)).catch((e: Error) => again(e.message)); }
  } else if (byCode || invitation) askEmail(); else askPassword();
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
  const secret = h('div'), manage = h('span'), guests = h('div'), accord = h('section');
  const mail = h('input', { type: 'checkbox', onchange: () => { mail.disabled = true; void api('PATCH', '/me', { mail_news: mail.checked }).catch((e: Error) => { mail.checked = !mail.checked; fail(e); }).finally(() => { mail.disabled = false; }); } });
  api<{ email: string; moderator: boolean; terms?: boolean; mail_news?: boolean; password?: boolean }>('GET', '/me').then((m) => {
    mail.checked = !!m.mail_news;
    // Un compte créé avec un téléphone n'a pas d'adresse où écrire.
    if (!m.email.includes('@')) mail.parentElement?.remove();
    who.textContent = m.email;
    secret.append(passwordBox(m.email, !!m.password));
    if (m.terms === false) fill(accord, h('h2', {}, tr('Conditions d\'utilisation')), termsForm(() => accord.replaceChildren()));
    if (m.moderator) { manage.append(h('a', { href: '/moderation' }, tr('Modération'))); guests.append(inviteBox()); }
  }).catch(() => {});
  const blocked = h('section');
  const loadBlocked = (): Promise<void> => api<{ blocks: Block[] }>('GET', '/blocks').then(({ blocks }) => {
    fill(blocked, blocks.length ? h('h2', {}, tr('Personnes bloquées')) : null, blocks.length ? h('ul.miennes', {}, ...blocks.map((k) => h('li', {}, h('span', {}, k.label),
      h('button.lien', { type: 'button', onclick: () => void api('DELETE', `/blocks/${k.id}`).then(loadBlocked).catch(fail) }, tr('Débloquer'))))) : null);
  });
  void loadBlocked().catch(() => {});
  return h('main.page', {}, logbookHead('jetees'), accord, waitingList(), error, list, paths, earth, traceBox(), guests, blocked, h('section.compte', {}, h('h2', {}, tr('Mon compte')), who, h('label.coche', {}, mail, tr('M\'écrire quand on trouve une de mes bouteilles, au plus une fois par jour et par bouteille')), manage, secret, accessBox(), devicesBox(),
    h('button.lien', { type: 'button', onclick: async () => { await api('POST', '/logout').catch(() => {}); session.set(null); localStorage.removeItem('mes-publiques'); forgetNews(); go('/carte'); } }, tr('Me déconnecter')),
    h('button.lien', { type: 'button', onclick: () => void api<object>('GET', '/me/export').then((all) => download('bouteille-ocean-mes-donnees.json', 'application/json', JSON.stringify(all, null, 2))).catch(fail) }, tr('Télécharger mes données')),
    confirm(tr('Supprimer mon compte'), tr('Supprimer le compte et toutes ses bouteilles ?'), async () => { await api('DELETE', '/me'); session.set(null); go('/carte'); })));
}
