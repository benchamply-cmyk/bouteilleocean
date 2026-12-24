import { SEA_ADVICE } from '../../core/textes.ts';
import { atSea } from '../../core/passeport.ts';
import { loadCountries } from './recherche.ts';
import { distanceKm, frame, googleEarthUrl, googleMapsUrl } from '../../core/geo.ts';
import { api, session, type Attached, type FileView, type Hint, type Opened, type Place, type PublicBottle } from './api.ts';
import { contents, filesView, keepFile, shrinkPhoto, upload } from './fichiers.ts';
import { day, fill, h, sureButton } from './dom.ts';
import { chooseMap } from './fond.ts';
import { findOf, forgetSteps, foundIds, syncFound, markSigned, proof, receiptFor, remember, steps } from './trouvailles.ts';
import { directions, placeSheet, shareButton } from './lieu.ts';
import { reportZone } from './textes.ts';
import { searchBox } from './recherche.ts';
import { locate, type Fix } from './position.ts';

/** Rayon affiché, en km, autour d'une position approximative. */
export const RADIUS: Record<Place, number> = { exacte: 0, quartier: 0.8, region: 8 };

const away = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toLocaleString('fr-FR', { maximumFractionDigits: d < 10 ? 1 : 0 })} km`);

const teaser = (b: PublicBottle) => b.body || b.preview || (b.hints ? `${b.hints} indice${b.hints > 1 ? 's' : ''} à découvrir en approchant` : 'Aucun indice');
const name = (b: PublicBottle) => b.title || `Bouteille n° ${b.num}`;

/** Bouteille ouverte : son titre en grand sur la photo, sa feuille et le signalement. Commune à la chasse et au lien privé. `found` est la date de découverte, si elle compte. */
export function opened(title: string, o: { title?: string; body?: string; from: string; num: number; thrown_at: string; files?: FileView[] }, report: Parameters<typeof reportZone>[2], found?: string): HTMLElement {
  const zone = reportZone('Signaler ce message', 'message', report);
  return h('div.ouverte', {}, h('header.affiche.plage.nuit', { tabIndex: -1 }, o.title ? h('p.trouvee', {}, title) : null, h('h1', {}, o.title || title)),
    h('article.papier.deplie', {}, o.body ? h('p.texte', {}, o.body) : null, filesView(o.files),
      h('p.signature', {}, o.from || 'Sans signature'), h('p.cachet', {}, `Bouteille n° ${o.num}, jetée le ${day(o.thrown_at)}${found ? `, trouvée le ${day(found)}` : ''}`)), zone);
}

/** Mot laissé à l'auteur après l'ouverture. */
function logForm(o: Opened): HTMLElement {
  const box = h('section.carnet');
  if (o.signed) return h('p.doux', {}, 'Tu as laissé un mot dans la bouteille.');
  const note = h('textarea', { maxLength: 280, rows: 3 }), who = h('input', { maxLength: 60, autocomplete: 'given-name' });
  const error = h('p.erreur', { role: 'alert' });
  let photo: Attached | null = null;
  const pick = h('input', { type: 'file', accept: 'image/*', onchange: () => { photo = null; } });
  const send = h('button.bouton', { type: 'button', onclick: async () => {
    send.disabled = true; error.textContent = '';
    try {
      if (!note.value.trim() && !who.value.trim()) throw new Error('Écris un mot ou ton prénom.');
      const f = pick.files?.[0];
      if (f) await upload(`/carte/${o.id}/media`, (photo ??= await keepFile('photo', await shrinkPhoto(f))), { receipt: o.receipt });
      await api('POST', `/carte/${o.id}/note`, { receipt: o.receipt, note: note.value, name: who.value });
      markSigned(o.id);
      box.replaceChildren(h('p', { role: 'status' }, 'Ton mot est dans la bouteille.'));
    } catch (e) { send.disabled = false; error.textContent = (e as Error).message; }
  } }, 'Laisser ce mot');
  box.append(h('h2', {}, 'Laisse un mot dans la bouteille'), h('p.doux', {}, 'Seule la personne qui a écrit la bouteille le lira.'),
    h('label.champ', {}, 'Ton mot', note), h('label.champ', {}, 'Ton prénom', who), h('label.champ', {}, 'Une photo (facultatif)', pick), error, send);
  return box;
}

/** Bloquer l'auteur : ses bouteilles quittent ma carte, et les miennes quittent la sienne. */
function blockBox(id: string): HTMLElement {
  const box = h('div.signaler');
  box.append(sureButton('Bloquer cette personne', 'Ne plus voir ses bouteilles, ni elle les tiennes ?', async () => {
    try { forgetSteps((await api<{ hidden: string[] }>('POST', '/blocks', { bottle_id: id })).hidden); fill(box, h('p', { role: 'status' }, 'Personne bloquée. Tu peux changer d\'avis dans « Mes bouteilles ».')); }
    catch (e) { fill(box, h('p.erreur', { role: 'alert' }, (e as Error).message)); }
  }));
  return box;
}

export const metres = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString('fr-FR')} km`);

/** Suivi en cours, un seul à la fois. Il s'arrête avant une demande précise, que certains navigateurs font sinon attendre. */
let watch = 0, follow: (() => void) | null = null;
const stopWatch = () => { if (watch) navigator.geolocation.clearWatch(watch); watch = 0; };

/** Rend la main au bouton d'indices qui suivait la marche, quand un autre prend le relais. */
let release: (() => void) | null = null;

/** Indices dévoilés en marchant. Le suivi s'arrête dès que la page affichée change. Dans la liste (`short`), le bouton est seul tant qu'on ne l'a pas touché. */
function hintBox(b: PublicBottle, moved: (p: Fix) => void, short = false): HTMLElement {
  const list = h('ol.indices'), status = h('p.doux', { role: 'status' }, short ? '' : `${b.hints > 1 ? `${b.hints} indices se dévoilent` : 'Un indice se dévoile'} quand tu approches.`);
  let last: { p: Fix; at: number } | null = null;
  const ask = async (p: Fix) => {
    if (!box.isConnected) return stopWatch();
    moved(p);
    // Une demande au plus toutes les 10 secondes, et seulement après un vrai déplacement.
    if (last && (Date.now() - last.at < 10_000 || distanceKm(last.p, p) < 0.02)) return;
    last = { p, at: Date.now() };
    try {
      const r = await api<{ hints: Hint[]; next: number | null }>('POST', `/carte/${b.id}/hints`, { ...p, ...proof(b.id) });
      fill(list, ...r.hints.map((x) => h('li', {}, x.text)));
      status.textContent = r.next === null ? 'Tu as tous les indices.' : `Prochain indice à moins de ${metres(r.next)}.`;
    } catch (e) { status.textContent = (e as Error).message; }
  };
  const label = 'Chercher les indices';
  const go = h('button.contour', { type: 'button', 'aria-label': short ? `${label} : ${name(b)}` : null, onclick: async () => {
    release?.();
    const mine = release = () => { go.disabled = false; go.textContent = label; };
    go.disabled = true; status.textContent = 'Recherche de ta position…';
    stopWatch();
    try {
      await ask(await locate());
      if (release !== mine) return;
      go.textContent = 'Indices suivis pendant que tu marches';
      follow = () => { if (box.isConnected && !watch) watch = navigator.geolocation.watchPosition((q) => void ask({ lat: q.coords.latitude, lon: q.coords.longitude, accuracy: q.coords.accuracy }), () => {}, { enableHighAccuracy: true }); };
      follow();
    } catch (e) { go.disabled = false; status.textContent = (e as Error).message; }
  } }, label);
  const box = short ? h('div.jeu-court', {}, go, list, status) : h('section.jeu', {}, h('h2', {}, 'Indices'), list, status, go);
  return box;
}

/** Liens vers Google, sur la position publique : celle d'une bouteille approximative l'est déjà. */
const googleLinks = (b: PublicBottle, short = false) => ([['Voir dans Google Maps', googleMapsUrl(b)], ['Voir dans Google Earth', googleEarthUrl(b, b.place === 'region' ? 25 : b.place === 'quartier' ? 4 : 1)]] as const)
  .map(([label, href]) => h('a.contour', { href, target: '_blank', rel: 'noopener', 'aria-label': short ? `${label} : ${name(b)}` : null }, label));

/** Prise par une autre personne : bouteille unique, déjà ouverte ailleurs. */
const taken = (b: PublicBottle) => b.once && b.found > 0 && !findOf(b.id);

export function mapPage(wanted?: string): HTMLElement {
  let bottles: PublicBottle[] = [];
  let me: Fix | null = null;
  const panel = h('section.panneau', { 'aria-label': 'Bouteilles' });
  /** Bouteilles d'un même endroit, touchées ensemble sur la carte. */
  let stack: string[] | null = null, shown = 100, partial = false;
  const map = chooseMap({ onSelect: (id) => select(id), onStack: (ids) => { stack = ids; list(); panel.scrollTo(0, 0); } });
  let seen = foundIds();
  const marker = (b: PublicBottle) => ({ id: b.id, lat: b.lat, lon: b.lon, label: name(b), radius: RADIUS[b.place], done: seen.has(b.id) });
  const results = h('div'), box = searchBox(foundIds, (moved) => {
    stack = null; shown = 100; drawList();
    const found = box.result();
    if (moved && box.on() && found.length) map.look(frame(found));
  });

  const intro = () => h('div', {}, h('h1', {}, 'Va les chercher'),
    h('p.doux', {}, 'Des messages sont cachés dans le monde. Leur aperçu se lit ici, le reste seulement sur place.'));

  /** Liste et repères, refaits à chaque lettre tapée sans toucher aux champs de recherche. */
  const drawList = () => {
    seen = foundIds();
    const found = box.result(seen), near = stack ? bottles.filter((b) => stack!.includes(b.id)) : [...found];
    if (me) near.sort((a, b) => distanceKm(me!, a) - distanceKm(me!, b));
    map.setMarkers(found.map(marker));
    const all = h('button.lien', { type: 'button', onclick: () => { stack = null; box.clear(); } }, 'Voir toutes les bouteilles');
    fill(results,
      h('p.doux', { role: 'status' }, stack ? `${near.length} bouteilles au même endroit.` : box.on() ? (near.length > 1 ? `${near.length} bouteilles trouvées.` : near.length ? '1 bouteille trouvée.' : 'Aucune bouteille ne correspond.') : partial ? `La carte montre les ${bottles.length.toLocaleString('fr-FR')} bouteilles les plus récentes.` : ''),
      stack || box.on() ? all : null,
      near.length ? h('ul.liste', {}, ...near.slice(0, shown).map((b) => h('li', {}, h('button', { type: 'button', onclick: () => select(b.id) },
        h('strong', {}, name(b)), h('em', {}, me ? away(distanceKm(me, b)) : ''), h('span.extrait', {}, teaser(b)),
        seen.has(b.id) ? h('span.etiquette', {}, 'Trouvée') : b.parcours ? h('span.etiquette', {}, 'Parcours') : null),
        h('div.gestes', {}, b.hints && !seen.has(b.id) && !taken(b) ? hintBox(b, walked, true) : null, ...googleLinks(b, true))))) : null,
      near.length > shown ? h('button.contour', { type: 'button', onclick: () => { shown += 100; drawList(); } }, 'En voir plus') : null);
  };

  const list = () => {
    box.set(bottles);
    drawList();
    fill(panel, intro(),
      bottles.length > 1 ? h('button.contour', { type: 'button', onclick: (e: Event) => around(e.currentTarget as HTMLButtonElement) }, me ? 'Actualiser ma position' : 'Voir les plus proches de moi') : null,
      bottles.length
        ? h('div', {}, box.el, results)
        : h('div.vide', {}, h('p', {}, 'Aucune bouteille sur la carte pour l\'instant.'), h('a.bouton', { href: '/ecrire' }, 'Jeter la première')),
      h('p.petit', {}, h('a', { href: '/confidentialite' }, 'Confidentialité')));
  };

  const around = async (b: HTMLButtonElement) => {
    b.disabled = true; b.textContent = 'Recherche de ta position…';
    try { me = await locate(); map.setUser(me); map.center(me); list(); }
    catch (e) { b.disabled = false; b.textContent = 'Voir les plus proches de moi'; b.after(h('p.erreur', { role: 'alert' }, (e as Error).message)); }
  };

  /** Ajoute à la carte publique les étapes de parcours déjà dévoilées ici. */
  const merge = () => { bottles = [...bottles, ...steps().filter((s) => !bottles.some((b) => b.id === s.id))]; };

  const walked = (p: Fix) => { me = p; map.setUser(p); };

  const select = (id: string) => {
    const b = bottles.find((q) => q.id === id);
    if (!b) return;
    history.replaceState(null, '', `/carte/${id}`);
    const draw = () => { seen = foundIds(); map.setMarkers([...new Set([...box.result(), b])].map(marker), id); };
    draw();
    map.center(b, b.place === 'exacte' ? 1000 : 40);
    const ready = Date.parse(b.arrives_at) <= Date.now();
    const status = h('p.etat', { role: 'status' });
    const known = findOf(id);
    const gone = taken(b);
    const open = h('button.bouton.grand', { type: 'button', disabled: !known && (!ready || gone), onclick: async () => {
      open.disabled = true; status.className = 'etat'; status.textContent = known ? '' : 'Recherche de ta position…';
      try {
        if (!known) { stopWatch(); me = await locate(); map.setUser(me); }
        const o = await api<Opened>('POST', `/carte/${id}/open`, { ...(known ? {} : me), ...proof(id), receipt: receiptFor(id) });
        remember(o);
        draw();
        const page = opened(o.receipt ? 'Tu l\'as trouvée.' : 'Ta bouteille est bien là.', o, (r) => api('POST', `/carte/${id}/report`, { ...r, receipt: o.receipt }), o.receipt ? findOf(id)?.found_at : undefined);
        fill(panel, back, page, placeSheet(o), o.next.length ? h('section.jeu', {}, h('h2', {}, 'Le parcours continue'), h('p.doux', {}, 'Cette étape n\'apparaît que pour toi, sur cet appareil et dans ton compte.'),
          ...o.next.map((n) => h('button.bouton', { type: 'button', onclick: () => { merge(); select(n.id); } }, name(n)))) : null, o.receipt ? logForm(o) : null, o.receipt && session.get() ? blockBox(id) : null);
        panel.scrollTo(0, 0);
        page.querySelector('header')!.focus({ preventScroll: true });
      } catch (e) {
        open.disabled = false; status.className = 'etat erreur'; status.textContent = (e as Error).message;
        follow?.();
      }
    } }, known ? 'Relire la bouteille' : gone ? 'Déjà trouvée' : ready ? 'Je suis sur place, ouvrir' : `S'ouvre le ${day(b.arrives_at)}`);
    const sea = h('p.conseil', { hidden: true }, SEA_ADVICE);
    if (!known) void loadCountries().then((c) => { sea.hidden = !atSea(c, b); });
    const back = h('button.lien', { type: 'button', onclick: () => { history.replaceState(null, '', '/carte'); list(); } }, '← Toutes les bouteilles');
    fill(panel, back,
      h('div', {}, h('h1', { tabIndex: -1 }, name(b)), me ? h('p.distance', {}, away(distanceKm(me, b))) : null),
      h('p.doux', {}, [b.from && `Par ${b.from}`, `jetée le ${day(b.thrown_at)}`, b.found ? `trouvée ${b.found} fois` : 'jamais trouvée'].filter(Boolean).join(', ')),
      placeSheet(b),
      h('p.indice', {}, teaser(b)), b.body ? null : h('p.suite', {}, 'Le reste du message se lit sur place, à moins de 50 m.'),
      Object.keys(b.contents).length ? h('p', {}, `Dedans : ${contents(b.contents)}.`) : null,
      b.parcours && !known ? h('p', {}, 'Elle fait partie d\'un parcours : en l\'ouvrant, tu découvres la suite.') : null,
      b.once ? h('p', {}, gone ? 'Bouteille unique : une personne l\'a déjà ouverte.' : 'Bouteille unique : seule la première personne sur place pourra l\'ouvrir.') : null,
      b.expires_at ? h('p', {}, `Elle disparaît le ${day(b.expires_at)}.`) : null,
      sea,
      b.place === 'exacte' ? null : h('p.doux', {}, 'Le point est approximatif. La bouteille est quelque part dans la zone entourée.'),
      b.hints && !known && !gone ? hintBox(b, walked) : null,
      h('div.actions', {}, open, directions(b), shareButton(name(b), `${location.origin}/carte/${id}`), ...googleLinks(b)),
      status);
    panel.scrollTo(0, 0);
  };

  panel.append(intro(), h('p.doux', {}, 'Chargement des bouteilles…'));
  api<{ bottles: PublicBottle[]; partial?: boolean }>('GET', '/carte').then((r) => {
    bottles = r.bottles; partial = !!r.partial;
    merge();
    list();
    void syncFound().then((more) => { if (more && results.isConnected) drawList(); });
    if (!wanted) return;
    if (bottles.some((b) => b.id === wanted)) select(wanted);
    else panel.prepend(h('p.erreur', { role: 'alert' }, 'Cette bouteille n\'est plus sur la carte.'));
  }).catch((e: Error) => fill(panel, intro(), h('p.erreur', { role: 'alert' }, e.message), h('button.contour', { type: 'button', onclick: () => location.reload() }, 'Réessayer')));
  return h('main.chasse', {}, map.el, panel);
}
