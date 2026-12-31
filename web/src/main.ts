import { session } from './api.ts';
import { h, menuIcon } from './dom.ts';
import { accountPage, loginPage } from './compte.ts';
import { mapPage } from './chasse.ts';
import { globePage } from './globeapp.ts';
import { letterPage } from './lettre.ts';
import { textPage } from './textes.ts';
import { moderationPage } from './moderation.ts';
import { passportPage } from './passeport.ts';
import { tracePage } from './trace.ts';
import { tripLink, tripPage } from './traversee.ts';
import { trailPage } from './parcours.ts';
import { writePage } from './ecrire.ts';
import { markMenu } from './nouvelles.ts';
import { closeTip, resetTips } from './bulles.ts';
import { footLinks } from './pied.ts';
import { trophyPage } from './trophee.ts';
import { again, back, go, setRouter, visit } from './nav.ts';
import { recover } from './appareils.ts';
import { keepLang } from './accueil.ts';
import { startOffline } from './horsligne.ts';
import { LANG, tr } from '../../core/langue.ts';

document.documentElement.lang = LANG;
const app = document.getElementById('app')!;
const pages: [RegExp, string, (arg?: string) => HTMLElement][] = [
  [/^\/carte$/, tr('La carte'), () => mapPage()],
  [/^\/carte\/([A-Za-z0-9-]{8,64})$/, tr('Une bouteille à trouver'), mapPage],
  [/^\/ecrire(?:\/([A-Za-z0-9-]{8,64}))?$/, tr('Jeter une bouteille'), (id) => (id && !session.get() ? loginPage(`/ecrire/${id}`) : writePage(id))],
  [/^\/parcours\/([A-Za-z0-9-]{8,64})$/, tr('Mon parcours'), (id) => (session.get() ? trailPage(id!) : loginPage(`/parcours/${id}`))],
  [/^\/mes-bouteilles$/, tr('Mes bouteilles'), () => (session.get() ? accountPage() : loginPage('/mes-bouteilles'))],
  [/^\/passeport$/, tr('Mon carnet de bord'), () => passportPage()],
  [/^\/connexion$/, tr('Connexion'), () => { const q = new URLSearchParams(location.search); return loginPage(q.get('retour') ?? '/mes-bouteilles', q.has('code')); }],
  [/^\/invitation\/([A-Za-z0-9-]{4,40})[^/]*$/, tr('Une invitation'), (code) => (session.get() ? h('main.page', {}, h('h1', {}, tr('Bienvenue à bord')), h('p', {}, tr('Ton compte est déjà ouvert sur cet appareil.')), h('a.bouton', { href: '/carte' }, tr('Voir la carte'))) : loginPage('/carte', false, code))],
  [/^\/b\/([A-Za-z0-9_-]{12,120})$/, tr('Une bouteille pour toi'), letterPage],
  [/^\/trouvaille$/, tr('Ma trouvaille'), trophyPage],
  [/^\/voyage$/, tr('Voyage'), () => tripPage()],
  [/^\/trace\/([A-Za-z0-9_-]{32})$/, tr('Un trajet en mer'), tracePage],
  [/^\/moderation$/, tr('Modération'), () => (session.get() ? moderationPage() : loginPage('/moderation'))],
  [/^\/confidentialite$/, tr('Confidentialité'), () => textPage('confidentialite')],
  [/^\/conditions$/, tr('Conditions d\'utilisation'), () => textPage('conditions')],
  [/^\/mentions-legales$/, tr('Mentions légales'), () => textPage('mentions')],
];

/** Change de langue sans quitter la page. Le choix est gardé sur l'appareil. */
function switchLang(e: Event) {
  e.preventDefault();
  keepLang(LANG === 'fr' ? 'en' : 'fr');
  location.reload();
}

/** La page de présentation, même pour une personne qui arrive d'habitude sur la carte. */
const how = () => h('a', { href: LANG === 'fr' ? '/?presentation' : '/en/?presentation', onclick: resetTips }, tr('Comment ça marche'));

/** Heure de la dernière visite de la carte, ou de toute page pour une personne connectée. L'accueil la lit (entree.js) : passé une heure, il se montre de nouveau. */
function noteVisit() {
  try { if (session.get() || /^\/carte(\/|$)/.test(location.pathname)) localStorage.setItem('carte-vue', String(Date.now())); } catch { /* stockage refusé : l'accueil se montrera */ }
}

function render() {
  noteVisit();
  closeTip();
  const path = location.pathname.replace(/(.)\/$/, '$1');
  const hit = pages.map(([re, title, page]) => ({ m: re.exec(path), title, page })).find((p) => p.m);
  if (path === '/globe') return app.replaceChildren(globePage());
  if (path === '/trouvaille' && 'ReactNativeWebView' in window) return app.replaceChildren(trophyPage());
  document.title = hit ? tr`${hit.title} · Bouteille Ocean` : tr('Bouteille Ocean');
  const link = (to: string, icon: Parameters<typeof menuIcon>[0], text: string | HTMLElement[], cls = 'a', also = to) => h(cls, { href: to, 'aria-current': path === to || path === also ? 'page' : undefined }, menuIcon(icon), ...[text].flat());
  const logbook = link('/passeport', 'passeport', tr('Carnet'), 'a', '/mes-bouteilles');
  // Sur téléphone, « Connexion » reste en haut : la barre du bas garde les trois pages de l'app.
  const signIn = session.get() || path === '/connexion' ? null : h('a.entrer', { href: '/connexion' }, tr('Connexion'));
  void markMenu(logbook, tr('Carnet')).catch(() => {});
  // Le Pacifique derrière le carnet, l'Atlantique ailleurs.
  app.dataset.mer = /^\/(passeport|mes-bouteilles|parcours)/.test(path) ? 'pacifique' : 'atlantique';
  app.replaceChildren(
    h('header.haut', {}, h('a.marque', { href: LANG === 'fr' ? '/' : '/en/' }, h('img', { src: '/icone.svg', alt: '', width: 32, height: 32 }), tr('Bouteille Ocean')), signIn,
      h('nav', {}, link('/carte', 'carte', tr('Carte')), tripLink(link('/voyage', 'voyage', tr('Voyage'))), logbook, link('/ecrire', 'miennes', [h('span.court', {}, tr('Jeter')), h('span.long', {}, tr('Jeter une bouteille'))], 'a.bouton'))),
    hit ? hit.page(hit.m![1]) : h('main.page', {}, h('h1', {}, tr('Rien à cet endroit')), h('p', {}, h('a', { href: '/carte' }, tr('Revenir à la carte')))),
  );
  if (!path.startsWith('/carte')) {
    const foot = h('footer.bas', {}, how(), h('a', { href: '/conditions' }, tr('Conditions')), h('a', { href: '/confidentialite' }, tr('Confidentialité')), h('a', { href: '/mentions-legales' }, tr('Mentions légales')),
      h('a', { href: LANG === 'fr' ? '/en/' : '/', lang: LANG === 'fr' ? 'en' : 'fr', onclick: switchLang }, LANG === 'fr' ? 'English' : 'Français'), ...footLinks());
    app.append(foot);
  }
  scrollTo(0, 0);
}

setRouter(render);
addEventListener('bouteilles-envoyees', () => { if (location.pathname === '/mes-bouteilles') again(); });
startOffline();
addEventListener('pagehide', noteVisit);
addEventListener('popstate', back);
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.origin !== location.origin || a.pathname === '/' || a.pathname === '/en/' || /^\/(api|bouteille)\//.test(a.pathname)) return;
  e.preventDefault();
  visit(a.href);
  again();
});
render();
// La mémoire de la page a été vidée par le navigateur, mais la connexion tient toujours.
void recover().then((back) => {
  if (!back) return;
  if (location.pathname === '/connexion') go(new URLSearchParams(location.search).get('retour') ?? '/mes-bouteilles'); else again();
});
