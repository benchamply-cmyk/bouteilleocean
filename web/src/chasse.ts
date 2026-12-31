import { SEA_ADVICE } from '../../core/textes.ts';
import { atSea } from '../../core/passeport.ts';
import { loadCountries } from './recherche.ts';
import { distanceKm, frame, read3d } from '../../core/geo.ts';
import { ARRIVE_KM, ARRIVE_MS, ARRIVE_WAIT, landing } from '../../core/vol.ts';
import { etapeOf } from '../../core/etape.ts';
import { isAnywhere, metres, restOf, ZONE_M } from '../../core/recap.ts';
import { api, session, type FileView, type Hint, type Leg, type Look, type Opened, type Phrase, type Place, type PublicBottle } from './api.ts';
import { closedLines } from './voile.ts';
import { closedText, hiddenFiles } from '../../core/voile.ts';
import { contents, filesView } from './fichiers.ts';
import { afterFind } from './reponse.ts';
import { footLinks } from './pied.ts';
import { day, fill, h, said, sureButton } from './dom.ts';
import { closeTip, resetTips, tip } from './bulles.ts';
import { shareRoom } from './place.ts';
import { moving, papier, phraseBox } from './papier.ts';
import { teaser } from '../../core/papier.ts';
import { guideView, myTrail } from './guide.ts';
import { sinceBox } from './depuis.ts';
import { chooseMap } from './fond.ts';
import { findOf, forgetSteps, foundIds, syncFound, proof, receiptFor, remember, steps } from './trouvailles.ts';
import { closeKeep, keepButton, offerCopy } from './garder.ts';
import type { What } from '../../core/garder.ts';
import { directions, placeSheet } from './lieu.ts';
import { bottleThing } from '../../core/partage.ts';
import { shareButton } from './partager.ts';
import { isBroken } from '../../core/ouverture.ts';
import { breakOpen, loadFilm } from './ouverture.ts';
import { reportZone } from './textes.ts';
import { searchBox } from './recherche.ts';
import { onBack, visit } from './nav.ts';
import { myTrace } from './trace.ts';
import { pointsOf } from '../../core/trace.ts';
import { locate, type Fix } from './position.ts';
import { LANG, LOCALE, tr } from '../../core/langue.ts';

/** Rayon affiché, en km, autour d'une position approximative. */
export const RADIUS: Record<Place, number> = { exacte: 0, quartier: ZONE_M.quartier / 1000, region: ZONE_M.region / 1000 };

const away = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toLocaleString(LOCALE, { maximumFractionDigits: d < 10 ? 1 : 0 })} km`);

const name = (b: PublicBottle) => b.title || tr`Bouteille n° ${b.num}`;

/** Bouteille ouverte : son titre en grand sur la photo, sa feuille et le signalement. Commune à la chasse et au lien privé. `found` est la date de découverte, si elle compte. */
export function opened(title: string, o: Look & { title?: string; body?: string; phrase?: Phrase | null; from: string; num: number; thrown_at: string; files?: FileView[] }, report: Parameters<typeof reportZone>[2], found?: string): HTMLElement {
  const zone = reportZone(tr('Signaler ce message'), 'message', report);
  return h('div.ouverte', {}, h('header.affiche.plage.nuit', { tabIndex: -1 }, o.title ? h('p.trouvee', {}, title) : null, said('h1', o.title, title)),
    h(`${papier(o)}.deplie`, { role: 'article' }, o.phrase ? h('p.phrase.ecrit', {}, o.phrase.text) : null, o.body ? moving(o.body, o.motion) : null, filesView(o.files),
      said('p.signature', o.from, tr('Sans signature')), h('p.cachet', {}, tr`Bouteille n° ${o.num}, jetée le ${day(o.thrown_at)}${found ? tr`, trouvée le ${day(found)}` : ''}`)), zone);
}

/** Messages d'avant, dans une bouteille qui a voyagé. */
const legsBox = (legs: Leg[] = []): HTMLElement | null => (legs.length ? h('section.voyages', {}, h('h2', {}, tr('Elle a voyagé')), h('p.doux', {}, tr('Ce qu\'elle disait avant d\'arriver ici, du premier message au dernier.')),
  ...legs.map((l) => h('article.papier', {}, l.title ? said('h3', l.title) : null, l.body ? h('p.texte', {}, l.body) : null, filesView(l.files), h('p.signature', {}, l.from || tr('Sans signature')), h('p.cachet', {}, tr`Bouteille n° ${l.num}, jetée le ${day(l.thrown_at)}`)))) : null);

/** Bloquer l'auteur : ses bouteilles quittent ma carte, et les miennes quittent la sienne. */
function blockBox(id: string): HTMLElement {
  const box = h('div.signaler');
  box.append(sureButton(tr('Bloquer cette personne'), tr('Ne plus voir ses bouteilles, ni elle les tiennes ?'), async () => {
    try { forgetSteps((await api<{ hidden: string[] }>('POST', '/blocks', { bottle_id: id })).hidden); fill(box, h('p', { role: 'status' }, tr('Personne bloquée. Tu peux changer d\'avis dans ton carnet, sous « Jetées ».'))); }
    catch (e) { fill(box, h('p.erreur', { role: 'alert' }, (e as Error).message)); }
  }));
  return box;
}

/** Suivi en cours, un seul à la fois. Il s'arrête avant une demande précise, que certains navigateurs font sinon attendre. */
let watch = 0, follow: (() => void) | null = null;
const stopWatch = () => { if (watch) navigator.geolocation.clearWatch(watch); watch = 0; };

/** Rend la main au bouton d'indices qui suivait la marche, quand un autre prend le relais. */
let release: (() => void) | null = null;

/** Phrase et indices dévoilés en marchant. Le suivi s'arrête dès que la page affichée change. */
function hintBox(b: PublicBottle, base: string, guide: ReturnType<typeof guideView> | null, moved: (p: Fix) => void): HTMLElement {
  const list = h('ol.indices'), status = h('p.doux', { role: 'status' }, !b.hints ? '' : tr`${b.hints > 1 ? tr`${b.hints} indices se dévoilent` : tr('Un indice se dévoile')} quand tu approches.`);
  const phrase = b.phrase ? phraseBox(b, b.phrase) : null;
  let last: { p: Fix; at: number } | null = null;
  const ask = async (p: Fix) => {
    if (!box.isConnected) return stopWatch();
    moved(p);
    phrase?.draw(p);
    guide?.step(p);
    if (!b.hints) { status.textContent = guide ? tr('Ton chemin s\'enregistre sur cet appareil, tant que cette page est ouverte.') : ''; return; }
    // Une demande au plus toutes les 10 secondes, et seulement après un vrai déplacement.
    if (last && (Date.now() - last.at < 10_000 || distanceKm(last.p, p) < 0.02)) return;
    last = { p, at: Date.now() };
    try {
      const r = await api<{ hints: Hint[]; next: number | null }>('POST', `${base}/hints`, { ...p, ...proof(b.id) });
      fill(list, ...r.hints.map((x) => h('li', {}, x.text)));
      status.textContent = r.next === null ? tr('Tu as tous les indices.') : tr`Prochain indice à moins de ${metres(r.next)}.`;
    } catch (e) { status.textContent = (e as Error).message; }
  };
  const label = guide ? tr('Guidez-moi') : b.hints ? tr('Chercher les indices') : tr('Suivre mon approche');
  const go = h('button.contour', { type: 'button', onclick: async () => {
    release?.();
    const mine = release = () => { go.disabled = false; go.textContent = label; };
    go.disabled = true; status.textContent = tr('Recherche de ta position…');
    stopWatch();
    try {
      await ask(await locate());
      if (release !== mine) return;
      go.textContent = guide ? tr('Tu es guidé pendant que tu marches') : b.hints ? tr('Indices suivis pendant que tu marches') : tr('Phrase suivie pendant que tu marches');
      follow = () => { if (box.isConnected && !watch) watch = navigator.geolocation.watchPosition((q) => void ask({ lat: q.coords.latitude, lon: q.coords.longitude, accuracy: q.coords.accuracy }), () => {}, { enableHighAccuracy: true }); };
      follow();
    } catch (e) { go.disabled = false; status.textContent = (e as Error).message; }
  } }, label);
  const box = h('section.jeu', {}, ...(guide ? [h('h2', {}, tr('Guidez-moi')), guide.el, go, b.hints ? null : status] : []), phrase?.el, ...(b.hints ? [h('h2', {}, tr('Indices')), list, status] : guide ? [] : [status]), guide ? null : go);
  return box;
}

/** Prise par une autre personne : bouteille unique, déjà ouverte ailleurs. */
const taken = (b: PublicBottle) => b.once && b.found > 0 && !findOf(b.id);

/** Ce qui se voit d'une bouteille avant de l'ouvrir : passages et fichiers visibles, puis ce qui reste à découvrir. */
export function closedView(b: PublicBottle, more: string): (HTMLElement | null)[] {
  const text = closedText(b), left = contents(hiddenFiles(b)), files = filesView(b.files);
  files?.classList.add('fermee');
  return [text.length ? closedLines(text) : said('p.indice', teaser(b).said ? teaser(b).text : '', teaser(b).text), files, b.body ? null : h('p.suite', {}, more), left ? h('p', {}, tr`Dedans, à découvrir : ${left}.`) : null];
}

type Approach = {
  panel: HTMLElement; back: HTMLElement | null; /** Adresse de la bouteille dans l'API : /carte/… ou, pour une privée, /b/… */ base: string; /** Lien d'une privée, à partager. */ url?: string;
  me: () => Fix | null; moved: (p: Fix) => void; opened: () => void; next: (id: string) => void; /** La carte la montre à tous. */ seen: boolean;
};
/** Fiche d'une bouteille à trouver, jusqu'à son ouverture sur place. La même pour la carte et pour une bouteille privée. */
export function approach(b: PublicBottle, { panel, back, base, url, me, moved, opened: done, next, seen }: Approach): void {
    const id = b.id, pub = base.startsWith('/carte/');
    const ready = Date.parse(b.arrives_at) <= Date.now();
    const status = h('p.etat', { role: 'status' });
    const known = findOf(id), any = isAnywhere(b);
    const gone = taken(b);
    const copy = (o: Opened): What => ({ ...(pub ? { id } : { secret: base.slice('/b/'.length) }), receipt: o.receipt || undefined });
    const open = async (e: Event) => {
      const button = e.currentTarget as HTMLButtonElement;
      button.disabled = true; status.className = 'etat'; status.textContent = known || any ? '' : tr('Recherche de ta position…');
      try {
        if (!known && !any) { stopWatch(); moved(await locate()); }
        const o = await api<Opened>('POST', `${base}/open`, { ...(known ? {} : me()), ...proof(id), receipt: receiptFor(id) });
        remember(o, pub ? undefined : base.slice('/b/'.length));
        const page = opened(o.receipt ? tr('Tu l\'as trouvée.') : tr('Ta bouteille est bien là.'), o, (r) => api('POST', `${base}/report`, { ...r, receipt: o.receipt }), o.receipt ? findOf(id)?.found_at : undefined);
        const show = () => {
          done();
          fill(panel, back, page, legsBox(o.legs), pub ? null : myTrail(o, b, base), o.receipt ? afterFind(o, base, seen ? b : null) : null, placeSheet(o), o.next.length ? h('section.jeu', {}, h('h2', {}, tr('Le parcours continue')), h('p.doux', {}, tr('Cette étape n\'apparaît que pour toi, sur cet appareil et dans ton compte.')),
          ...o.next.map((n) => h('button.bouton', { type: 'button', onclick: () => next(n.id) }, name(n)))) : null, keepButton(copy(o)), pub && o.receipt && session.get() ? blockBox(id) : null);
          panel.scrollTo(0, 0);
          page.querySelector('header')!.focus({ preventScroll: true });
        };
        // Relire ne rejoue pas l'ouverture. Si la personne a changé de bouteille entre-temps, rien ne se joue.
        if (known || !status.isConnected) show(); else await breakOpen(show);
        if (!known && o.receipt && page.isConnected) offerCopy(copy(o));
      } catch (e) {
        button.disabled = false; gesture(); status.className = 'etat erreur'; status.textContent = (e as Error).message;
        follow?.();
      }
    };
    // Un seul bouton principal, celui du moment : y aller, puis ouvrir une fois assez près.
    const actions = h('div.actions'), far = h('p.distance');
    const gesture = () => {
      const p = me(), m = p ? distanceKm(p, b) : null, off = known ? '' : gone ? tr('Déjà trouvée') : ready ? '' : tr`S'ouvre le ${day(b.arrives_at)}`;
      const here = known || any || m !== null && etapeOf(b, m * 1000, p!.accuracy).at === 'place';
      if (here && !known && !off) void loadFilm();
      far.hidden = m === null; far.textContent = m === null ? '' : away(m);
      fill(actions, off ? h('button.bouton.grand', { type: 'button', disabled: true }, off) : null,
        off || here ? null : directions(b, 'a.bouton.grand'),
        !off && here ? h('button.bouton.grand', { type: 'button', onclick: open }, known ? tr('Relire la bouteille') : tr('Ouvrir la bouteille')) : null,
        any && !known ? directions(b) : null,
        off || here ? null : h('button.lien', { type: 'button', onclick: open }, tr('Je suis déjà sur place')),
        shareButton(() => bottleThing(location.origin, b, pub ? undefined : url)));
    };
    gesture();
    const sea = h('p.conseil', { hidden: true }, SEA_ADVICE);
    if (!known) void loadCountries().then((c) => { sea.hidden = !atSea(c, b); });
    const game = (b.hints || b.phrase || !pub) && !known && !any && !gone ? hintBox(b, base, pub ? null : guideView(b, base), (p) => { moved(p); gesture(); }) : null;
    fill(panel, back,
      h('div', {}, h(b.title ? 'h1.ecrit' : 'h1', { tabIndex: -1 }, name(b)), far),
      h('p.doux', {}, [b.from && tr`Par ${b.from}`, tr`jetée le ${day(b.thrown_at)}`, b.found ? tr`trouvée ${b.found} fois` : tr('jamais trouvée')].filter(Boolean).join(', ')),
      ...closedView(b, restOf(b)),
      actions, status,
      // Privée : la carte des environs est ce qu'on vient chercher, juste sous le bouton.
      pub ? null : game,
      placeSheet(b, true),
      b.parcours && !known ? h('p', {}, tr('Elle fait partie d\'un parcours : en l\'ouvrant, tu découvres la suite.')) : null,
      b.once ? h('p', {}, gone ? tr('Bouteille unique : une personne l\'a déjà ouverte.') : tr('Bouteille unique : seule la première personne sur place pourra l\'ouvrir.')) : null,
      b.expires_at ? h('p', {}, tr`Elle disparaît le ${day(b.expires_at)}.`) : null,
      sea,
      b.place === 'exacte' ? null : h('p.doux', {}, tr('Le point est approximatif. La bouteille est quelque part dans la zone entourée.')), pub ? game : null);
    panel.scrollTo(0, 0);
}

/** L'arrivée sur une bouteille ne se joue qu'une fois par visite. */
let arrived = false;

export function mapPage(wanted?: string): HTMLElement {
  let bottles: PublicBottle[] = [];
  /** Celles que tout le monde voit : une étape de parcours n'en est pas. */
  let publicOnes = new Set<string>();
  let me: Fix | null = null;
  const panel = h('section.panneau', { 'aria-label': tr('Bouteilles') });
  /** Bouteilles d'un même endroit, touchées ensemble sur la carte. */
  let stack: string[] | null = null, shown = 100, partial = false;
  // Une version plus ancienne de l'app ouvre ici la vue 3D sur un endroit. L'adresse s'efface : recharger la page ne la relance pas.
  // Bouton « Autour de moi » de la page d'accueil.
  const near = !wanted && new URLSearchParams(location.search).has('proches');
  const relief = wanted ? null : read3d(location.hash);
  if (relief || near) history.replaceState(null, '', '/carte');
  const map = chooseMap({ onSelect: (id) => select(id), onStack: (ids) => { stack = ids; list(); room.sheet('fiche'); panel.scrollTo(0, 0); } }, relief);
  const main = h('main.chasse', {}, map.el, panel), room = shareRoom(main, map.el, panel);
  let seen = foundIds();
  /** Trace du bateau de la personne connectée : elle seule la reçoit. */
  const boat = h('button.lien', { type: 'button', hidden: true }, tr('Voir la trace de mon bateau'));
  void myTrace().then((t) => {
    const points = t ? pointsOf(t) : [];
    if (!points.length) return;
    map.setTrace?.(t!.lines);
    boat.onclick = () => map.look(frame(points));
    boat.hidden = false;
  }).catch(() => {});
  const marker = (b: PublicBottle) => ({ id: b.id, lat: b.lat, lon: b.lon, label: name(b), radius: RADIUS[b.place], done: isBroken(b, seen) });
  const results = h('div'), box = searchBox(foundIds, (moved) => {
    stack = null; shown = 100; drawList();
    const found = box.result();
    if (moved && box.on() && found.length) { map.look(frame(found)); map.wake(); }
  });

  const intro = () => me ? h('h2', {}, tr('Près de toi')) : h('div', {}, h('h1', {}, tr('Va les chercher')),
    h('p.doux', {}, tr('Des messages sont cachés dans le monde. Leur aperçu se lit ici, le reste seulement sur place.')));

  /** Liste et repères, refaits à chaque lettre tapée sans toucher aux champs de recherche. */
  const drawList = () => {
    seen = foundIds();
    const found = box.result(seen), near = stack ? bottles.filter((b) => stack!.includes(b.id)) : [...found];
    if (me) near.sort((a, b) => distanceKm(me!, a) - distanceKm(me!, b));
    map.setMarkers(found.map(marker));
    const all = h('button.lien', { type: 'button', onclick: () => { stack = null; box.clear(); } }, tr('Voir toutes les bouteilles'));
    fill(results,
      h('p.doux', { role: 'status' }, stack ? tr`${near.length} bouteilles au même endroit.` : box.on() ? (near.length > 1 ? tr`${near.length} bouteilles trouvées.` : near.length ? tr('1 bouteille trouvée.') : tr('Aucune bouteille ne correspond.')) : partial ? tr`La carte montre les ${bottles.length.toLocaleString(LOCALE)} bouteilles les plus récentes.` : ''),
      stack || box.on() ? all : null,
      near.length ? h('ul.liste', {}, ...near.slice(0, shown).map((b) => h('li', {}, h('button', { type: 'button', onclick: () => select(b.id) },
        said('strong', b.title, name(b)), h('em', {}, me ? away(distanceKm(me, b)) : ''), h(teaser(b).said ? 'span.extrait.ecrit' : 'span.extrait', {}, teaser(b).text),
        seen.has(b.id) ? h('span.etiquette', {}, tr('Trouvée')) : b.parcours ? h('span.etiquette', {}, tr('Parcours')) : null)))) : null,
      near.length > shown ? h('button.contour', { type: 'button', onclick: () => { shown += 100; drawList(); } }, tr('En voir plus')) : null);
  };

  let endSince: (() => void) | null = null;
  const list = () => {
    endSince?.();
    closeKeep();
    box.set(bottles);
    drawList();
    fill(panel, intro(), boat,
      bottles.length > 1 ? h('button.contour', { type: 'button', 'data-proches': '', onclick: (e: Event) => around(e.currentTarget as HTMLButtonElement) }, me ? tr('Actualiser ma position') : tr('Autour de moi')) : null,
      bottles.length
        ? h('div', {}, box.el, results)
        : h('div.vide', {}, h('p', {}, tr('Pas encore de bouteille ici.')), h('a.bouton', { href: '/ecrire' }, tr('Jeter la première'))),
      h('button.contour', { type: 'button', onclick: (e: Event) => void since(e.currentTarget as HTMLButtonElement) }, tr('Toutes les bouteilles depuis le début')),
      h('p.petit', {}, h('a', { href: LANG === 'fr' ? '/?presentation' : '/en/?presentation', onclick: resetTips }, tr('Comment ça marche')), ' · ', h('a', { href: '/confidentialite' }, tr('Confidentialité')), ...footLinks().flatMap((a) => [' · ', a])));
  };

  /** Toutes les bouteilles depuis le début, à la place des repères. */
  const since = async (b: HTMLButtonElement) => {
    b.disabled = true;
    try {
      const box = await sinceBox(map);
      if (!b.isConnected) return map.setDots?.([]);
      map.setMarkers([]);
      endSince = () => { box.stop(); map.setDots?.([]); endSince = null; };
      fill(panel, h('button.lien', { type: 'button', onclick: list }, tr('← Celles à ouvrir maintenant')), h('h1', {}, tr('Depuis le début')), box.el);
      panel.scrollTo(0, 0);
      map.look({ p: { lat: 25, lon: -15 }, km: 14_000 });
    } catch (e) { b.disabled = false; b.after(h('p.erreur', { role: 'alert' }, (e as Error).message)); }
  };
  const around = async (b: HTMLButtonElement) => {
    b.disabled = true; b.textContent = tr('Recherche de ta position…');
    try { me = await locate(); map.setUser(me); map.center(me); list(); }
    catch (e) { b.disabled = false; b.textContent = tr('Autour de moi'); b.after(h('p.erreur', { role: 'alert' }, (e as Error).message)); }
  };

  /** Ajoute à la carte publique les étapes de parcours déjà dévoilées ici. */
  const merge = () => { bottles = [...bottles, ...steps().filter((s) => !bottles.some((b) => b.id === s.id))]; };


  /** La liste, là où on l'avait laissée. */
  let listAt = 0;
  const toList = () => { closeTip(); room.sheet('fiche'); list(); panel.scrollTo(0, listAt); };
  // Retour du navigateur : d'une bouteille à la liste, ou à la bouteille d'avant, sans recharger la carte.
  onBack((path) => {
    const id = path.split('/')[2];
    if (!/^\/carte(\/|$)/.test(path) || (id && !bottles.some((b) => b.id === id))) return false;
    if (id) select(id); else toList();
    return true;
  });

  const select = (id: string) => {
    const b = bottles.find((q) => q.id === id);
    if (!b) return;
    endSince?.();
    if (location.pathname === '/carte') listAt = panel.scrollTop;
    if (location.pathname !== `/carte/${id}`) visit(`/carte/${id}`);
    closeTip(); room.sheet('fiche');
    setTimeout(() => { if (panel.isConnected && location.pathname === `/carte/${id}` && main.dataset.place === 'fiche') tip('bouteille', [panel]); }, 700);
    closeKeep();
    const draw = () => { seen = foundIds(); map.setMarkers([...new Set([...box.result(), b])].map(marker), id); };
    draw();
    map.center(b, b.place === 'exacte' ? 1000 : 40);
    const back = h('button.lien', { type: 'button', onclick: () => { visit('/carte'); toList(); } }, tr('← Toutes les bouteilles'));
    approach(b, { panel, back, base: `/carte/${id}`, me: () => me, moved: (p) => { me = p; map.setUser(p); }, opened: () => { draw(); room.sheet('lecture'); }, next: (n) => { merge(); select(n); }, seen: publicOnes.has(id) });
  };

  const idle = () => main.isConnected && location.pathname === '/carte';
  const hint = (ms: number) => { if (!wanted) setTimeout(() => { if (idle()) tip('carte', [map.el], () => map.spot?.() ?? null); }, ms); };
  /** La carte descend du monde vers une bouteille encore à ouvrir. La bulle de guidage attend qu'elle soit posée. */
  const arrive = () => {
    const closed = bottles.filter((b) => !isBroken(b, seen)), b = arrived || wanted || near || relief ? null : landing(closed.length ? closed : bottles, me);
    arrived = true;
    if (b) setTimeout(() => { if (idle() && !box.on()) map.arrive(b, ARRIVE_KM); }, ARRIVE_WAIT);
    hint(b ? ARRIVE_WAIT + ARRIVE_MS + 300 : 600);
  };
  panel.append(intro(), h('p.doux', {}, tr('Chargement des bouteilles…')));
  api<{ bottles: PublicBottle[]; partial?: boolean }>('GET', '/carte').then((r) => {
    bottles = r.bottles; publicOnes = new Set(bottles.map((q) => q.id)); partial = !!r.partial;
    merge();
    list();
    arrive();
    void syncFound().then((more) => { if (more && results.isConnected) drawList(); });
    if (near) { const b = panel.querySelector<HTMLButtonElement>('[data-proches]'); if (b) void around(b); }
    if (!wanted) return;
    if (bottles.some((b) => b.id === wanted)) select(wanted);
    else panel.prepend(h('p.erreur', { role: 'alert' }, tr('Cette bouteille n\'est plus sur la carte.')));
  }).catch((e: Error) => fill(panel, intro(), h('p.erreur', { role: 'alert' }, e.message), h('button.contour', { type: 'button', onclick: () => location.reload() }, tr('Réessayer'))));
  return main;
}
