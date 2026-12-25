import { sawNews } from './nouvelles.ts';
import { motifLabel, PLACE_ADVICE } from '../../core/textes.ts';
import { reportZone } from './textes.ts';
import { formatPos, googleMapsUrl, parsePos, plusCode, type Point } from '../../core/geo.ts';
import { api, ApiError, session, type Draft, type Hint, type MyBottle, type Place, type Shown } from './api.ts';
import { metres, RADIUS } from './chasse.ts';
import { placeLine } from './lieu.ts';
import { bottle, day, fill, h, sureButton } from './dom.ts';
import { chooseMap } from './fond.ts';
import { enqueue, publish, type Waiting } from '../../core/outbox.ts';
import { contents, coverPicker, filesView, picker } from './fichiers.ts';
import { sendFiles, sendWaiting, waiting } from './horsligne.ts';
import { go } from './nav.ts';
import { keepTrail, myTrail } from './parcours.ts';
import { locate } from './position.ts';
import { rollUp, throwAway } from './voyage.ts';
import { tr } from '../../core/langue.ts';

const LOCAL = 'brouillon';
/** Date et heure de l'appareil ; vide donne null. */
function dateField(iso: string | null, changed: (iso: string | null) => void): HTMLInputElement {
  const at = iso ? new Date(iso) : null;
  const i = h('input', { type: 'datetime-local', value: at ? new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '', onchange: () => changed(i.value ? new Date(i.value).toISOString() : null) });
  return i;
}

const blank = (): Draft => ({ id: crypto.randomUUID(), title: '', body: '', preview: '', shown: ['title', 'from'], recipient: '', lat: null, lon: null, visibility: null, place: 'exacte', once: false, hints: [], after_id: '', media: [], spot: '', city: '', opens_at: null, expires_at: null });
const local = (): Draft | null => { try { return JSON.parse(localStorage.getItem(LOCAL) ?? 'null'); } catch { return null; } };

const DISTANCES = [50_000, 10_000, 5000, 2000, 1000, 500, 200, 100];
const PLACES: [Place, string][] = [['exacte', tr('Le point exact')], ['quartier', tr('Une zone d\'environ 1 km')], ['region', tr('Une zone d\'environ 10 km')]];

export function writePage(id?: string): HTMLElement {
  const page = h('main.page.ecrire');
  if (!id) {
    // Depuis un parcours : la suite d'une étape est toujours publique.
    const after = new URLSearchParams(location.search).get('apres');
    editor(page, { ...(local() ?? blank()), ...(after ? { after_id: after, visibility: 'publique' as const } : {}) });
    return page;
  }
  if (!session.get()) { go(`/connexion?retour=/ecrire/${id}`); return page; }
  api<{ bottles: MyBottle[] }>('GET', '/bottles').then(({ bottles }) => {
    const b = bottles.find((q) => q.id === id);
    if (!b) fill(page, h('h1', {}, tr('Bouteille introuvable')), h('a', { href: '/mes-bouteilles' }, tr('Mes bouteilles')));
    else if (b.status === 'brouillon') editor(page, b);
    else thrown(page, b);
  }).catch((e: Error) => fill(page, h('p.erreur', { role: 'alert' }, e.message)));
  return page;
}

function editor(page: HTMLElement, start: Draft) {
  const d: Draft = { ...blank(), ...start };
  const fresh = !('created_at' in start);
  const keep = () => { if (fresh) localStorage.setItem(LOCAL, JSON.stringify(d)); update(); };
  const status = h('p.etat', { role: 'status' });
  const say = (text: string, bad = false) => { status.className = bad ? 'etat erreur' : 'etat'; status.textContent = text; };

  // ---------- 1. La lettre ----------
  const grow = (t: HTMLTextAreaElement) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
  const title = h('textarea.titre', { value: d.title, rows: 1, maxLength: 120, placeholder: tr('Ton titre'), 'aria-label': tr('Titre'), oninput: () => { if (/\n/.test(title.value)) title.value = title.value.replace(/\n+/g, ' '); d.title = title.value; grow(title); keep(); } });
  const body = h('textarea', { value: d.body, maxLength: 5000, rows: 6, placeholder: tr('Écris ce que tu veux…'), 'aria-label': tr('Message'), oninput: () => { d.body = body.value; grow(body); keep(); } });
  let myName = '';
  const signature = h('input.signature', { maxLength: 60, placeholder: tr('Ta signature'), 'aria-label': tr('Signature, la même pour toutes tes bouteilles'), oninput: () => { myName = signature.value; sessionStorage.setItem('signature', myName); update(); } });
  signature.value = myName = sessionStorage.getItem('signature') ?? '';
  if (session.get() && !myName) api<{ name: string }>('GET', '/me').then((m) => { if (!myName && m.name) { signature.value = myName = m.name; reveal(signature); update(); } }).catch(() => {});
  /** Titre et signature sont facultatifs : chacun arrive sur la feuille quand on le demande. */
  const extras = h('div.ajouts');
  const reveal = (field: HTMLElement, focus = false) => { field.hidden = false; drawExtras(); if (field === title) grow(title); if (focus) field.focus(); };
  const drawExtras = () => {
    extras.hidden = !title.hidden && !signature.hidden;
    fill(extras, ...([[title, tr('Ajouter un titre')], [signature, tr('Signer')]] as const).filter(([f]) => f.hidden).map(([f, label]) => h('button.lien', { type: 'button', onclick: () => reveal(f, true) }, label)));
  };
  title.hidden = !d.title; signature.hidden = !myName;
  drawExtras();

  // ---------- 2. Pour qui, et ce qui se voit ----------
  const radio = (group: string, checked: boolean, label: string, hint: string, pick: () => void) =>
    h('label.option', {}, h('input', { type: 'radio', name: group, checked, onchange: pick }), h('span', {}, h('strong', {}, label), hint ? h('small', {}, hint) : null));
  const who = h('div.options', { role: 'radiogroup', 'aria-label': tr('Pour qui') },
    radio('qui', d.visibility === 'publique', tr('À trouver sur la carte'), tr('Visible de tous. Il faut aller sur place pour l\'ouvrir.'), () => { d.visibility = 'publique'; keep(); }),
    radio('qui', d.visibility === 'privee', tr('Pour quelqu\'un, par un lien'), tr('Absente de la carte. Seul le lien permet de la lire.'), () => { d.visibility = 'privee'; keep(); }));
  const to = h('input', { value: d.recipient, maxLength: 60, oninput: () => { d.recipient = to.value; keep(); } });
  const toBox = h('label.champ', {}, tr('Son prénom'), to);
  const preview = h('textarea', { value: d.preview, maxLength: 280, rows: 2, placeholder: tr('Un indice, le début de l\'histoire…'), oninput: () => { d.preview = preview.value; grow(preview); keep(); } });
  const previewBox = h('label.champ', {}, tr('Un aperçu à lire sur la carte (facultatif)'), preview);
  const eye = (k: Shown, label: string) => h('label.oeil', {}, h('input', { type: 'checkbox', checked: d.shown.includes(k), onchange: (e: Event) => {
    d.shown = (e.target as HTMLInputElement).checked ? [...d.shown, k] : d.shown.filter((x) => x !== k); keep();
  } }), label);
  const eyeTitle = eye('title', tr('Le titre')), eyeFrom = eye('from', tr('Ma signature'));
  const card = h('div.apercu-carte.nuit', { 'aria-live': 'off' });
  const seen = h('div.visible', {}, h('div', {}, previewBox,
    h('fieldset', {}, h('legend', {}, tr('Montrer aussi sur la carte')), eyeTitle, eyeFrom, eye('body', tr('Tout le message')))),
    h('div', {}, h('p.legende', {}, tr('Ce que verront les chasseurs')), card));

  // ---------- Le jeu : indices, parcours, bouteille unique ----------
  const hintList = h('div.lignes');
  const drawHints = () => fill(hintList, ...d.hints.map((x, i) => {
    const m = h('select', { 'aria-label': tr`Distance de l'indice ${i + 1}`, onchange: () => { x.m = Number(m.value); keep(); } }, ...DISTANCES.map((v) => h('option', { value: String(v), selected: v === x.m }, tr`À moins de ${metres(v)}`)));
    const text = h('input', { value: x.text, maxLength: 280, placeholder: 'L\'indice', 'aria-label': tr`Texte de l'indice ${i + 1}`, oninput: () => { x.text = text.value; keep(); } });
    return h('div.ligne', {}, m, text, h('button.lien', { type: 'button', onclick: () => { d.hints.splice(i, 1); drawHints(); keep(); } }, tr('Retirer')));
  }), d.hints.length < 5 ? h('button.contour', { type: 'button', onclick: () => {
    const nearest = Math.min(...d.hints.map((x: Hint) => x.m), DISTANCES[0] + 1);
    d.hints.push({ m: DISTANCES.find((v) => v < nearest) ?? DISTANCES.at(-1)!, text: '' });
    drawHints(); keep();
  } }, d.hints.length ? tr('Ajouter un indice') : tr('Ajouter un indice qui se dévoile en approchant')) : null);
  d.hints = d.hints.map((x) => ({ ...x }));
  d.media = [...d.media];
  const sent = [...((start as Partial<MyBottle>).files ?? [])];
  const files = picker(d.id, d.media, sent, () => keep());
  drawHints();
  const after = h('select', { onchange: () => { d.after_id = after.value; keep(); } });
  const drawTrail = () => {
    const known = myTrail();
    const all = [...known, ...waiting().filter((w) => w.draft.visibility === 'publique').map((w): [string, string] => [w.draft.id, w.draft.title || tr('Sans titre')])].filter(([id]) => id !== d.id);
    if (d.after_id && !all.some(([id]) => id === d.after_id)) d.after_id = '';
    fill(after, h('option', { value: '' }, tr('Tout de suite, sur la carte')), ...all.map(([id, t]) => h('option', { value: id, selected: id === d.after_id }, tr`Seulement après avoir ouvert « ${t} »`)));
  };
  drawTrail();
  if (session.get()) api<{ bottles: MyBottle[] }>('GET', '/bottles').then(({ bottles }) => {
    keepTrail(bottles);
    drawTrail();
  }).catch(() => {});

  // ---------- 3. L'endroit ----------
  const map = chooseMap({ onPick: (p) => setPoint(p) });
  const coords = h('input', { inputMode: 'text', placeholder: '48.3846, -4.4952', onchange: () => {
    const p = parsePos(coords.value);
    if (p) setPoint(p, true); else if (coords.value) say(tr('Coordonnées illisibles. Exemple : 48.3846, -4.4952'), true);
  } });
  const where = h('p.doux');
  const setPoint = (p: Point, move = false) => {
    d.lat = Number(p.lat.toFixed(6)); d.lon = Number(p.lon.toFixed(6));
    coords.value = `${d.lat.toFixed(5)}, ${d.lon.toFixed(5)}`;
    if (move) map.center({ lat: d.lat, lon: d.lon }, 1000);
    say(''); keep();
  };
  const here = h('button.contour', { type: 'button', onclick: async () => {
    here.disabled = true; say(tr('Recherche de ta position…'));
    try { const f = await locate(); setPoint(f, true); say(tr`Position trouvée, à ${Math.round(f.accuracy)} m près.`); } catch (e) { say((e as Error).message, true); }
    here.disabled = false;
  } }, tr('Ici, où je suis'));
  // Fiche du lieu : tout y est facultatif et s'écrit sans réseau.
  const spot = h('input', { value: d.spot, maxLength: 80, placeholder: tr('Plage du Moulin Blanc'), oninput: () => { d.spot = spot.value; keep(); } });
  const city = h('input', { value: d.city, maxLength: 80, placeholder: tr('Brest'), autocomplete: 'off', oninput: () => { d.city = city.value; keep(); } });
  const cover = coverPicker(d.id, d.media, (start as Partial<MyBottle>).cover ?? null, () => keep());
  const sheetNote = h('p.doux');
  const precision = h('select', { onchange: () => { d.place = precision.value as Place; keep(); } }, ...PLACES.map(([v, t]) => h('option', { value: v, selected: v === d.place }, t)));
  // Dates et heures de l'appareil ; champ vide = tout de suite, ou jamais.
  const moment = (key: 'opens_at' | 'expires_at') => dateField(d[key], (at) => { d[key] = at; say(''); keep(); });
  const opens = moment('opens_at'), ends = moment('expires_at');
  const once = h('input', { type: 'checkbox', checked: d.once, onchange: () => { d.once = once.checked; keep(); } });
  const onceBox = h('label.oeil', {}, once, tr('Bouteille unique : seule la première personne sur place l\'ouvre'));
  const placeNote = h('p.conseil'), zoneNote = h('p.doux', {}, tr('La carte montre une zone : les distances des indices se comptent depuis son bord, et tous sont dévoilés à l\'intérieur.'));
  const game = h('section', {}, h('h2', {}, tr('Le jeu')), hintList, zoneNote, h('label.champ.parcours', {}, tr('Elle apparaît'), after), onceBox);

  // ---------- 4. Jeter ----------
  const save = async () => {
    if (myName.trim() && session.get()) await api('PATCH', '/me', { name: myName });
    await api('PUT', `/bottles/${d.id}`, { ...d, visibility: d.visibility ?? 'privee' });
    await sendFiles(d, say);
  };
  const run = async (b: HTMLButtonElement, what: () => Promise<void>) => {
    b.disabled = true; say('');
    try { await what(); } catch (e) { say((e as Error).message, true); }
    b.disabled = false;
  };
  const needsLogin = () => {
    if (session.get()) return false;
    localStorage.setItem(LOCAL, JSON.stringify(d));
    go('/connexion?retour=/ecrire');
    return true;
  };
  const cast = h('button.bouton.grand', { type: 'button', onclick: () => run(cast, async () => {
    const missing = !d.body.trim() && !d.media.some((m) => !m.cover) && !sent.length ? tr('Mets un message ou un fichier dans ta bouteille.') : !d.visibility ? tr('Choisis pour qui est cette bouteille.') : d.lat === null ? tr('Choisis un endroit sur la carte.')
      : d.expires_at && Date.parse(d.expires_at) <= Math.max(Date.now(), Date.parse(d.opens_at ?? '') || 0) ? tr('La date de fin doit suivre la date d\'ouverture.') : '';
    if (missing) return say(missing, true);
    // Le lieu et l'heure sont ceux du dépôt, même si l'envoi attend le réseau.
    const w: Waiting<Draft> = { draft: { ...d }, opens_at: d.opens_at, expires_at: d.expires_at, name: myName, dropped_at: new Date().toISOString() };
    if (navigator.onLine && needsLogin()) return;
    let b: MyBottle;
    try {
      if (!navigator.onLine) throw new ApiError(0, '');
      b = await publish(api, w, () => sendFiles(d, say)) as MyBottle;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 0) throw e;
      enqueue(localStorage, w);
      localStorage.removeItem(LOCAL);
      void navigator.storage?.persist?.();
      addEventListener('bouteilles-envoyees', () => { if (page.isConnected) go(`/ecrire/${d.id}`); }, { once: true });
      await throwAway(page);
      return kept(page, w);
    }
    localStorage.removeItem(LOCAL);
    await throwAway(page);
    if (!page.isConnected) return;
    history.replaceState(null, '', `/ecrire/${b.id}`);
    thrown(page, { ...b, media: d.media }, true);
  }) }, tr('Jeter la bouteille'));
  const later = h('button.contour', { type: 'button', onclick: () => run(later, async () => {
    if (needsLogin()) return;
    await save();
    localStorage.removeItem(LOCAL);
    go('/mes-bouteilles');
  }) }, tr('Garder en brouillon'));

  const update = () => {
    eyeTitle.hidden = !d.title.trim(); eyeFrom.hidden = !myName.trim();
    const pub = d.visibility === 'publique';
    seen.hidden = !pub; game.hidden = !pub; toBox.hidden = d.visibility !== 'privee'; zoneNote.hidden = d.place === 'exacte' || !d.hints.length;
    const show = (k: Shown) => d.shown.includes(k);
    fill(card, h('strong', {}, (show('title') && d.title) || tr('Bouteille n° …')), placeLine({ spot: d.place === 'exacte' ? d.spot : '', city: d.place === 'region' ? '' : d.city }), show('from') && myName ? h('small', {}, tr`Par ${myName}`) : null,
      h('p.indice', {}, (show('body') ? d.body : d.preview) || tr('Aucun aperçu')), show('body') ? null : h('p.suite', {}, tr('La suite se lit sur place.')));
    preview.disabled = show('body');
    cast.textContent = d.opens_at ? tr`Jeter, ouverture le ${day(d.opens_at)}` : tr('Jeter la bouteille');
    const p = d.lat === null || d.lon === null ? null : { lat: d.lat, lon: d.lon };
    fill(where, ...(p ? [tr`${formatPos(p)}. Code plus : ${plusCode(p)}. `, h('a', { href: googleMapsUrl(p), target: '_blank', rel: 'noopener' }, tr('Vérifier dans Google Maps'))] : [tr('Touche la carte, ou colle des coordonnées copiées depuis Google Maps.')]));
    map.setMarkers(p ? [{ id: d.id, ...p, label: d.title || tr('Ta bouteille'), radius: RADIUS[d.place]}] : []);
    sheetNote.textContent = !pub ? tr('La personne qui reçoit le lien les verra en ouvrant la bouteille.')
      : d.place === 'exacte' ? tr('Visibles de tous sur la carte. Google peut aussi les montrer dans ses résultats.')
      : d.place === 'quartier' ? tr('La carte montre une zone : seule la ville est visible de tous. Le nom et la photo se découvrent à l\'ouverture.')
      : tr('La carte montre une grande zone : le nom, la ville et la photo se découvrent à l\'ouverture.');
    placeNote.textContent = pub
      ? tr`Elle s'ouvrira à moins de 50 m du vrai point${d.place === 'exacte' ? '' : tr(', même si la carte montre seulement une zone')}. ${PLACE_ADVICE}`
      : tr('La personne qui reçoit le lien verra cet endroit, avec la précision choisie.');
  };

  // ---------- Deux temps : la feuille, puis le voyage ----------
  const sheet = h('div.papier.feuille', { onclick: (e: Event) => { if (e.target === e.currentTarget) body.focus(); } }, title, body, signature);
  const small = h('div.bouteille-prete', { 'aria-hidden': 'true' }, bottle('droite'));
  const roll = h('button.bouton.grand', { type: 'button', onclick: () => run(roll, async () => {
    if (!d.body.trim() && !d.media.some((m) => !m.cover) && !sent.length) return say(tr('Écris un mot, ou ajoute un fichier, avant de rouler la feuille.'), true);
    await rollUp(page, sheet, () => { step(true); return small; });
  }) }, tr('Rouler la feuille'));
  const first = h('div.temps', {}, h('div.titre-feuille', {}, h('h1', {}, tr('Écris ici'))), h('div.plan-travail', {}, sheet, h('div.nuit', {}, extras)),
    h('div.cote', {}, h('p.annonce', {}, tr('Une fois jetée, son message ne change plus.')), files));
  const second = h('div.temps', {},
    h('div.entete', {}, small, h('div.bloc', {}, h('h1', { tabIndex: -1 }, tr('Où la jeter ?').replace(' ?', '\u00a0?')), h('p.doux', {}, tr('Ton message est dans la bouteille.')), h('button.lien', { type: 'button', onclick: () => step(false) }, tr('Dérouler la feuille')))),
    h('section', {}, h('h2', {}, tr('Pour qui ?')), who, toBox, seen),
    h('section', {}, h('h2', {}, tr('À quel endroit ?')), h('div.carte-choix', {}, map.el), where,
      h('div.actions', {}, here), h('div.reglages', {}, h('label.champ', {}, tr('Coordonnées'), coords), h('label.champ', {}, tr('Position montrée'), precision)), placeNote,
      h('h3', {}, tr('La fiche du lieu')), h('div.reglages', {}, h('label.champ', {}, tr('Nom du lieu (facultatif)'), spot), h('label.champ', {}, tr('Ville (facultatif)'), city)), cover, sheetNote),
    h('section', {}, h('h2', {}, tr('Quand ?')), h('div.reglages', {}, h('label.champ', {}, tr('S\'ouvre à partir du (vide : tout de suite)'), opens), h('label.champ', {}, tr('Disparaît le (vide : jamais)'), ends))), game);
  const sea = h('div.mer.houle', { 'aria-hidden': 'true' });
  const step = (rolled: boolean) => {
    first.hidden = roll.hidden = sea.hidden = rolled; second.hidden = cast.hidden = !rolled;
    page.classList.toggle('temps-feuille', !rolled);
    say('');
    scrollTo(0, 0);
    if (rolled) { grow(preview); second.querySelector('h1')!.focus({ preventScroll: true }); if (d.lat !== null && d.lon !== null) map.center({ lat: d.lat, lon: d.lon }, 40); }
    else for (const t of [title, body]) grow(t);
  };
  fill(page, sea, first, second, h('section.fin', {}, status, h('div.actions', {}, roll, cast, later)));
  if (d.lat !== null && d.lon !== null) coords.value = `${d.lat}, ${d.lon}`;
  update();
  step(false);
  requestAnimationFrame(() => { grow(title); grow(body); });
}

/** Aperçu et date de fin d'une bouteille déjà jetée. */
function amendBox(page: HTMLElement, b: MyBottle): HTMLElement {
  let ends = b.expires_at;
  const status = h('p.erreur', { role: 'alert' }), text = h('textarea', { maxLength: 280, rows: 3, value: b.preview });
  const save = h('button.contour', { type: 'button', onclick: async () => {
    save.disabled = true; status.textContent = '';
    try { thrown(page, { ...b, ...await api<MyBottle>('PATCH', `/bottles/${b.id}`, { ...(b.visibility === 'publique' ? { preview: text.value } : {}), expires_at: ends }) }); }
    catch (e) { status.textContent = (e as Error).message; save.disabled = false; }
  } }, tr('Enregistrer'));
  return h('details.corriger', {}, h('summary', {}, tr('Corriger cette bouteille')),
    h('p.doux', {}, tr('Son message ne change plus.')),
    b.visibility === 'publique' ? h('label.champ', {}, tr('Aperçu sur la carte'), text) : null,
    h('label.champ', {}, tr('Disparaît le (vide : jamais)'), dateField(ends, (at) => { ends = at; })), status, save);
}

/** La mer au soir, le titre, et la bouteille qui flotte devant. */
const departure = (heading: HTMLElement) => h('header.affiche.depart.soir.nuit', {}, heading, bottle('pose', '.devant.pied-noye.flotte'));

/** Bouteille jetée sans réseau : elle est en sûreté sur l'appareil et partira plus tard. */
function kept(page: HTMLElement, w: Waiting<Draft>) {
  page.classList.remove('temps-feuille');
  fill(page, departure(h('h1', {}, tr('Elle attend le réseau'))),
    h('p.grand-texte', { role: 'status' }, tr('Ta bouteille est gardée sur cet appareil, avec l\'endroit et l\'heure où tu l\'as jetée. Elle sera publiée au retour du réseau, quand le site sera ouvert.')),
    session.get() ? null : h('p.erreur', {}, tr('Tu devras aussi te connecter pour qu\'elle parte.')),
    h('p.doux', {}, tr`${formatPos({ lat: w.draft.lat!, lon: w.draft.lon! })}. N'efface pas les données du navigateur d'ici là.`),
    h('div.actions', {}, h('button.bouton', { type: 'button', onclick: () => void sendWaiting() }, tr('Réessayer maintenant')), h('a.contour', { href: '/ecrire' }, tr('En écrire une autre')), h('a.contour', { href: '/mes-bouteilles' }, tr('Mes bouteilles'))));
  scrollTo(0, 0);
}

function thrown(page: HTMLElement, b: MyBottle, justNow = false) {
  sawNews(b);
  const pub = b.visibility === 'publique';
  const url = `${location.origin}${pub ? `/carte/${b.id}` : `/b/${b.secret}`}`;
  const link = h('input', { value: url, readOnly: true, 'aria-label': tr('Lien à partager'), onfocus: () => link.select() });
  const copy = h('button.bouton', { type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(url); copy.textContent = tr('Lien copié'); } catch { link.focus(); }
  } }, tr('Copier le lien'));
  const share = 'share' in navigator ? h('button.contour', { type: 'button', onclick: () => navigator.share({ title: tr('Une bouteille à la mer'), url }).catch(() => {}) }, tr('Partager')) : null;
  const count = Object.fromEntries((['photo', 'voix', 'video'] as const).map((k) => [k, (b.media ?? []).filter((m) => m.kind === k && !m.cover).length]).filter(([, n]) => n));
  const open = Date.parse(b.arrives_at!) <= Date.now();
  page.classList.remove('temps-feuille');
  fill(page, departure(justNow ? h('h1.partie', { 'aria-label': tr('Elle est partie.') }, h('span', {}, tr('Par')), h('span', {}, tr('tie'))) : h('h1', {}, b.title || tr`Bouteille n° ${b.num}`)),
    b.suspended ? h('p.erreur', {}, tr`Cette bouteille a été signalée. Elle est retirée en attendant une vérification. Motif : ${motifLabel(b.motif ?? '')}.`) : null,
    h('p.grand-texte', {}, `${b.held ? tr('Elle est bien arrivée') : pub ? tr('Elle est sur la carte') : tr`Envoie ce lien ${b.recipient ? tr`à ${b.recipient}` : tr('à la personne de ton choix')}`}. ${b.held ? tr('Elle contient un fichier : elle paraîtra sur la carte après une vérification.') : open ? tr('Elle peut déjà être ouverte.') : tr`Elle s'ouvrira le ${day(b.arrives_at!)}.`}`),
    h('div.partage', {}, link, copy, share),
    b.body || justNow && b.title ? h('div.papier', {}, justNow && b.title ? h('h2', {}, b.title) : null, h('p.texte', {}, b.body)) : null,
    filesView(b.files) ?? (Object.keys(count).length ? h('p', {}, tr`Avec ${contents(count)}.`) : null),
    placeLine(b), b.cover ? h('img.photo-lieu', { src: b.cover.url, alt: tr('Photo du lieu') }) : null,
    b.expires_at ? h('p', {}, tr`${b.status === 'finie' ? tr('Elle a disparu') : tr('Elle disparaît')} le ${day(b.expires_at)}.`) : null,
    h('p.doux', {}, `${formatPos({ lat: b.lat!, lon: b.lon! })}. ${pub ? (b.found ? tr`Trouvée ${b.found} fois.` : tr('Pas encore trouvée.')) : b.status === 'ouverte' ? tr('Déjà lue.') : tr('Pas encore lue.')}`),
    pub && b.found ? logBook(b) : null,
    b.suspended || b.status === 'finie' ? null : amendBox(page, b),
    h('div.actions', {}, h('a.contour', { href: '/mes-bouteilles' }, tr('Mes bouteilles')), h('a.contour', { href: '/ecrire' }, tr('En écrire une autre'))));
  scrollTo(0, 0);
}

type Entry = { id: string; name: string; note: string; photo: string | null; found_at: string; account: boolean };

/** Mots de ceux qui ont trouvé la bouteille, lus par l'auteur seulement. */
function logBook(b: MyBottle): HTMLElement {
  const list = h('ul.miennes', {}, h('li', {}, tr('Chargement…'))), error = h('p.erreur', { role: 'alert' });
  const fail = (e: Error) => { error.textContent = e.message; };
  const load = (): Promise<void> => api<{ log: Entry[] }>('GET', `/bottles/${b.id}/log`).then(({ log }) => fill(list, ...log.map((e) => h('li', {},
    h('div', {}, h('strong', {}, e.name || tr('Quelqu\'un')), e.note ? h('p.mot', {}, e.note) : null, e.photo ? h('img.souvenir', { src: e.photo, alt: tr('Photo laissée dans la bouteille'), loading: 'lazy' }) : null, h('span.detail', {}, tr`Le ${day(e.found_at)}`)),
    e.name || e.note || e.photo ? h('div.gestes', {},
      h('button.lien', { type: 'button', onclick: () => api('DELETE', `/bottles/${b.id}/log/${e.id}`).then(load).catch(fail) }, tr('Retirer ce mot')),
      reportZone(tr('Signaler'), 'mot', (r) => api('POST', `/bottles/${b.id}/log/${e.id}/report`, r), () => void load()),
      e.account ? sureButton(tr('Bloquer'), tr('Bloquer cette personne ?'), () => api('POST', '/blocks', { find_id: e.id }).then(load).catch(fail)) : null) : null)))).catch((e: Error) => fill(list, h('li.erreur', {}, e.message)));
  void load();
  return h('section', {}, h('h2', {}, tr('Qui l\'a trouvée')), error, list);
}
