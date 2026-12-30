import { sawNews } from './nouvelles.ts';
import { placeSearch } from './adresse.ts';
import { baseOf, hold, release, restore, resume, type Step } from '../../core/reprise.ts';
import { motifLabel, PLACE_ADVICE } from '../../core/textes.ts';
import { reportZone } from './textes.ts';
import { formatPos, plusCode, type Point } from '../../core/geo.ts';
import { api, ApiError, session, type Attached, type Draft, type Hint, type MyBottle, type Place, type Shown } from './api.ts';
import { RADIUS } from './chasse.ts';
import { cutAt, cutOf, PREVIEW_MAX, rewrite, step as phrase, touch, words } from '../../core/apercu.ts';
import { endOf, ENDS, HINT_M, metres, missing, PLACES, REACH, recap, setEnd, upToDate, warnings, type Ligne } from '../../core/recap.ts';
import { placeLine } from './lieu.ts';
import { bottle, day, fill, h, sureButton } from './dom.ts';
import { chooseMap } from './fond.ts';
import { enqueue, publish, type Waiting } from '../../core/outbox.ts';
import { contents, coverPicker, filesView, picker } from './fichiers.ts';
import { sendFiles, sendWaiting, waiting } from './horsligne.ts';
import { go } from './nav.ts';
import { keepTrail, myTrail, type Before } from './parcours.ts';
import { locate } from './position.ts';
import { inviteNote } from './invitation.ts';
import { contactField, sendBox } from './envoi.ts';
import { rollUp, throwAway } from './voyage.ts';
import { tr } from '../../core/langue.ts';

const LOCAL = 'brouillon';
/** Date et heure de l'appareil ; vide donne null. */
const localTime = (at: Date) => new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
function dateField(iso: string | null, changed: (iso: string | null) => void): HTMLInputElement {
  const at = iso ? new Date(iso) : null;
  const i = h('input', { type: 'datetime-local', value: at ? localTime(at) : '', onchange: () => changed(i.value ? new Date(i.value).toISOString() : null) });
  return i;
}

const blank = (): Draft => ({ id: crypto.randomUUID(), title: '', body: '', preview: '', shown: ['title', 'from'], recipient: '', lat: null, lon: null, visibility: null, place: null, once: false, hints: [], after_id: '', media: [], spot: '', city: '', opens_at: null, expires_at: null, google: true, reach: REACH[0] });
const local = (): Draft | null => { try { return JSON.parse(localStorage.getItem(LOCAL) ?? 'null'); } catch { return null; } };

const radio = (group: string, checked: boolean, label: string, hint: string, pick: () => void) =>
  h('label.option', {}, h('input', { type: 'radio', name: group, checked, onchange: pick }), h('span', {}, h('strong', {}, label), hint ? h('small', {}, hint) : null));

/** Indices, du premier au dernier dévoilé. `hints` est modifiée sur place, puis `changed` est appelé. */
function hintsBox(hints: Hint[], changed: () => void): HTMLElement {
  const box = h('div.lignes');
  const draw = () => fill(box, ...hints.map((x, i) => {
    const m = h('select', { 'aria-label': tr`Distance de l'indice ${i + 1}`, onchange: () => { x.m = Number(m.value); changed(); } }, ...HINT_M.map((v) => h('option', { value: String(v), selected: v === x.m }, tr`À moins de ${metres(v)}`)));
    const text = h('input', { value: x.text, maxLength: 280, placeholder: tr('L\'indice'), 'aria-label': tr`Texte de l'indice ${i + 1}`, oninput: () => { x.text = text.value; changed(); } });
    return h('div.ligne', {}, m, text, h('button.lien', { type: 'button', onclick: () => { hints.splice(i, 1); draw(); changed(); } }, tr('Retirer')));
  }), hints.length < 5 ? h('button.contour', { type: 'button', onclick: () => {
    const nearest = Math.min(...hints.map((x) => x.m), HINT_M[0] + 1);
    hints.push({ m: HINT_M.find((v) => v < nearest) ?? HINT_M.at(-1)!, text: '' });
    draw(); changed();
  } }, hints.length ? tr('Ajouter un indice') : tr('Ajouter un indice qui se dévoile en approchant')) : null);
  draw();
  return box;
}

/** Photo du lieu : cachée jusqu'à l'ouverture, sauf si l'auteur coche. */
const coverEye = (on: boolean, changed: (on: boolean) => void) => h('div', {},
  h('label.oeil', {}, h('input', { type: 'checkbox', checked: on, onchange: (e: Event) => changed((e.target as HTMLInputElement).checked) }), tr('Montrer la photo du lieu avant l\'ouverture')),
  h('p.doux', {}, tr('Sinon, elle se découvre en ouvrant la bouteille.')));
const without = (shown: Shown[], k: Shown, on: boolean): Shown[] => [...shown.filter((x) => x !== k), ...(on ? [k] : [])];

/** Présence sur Google, avec ce qu'elle change. */
const googleBox = (on: boolean, changed: (on: boolean) => void) => h('div', {},
  h('label.oeil', {}, h('input', { type: 'checkbox', checked: on, onchange: (e: Event) => changed((e.target as HTMLInputElement).checked) }), tr('Visible aussi sur Google')),
  h('p.doux', {}, tr('Dans la recherche et dans Google Earth. Si tu l\'éteins plus tard, Google peut la montrer encore quelque temps.')));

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
    if (!b) fill(page, h('h1', {}, tr('Bouteille introuvable')), h('a', { href: '/mes-bouteilles' }, tr('Voir mes bouteilles jetées')));
    else if (b.status === 'brouillon') editor(page, restore(localStorage, b), baseOf(b));
    else thrown(page, b);
  }).catch((e: Error) => fill(page, h('p.erreur', { role: 'alert' }, e.message)));
  return page;
}

/** `base` : contenu enregistré au serveur, pour un brouillon repris. */
function editor(page: HTMLElement, start: Draft, base?: string) {
  const d: Draft = upToDate({ ...blank(), ...start });
  const fresh = !('created_at' in start);
  // Aller voir Google Maps peut faire recharger la page au retour : l'étape et la recherche en cours sont gardées avec le reste.
  const left = resume(localStorage, d.id);
  let at: Step = left?.step ?? 1, asked = left?.asked ?? '', gone = false;
  const mark = () => { if (!gone) hold(localStorage, { id: d.id, step: at, asked, ...(fresh ? {} : { base, draft: d }) }); };
  const finish = () => { gone = true; localStorage.removeItem(LOCAL); release(localStorage); };
  const keep = () => { if (status.classList.contains('erreur')) say(''); if (fresh && !gone) localStorage.setItem(LOCAL, JSON.stringify(d)); mark(); update(); };
  const status = h('p.etat', { role: 'status' });
  const say = (text: string, bad = false) => { status.className = bad ? 'etat erreur' : 'etat'; status.textContent = text; };

  // ---------- 1. La lettre ----------
  const grow = (t: HTMLTextAreaElement) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
  const title = h('textarea.titre', { value: d.title, rows: 1, maxLength: 120, placeholder: tr('Ton titre'), 'aria-label': tr('Titre'), oninput: () => { if (/\n/.test(title.value)) title.value = title.value.replace(/\n+/g, ' '); d.title = title.value; grow(title); keep(); } });
  const body = h('textarea', { value: d.body, maxLength: 5000, rows: 6, placeholder: tr('Écris ce que tu veux…'), 'aria-label': tr('Message'), oninput: () => { Object.assign(d, rewrite(d, body.value)); grow(body); keep(); } });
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
  const who = h('div.options', { role: 'radiogroup', 'aria-label': tr('Pour qui') },
    radio('qui', d.visibility === 'publique', tr('À trouver sur la carte'), tr('Visible de tous. Il faut aller sur place pour l\'ouvrir.'), () => { d.visibility = 'publique'; keep(); }),
    radio('qui', d.visibility === 'privee', tr('Pour quelqu\'un, par un lien'), tr('Absente de la carte. Seul le lien permet de la lire.'), () => { d.visibility = 'privee'; keep(); }));
  const to = h('input', { value: d.recipient, maxLength: 60, oninput: () => { d.recipient = to.value; keep(); } });
  const toBox = h('div', {}, h('label.champ', {}, tr('Son prénom'), to), contactField(d.id, to));
  const preview = h('textarea', { value: d.preview, maxLength: PREVIEW_MAX, rows: 2, placeholder: tr('Un indice, le début de l\'histoire…'), oninput: () => { d.preview = preview.value; grow(preview); keep(); } });
  const previewBox = h('label.champ', {}, tr('Un aperçu à lire sur la carte (facultatif)'), preview);
  const eye = (k: Shown, label: string) => h('label.oeil', {}, h('input', { type: 'checkbox', checked: d.shown.includes(k), onchange: (e: Event) => {
    d.shown = without(d.shown, k, (e.target as HTMLInputElement).checked); keep();
  } }), label);
  const eyeTitle = eye('title', tr('Montrer le titre')), eyeFrom = eye('from', tr('Montrer ma signature'));
  const card = h('div.apercu-carte.nuit', { 'aria-live': 'off' });
  // La feuille, à surligner : en jaune, ce qui se lira seulement sur place. Le début, en blanc, est l'aperçu.
  const marked = h('p.surligner', { onclick: (e: Event) => {
    const w = (e.target as HTMLElement).dataset.mot, cut = cutOf(d);
    if (w !== undefined && cut !== null) show(touch(cut, words(d.body)[Number(w)]));
  } });
  const show = (at: number) => { Object.assign(d, cutAt(d, at)); preview.value = d.preview; keep(); };
  const more = h('button.lien', { type: 'button', onclick: () => show(phrase(d.body, cutOf(d)!, true)) }, tr('Montrer une phrase de plus')), less = h('button.lien', { type: 'button', onclick: () => show(phrase(d.body, cutOf(d)!, false)) }, tr('Montrer une phrase de moins'));
  const cutNote = h('p.doux', { 'aria-live': 'polite' });
  const marker = h('div', {}, h('p', {}, tr('En jaune, ce qui se lira seulement sur place. Touche un mot pour déplacer la limite.')), marked, h('div.ajouts', {}, more, less), cutNote);
  const backToSheet = h('button.lien', { type: 'button', onclick: () => show(0) }, tr('Surligner plutôt mon message'));
  let painted = '';
  /** Une bouteille sans texte, ou un aperçu écrit à part avant ce choix, garde un champ libre. */
  const paint = () => {
    const cut = cutOf(d), text = !!d.body.trim(), sheet = text && cut !== null;
    marker.hidden = !sheet; previewBox.hidden = sheet; backToSheet.hidden = !text || sheet;
    if (!sheet || painted === `${cut} ${d.body}`) return;
    painted = `${cut} ${d.body}`;
    const all = cut >= d.body.trimEnd().length;
    fill(marked, ...words(d.body).map((w, i) => h(w.at + w.text.trimEnd().length <= cut ? 'span' : 'mark', { 'data-mot': String(i) }, w.text)));
    more.hidden = all; less.hidden = !cut;
    cutNote.textContent = all ? tr('Tout le message se lit sur la carte.') : cut ? tr`Le début se lit partout, ${PREVIEW_MAX} caractères au plus. La suite se lit sur place.` : tr('Rien ne se lit avant d\'être sur place.');
  };

  // ---------- Le jeu : indices, parcours, bouteille unique ----------
  d.hints = d.hints.map((x) => ({ ...x }));
  d.media = [...d.media];
  const sent = [...((start as Partial<MyBottle>).files ?? [])];
  const files = picker(d.id, d.media, sent, () => keep());
  const hintList = hintsBox(d.hints, () => keep());
  const after = h('select', { onchange: () => { d.after_id = after.value; keep(); } });
  let before: Before[] = [];
  const drawTrail = () => {
    const known = myTrail();
    const all = before = [...known, ...waiting().filter((w) => w.draft.visibility === 'publique').map((w): Before => [w.draft.id, w.draft.title || tr('Sans titre'), w.draft.once])].filter(([id]) => id !== d.id);
    if (d.after_id && !all.some(([id]) => id === d.after_id)) d.after_id = '';
    fill(after, h('option', { value: '' }, tr('Tout de suite, sur la carte')), ...all.map(([id, t]) => h('option', { value: id, selected: id === d.after_id }, tr`Seulement après avoir ouvert « ${t} »`)));
  };
  drawTrail();
  if (session.get()) api<{ bottles: MyBottle[] }>('GET', '/bottles').then(({ bottles }) => {
    keepTrail(bottles);
    drawTrail(); update();
  }).catch(() => {});

  // ---------- 3. L'endroit ----------
  const map = chooseMap({ onPick: (p) => { find.clear(); setPoint(p); } });
  const find = placeSearch({ text: asked, onPlace: (p, km) => { setPoint(p, km); map.el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, onText: (t) => { asked = t; mark(); } });
  const where = h('p.doux');
  const setPoint = (p: Point, km = 0) => {
    d.lat = Number(p.lat.toFixed(6)); d.lon = Number(p.lon.toFixed(6));
    if (km) map.goTo({ lat: d.lat, lon: d.lon }, km);
    say(''); keep();
  };
  const here = h('button.contour', { type: 'button', onclick: async () => {
    here.disabled = true; say(tr('Recherche de ta position…'));
    try { const f = await locate(); find.clear(); setPoint(f, 1); say(tr`Position trouvée, à ${Math.round(f.accuracy)} m près.`); } catch (e) { say((e as Error).message, true); }
    here.disabled = false;
  } }, tr('Ici, où je suis'));
  // Fiche du lieu : tout y est facultatif et s'écrit sans réseau.
  const spot = h('input', { value: d.spot, maxLength: 80, placeholder: tr('Plage du Moulin Blanc'), oninput: () => { d.spot = spot.value; keep(); } });
  const city = h('input', { value: d.city, maxLength: 80, placeholder: tr('Brest'), autocomplete: 'off', oninput: () => { d.city = city.value; keep(); } });
  let hasCover = !!(start as Partial<MyBottle>).cover || d.media.some((m) => m.cover);
  const cover = coverPicker(d.id, d.media, (start as Partial<MyBottle>).cover ?? null, (has) => { hasCover = has; keep(); });
  const eyeCover = coverEye(d.shown.includes('cover'), (on) => { d.shown = without(d.shown, 'cover', on); keep(); }), sheetNote = h('p.doux');
  const precision = h('div.options', { role: 'radiogroup', 'aria-label': tr('Position montrée') }, ...PLACES.map(([v, t, hint]) => radio('precision', v === d.place, t, hint, () => { d.place = v; keep(); })));
  const reach = h('select', { onchange: () => { d.reach = Number(reach.value); keep(); } }, ...REACH.map((m) => h('option', { value: String(m), selected: m === d.reach }, tr`À moins de ${metres(m)}`)));
  const opens = dateField(d.opens_at, (at) => { d.opens_at = at; say(''); keep(); });
  const opensBox = h('label.champ', { hidden: !d.opens_at }, tr('Date et heure d\'ouverture'), opens);
  const opening = h('div.options', { role: 'radiogroup', 'aria-label': tr('S\'ouvre') },
    radio('ouverture', !d.opens_at, tr('S\'ouvre tout de suite'), '', () => { d.opens_at = null; opens.value = ''; opensBox.hidden = true; keep(); }),
    radio('ouverture', !!d.opens_at, tr('S\'ouvre à une date'), '', () => { opensBox.hidden = false; if (!opens.value) { opens.value = localTime(new Date(Date.now() + 86_400_000)); d.opens_at = new Date(opens.value).toISOString(); } keep(); }));
  // Une date de fin ne se choisit plus : un brouillon qui en a une la garde tant qu'on ne choisit pas autre chose.
  const dated = d.expires_at;
  const end = h('div.options', { role: 'radiogroup', 'aria-label': tr('Disparaît') }, ...[...ENDS, ...(dated ? [['date', tr`Le ${day(dated)}`, ''] as const] : [])].map(([v, t, hint]) =>
    radio('fin', endOf(d) === v, t, hint, () => { Object.assign(d, setEnd(v, dated)); keep(); })));
  const reachBox = h('label.champ', {}, tr('Elle s\'ouvre'), reach), zoneNote = h('p.doux', {}, tr('La carte montre une zone : les distances des indices se comptent depuis son bord, et tous sont dévoilés à l\'intérieur.'));

  // ---------- 4. Jeter ----------
  const filled = () => d.media.some((m) => !m.cover) || sent.length > 0;
  const save = async () => {
    if (myName.trim() && session.get()) await api('PATCH', '/me', { name: myName });
    await api('PUT', `/bottles/${d.id}`, d);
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
    const wrong = missing(d, filled());
    if (wrong) { if (!d.visibility) rows.qui!.open = true; return say(wrong, true); }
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
      finish();
      void navigator.storage?.persist?.();
      addEventListener('bouteilles-envoyees', () => { if (page.isConnected) go(`/ecrire/${d.id}`); }, { once: true });
      await throwAway(page);
      return kept(page, w);
    }
    finish();
    await throwAway(page);
    if (!page.isConnected) return;
    history.replaceState(null, '', `/ecrire/${b.id}`);
    thrown(page, { ...b, media: d.media }, true);
  }) }, tr('Jeter la bouteille'));
  const later = h('button.contour', { type: 'button', onclick: () => run(later, async () => {
    if (needsLogin()) return;
    await save();
    finish();
    go('/mes-bouteilles');
  }) }, tr('Garder en brouillon'));

  // ---------- Récapitulatif : chaque ligne se touche pour changer son réglage ----------
  const edit: Partial<Record<Ligne, HTMLElement[]>> = {
    qui: [who, toBox],
    vu: [marker, previewBox, backToSheet, eyeTitle, eyeFrom, h('p.legende', {}, tr('Sur la carte')), card],
    ouverture: [reachBox, opening, opensBox],
    fin: [end],
    jeu: [hintList, zoneNote, h('label.champ.parcours', {}, tr('Elle apparaît'), after)],
    lieu: [h('div.reglages', {}, h('label.champ', {}, tr('Nom du lieu (facultatif)'), spot), h('label.champ', {}, tr('Ville (facultatif)'), city)), sheetNote, cover, eyeCover],
    google: [googleBox(d.google, (on) => { d.google = on; keep(); })],
  };
  const rows: Partial<Record<Ligne, HTMLDetailsElement>> = {}, values: Partial<Record<Ligne, HTMLElement>> = {};
  const line = (k: Ligne) => [h('small', {}), values[k] = h('strong', {})];
  for (const [k, inside] of Object.entries(edit) as [Ligne, HTMLElement[]][]) rows[k] = h('details', { ontoggle: () => { if (k === 'vu') grow(preview); } }, h('summary', {}, ...line(k)), h('div.reglage', {}, ...inside)) as HTMLDetailsElement;
  const placeRow = h('button', { type: 'button', onclick: () => step(2) }, ...line('endroit'));
  if (!d.visibility) rows.qui!.open = true;
  const summary = h('div.recap', {}, rows.qui!, placeRow, ...(['vu', 'ouverture', 'fin', 'jeu', 'lieu', 'google'] as const).map((k) => rows[k]!)), advice = h('div.recap-avis');
  const update = () => {
    const pub = d.visibility === 'publique';
    eyeTitle.hidden = !d.title.trim(); eyeFrom.hidden = !myName.trim(); eyeCover.hidden = !pub || d.place !== 'exacte' || !hasCover;
    toBox.hidden = d.visibility !== 'privee'; reachBox.hidden = !pub; zoneNote.hidden = d.place === 'exacte' || !d.hints.length;
    paint();
    const shows = (k: Shown) => d.shown.includes(k);
    fill(card, h('strong', {}, (shows('title') && d.title) || tr('Bouteille n° …')), placeLine({ spot: d.place === 'exacte' ? d.spot : '', city: d.place === 'exacte' || d.place === 'quartier' ? d.city : '' }), shows('from') && myName ? h('small', {}, tr`Par ${myName}`) : null,
      h('p.indice', {}, (shows('body') ? d.body : d.preview) || tr('Aucun aperçu')), shows('body') ? null : h('p.suite', {}, tr('La suite se lit sur place.')));
    cast.textContent = d.opens_at ? tr`Jeter, ouverture le ${day(d.opens_at)}` : tr('Jeter la bouteille');
    const p = d.lat === null || d.lon === null ? null : { lat: d.lat, lon: d.lon };
    fill(where, ...(p ? [tr`${formatPos(p)}. Code plus : ${plusCode(p)}. `] : [tr('Cherche une adresse, touche la carte, ou utilise ta position.')]));
    map.setMarkers(p ? [{ id: d.id, ...p, label: d.title || tr('Ta bouteille'), radius: d.place ? RADIUS[d.place] : 0 }] : []);
    sheetNote.textContent = !pub ? tr('La personne qui reçoit le lien les verra en ouvrant la bouteille.')
      : d.place === 'exacte' ? !d.google ? tr('Le nom et la ville sont visibles de tous sur la carte.') : tr('Le nom et la ville sont visibles de tous sur la carte. Google peut aussi les montrer dans ses résultats.')
      : d.place === 'quartier' ? tr('La carte montre une zone : seule la ville est visible de tous. Le nom et la photo se découvrent à l\'ouverture.')
      : tr('La carte montre une grande zone : le nom, la ville et la photo se découvrent à l\'ouverture.');
    const lines = recap(d, { name: myName, cover: hasCover }, day), alerts = warnings(d, { afterOnce: before.some(([id, , once]) => id === d.after_id && once) });
    for (const [k, row] of Object.entries(rows)) row.hidden = !lines.some(([l]) => l === k);
    for (const [k, label, value] of lines) { values[k]!.textContent = value; values[k]!.previousElementSibling!.textContent = label; }
    fill(advice, ...alerts.map((t) => h('p.alerte', {}, t)));
  };

  // ---------- Trois temps : la feuille, l'endroit, puis le récapitulatif ----------
  const sheet = h('div.papier.feuille', { onclick: (e: Event) => { if (e.target === e.currentTarget) body.focus(); } }, title, body, signature);
  const small = h('div.bouteille-prete', { 'aria-hidden': 'true' }, bottle('droite'));
  const roll = h('button.bouton.grand', { type: 'button', onclick: () => run(roll, async () => {
    if (!d.body.trim() && !filled()) return say(tr('Écris un mot, ou ajoute un fichier, avant de rouler la feuille.'), true);
    await rollUp(page, sheet, () => { step(2); return small; });
  }) }, tr('Rouler la feuille'));
  const next = h('button.bouton.grand', { type: 'button', onclick: () => {
    if (d.lat === null || d.lon === null) return say(tr('Choisis un endroit sur la carte.'), true);
    if (!d.place) return say(tr('Choisis la position montrée.'), true);
    step(3);
  } }, tr('Continuer'));
  const count = (n: number) => h('p.compte-pas', {}, tr`${n} sur 3`);
  const first = h('div.temps', {}, h('div.titre-feuille', {}, count(1), h('h1', {}, tr('Écris ici')), inviteNote(tr('Pendant la bêta, jeter une bouteille est réservé aux invités. Sans compte, ton texte reste sur cet appareil.'))), h('div.plan-travail', {}, sheet, h('div.nuit', {}, extras)),
    h('div.cote', {}, h('p.annonce', {}, tr('Une fois jetée, son message ne change plus.')), files));
  const second = h('div.temps', {},
    h('div.entete', {}, small, h('div.bloc', {}, count(2), h('h1', { tabIndex: -1 }, tr('Où la jeter ?').replace(' ?', '\u00a0?')), h('p.doux', {}, tr('Ton message est dans la bouteille.')), h('button.lien', { type: 'button', onclick: () => step(1) }, tr('Dérouler la feuille')))),
    h('section', {}, find.el, h('div.actions', {}, here), h('div.carte-choix', {}, map.el), where,
      h('h2', {}, tr('Position montrée')), precision, h('p.conseil', {}, PLACE_ADVICE)));
  const third = h('div.temps', {}, h('div.bloc', {}, count(3), h('h1', { tabIndex: -1 }, tr('Avant de jeter')), h('button.lien', { type: 'button', onclick: () => step(2) }, tr('Revenir à l\'endroit'))), summary, advice);
  const sea = h('div.mer.houle', { 'aria-hidden': 'true' });
  const step = (n: Step) => {
    at = n; mark();
    first.hidden = roll.hidden = sea.hidden = n !== 1; second.hidden = next.hidden = n !== 2; third.hidden = cast.hidden = n !== 3;
    page.classList.toggle('temps-feuille', n === 1);
    say('');
    scrollTo(0, 0);
    if (n === 1) for (const t of [title, body]) grow(t);
    else (n === 2 ? second : third).querySelector('h1')!.focus({ preventScroll: true });
    if (n === 2 && d.lat !== null && d.lon !== null) map.goTo({ lat: d.lat, lon: d.lon }, d.place === 'region' ? 40 : d.place === 'quartier' ? 5 : 2);
  };
  fill(page, sea, first, second, third, h('section.fin', {}, status, h('div.actions', {}, roll, next, cast, later)));
  update();
  step(at);
  if (at === 2 && asked && d.lat === null) find.look();
  requestAnimationFrame(() => { grow(title); grow(body); });
}

/** Ce qui se corrige encore après le jet : tout ce qui entoure la bouteille, jamais son message ni son vrai point. */
function amendBox(page: HTMLElement, b: MyBottle): HTMLElement {
  const pub = b.visibility === 'publique', hints = b.hints.map((x) => ({ ...x })), media: Attached[] = [];
  const next = { preview: b.preview, place: b.place!, spot: b.spot, city: b.city, google: b.google, expires_at: b.expires_at, shown: b.shown };
  const status = h('p.etat', { role: 'status' });
  const say = (text: string, bad = false) => { status.className = bad ? 'etat erreur' : 'etat'; status.textContent = text; };
  const text = h('textarea', { maxLength: 280, rows: 3, value: b.preview, oninput: () => { next.preview = text.value; } });
  const spot = h('input', { value: b.spot, maxLength: 80, oninput: () => { next.spot = spot.value; } }), city = h('input', { value: b.city, maxLength: 80, autocomplete: 'off', oninput: () => { next.city = city.value; } });
  const known = h('p.conseil', { hidden: true }, tr('Le point exact était visible jusqu\'ici : quelqu\'un a pu le garder.'));
  const place = h('select', { onchange: () => { next.place = place.value as Place; known.hidden = b.place !== 'exacte' || next.place === 'exacte'; } }, ...PLACES.map(([v, t]) => h('option', { value: v, selected: v === b.place }, t)));
  const save = h('button.contour', { type: 'button', onclick: async () => {
    save.disabled = true; say('');
    try {
      const { preview, google, shown, ...both } = next;
      await api('PATCH', `/bottles/${b.id}`, pub ? { ...both, preview, google, shown, hints } : both);
      await sendFiles({ id: b.id, media }, say);
      const fresh = (await api<{ bottles: MyBottle[] }>('GET', '/bottles')).bottles.find((q) => q.id === b.id);
      if (fresh) thrown(page, fresh);
    } catch (e) { say((e as Error).message, true); save.disabled = false; }
  } }, tr('Enregistrer'));
  return h('details.corriger', {}, h('summary', {}, tr('Corriger cette bouteille')),
    h('p.doux', {}, tr('Son message et son vrai point ne changent plus.')),
    pub && !b.shown.includes('body') ? h('label.champ', {}, tr('Aperçu sur la carte'), text) : null,
    h('label.champ', {}, tr('Position montrée'), place), known,
    h('div.reglages', {}, h('label.champ', {}, tr('Nom du lieu (facultatif)'), spot), h('label.champ', {}, tr('Ville (facultatif)'), city)),
    coverPicker(b.id, media, b.cover ?? null, () => {}),
    pub ? coverEye(b.shown.includes('cover'), (on) => { next.shown = without(next.shown, 'cover', on); }) : null,
    pub ? h('div', {}, h('p.legende', {}, tr('Indices')), hintsBox(hints, () => {})) : null,
    b.expires_at ? h('label.champ', {}, tr('Disparaît le (vide : jamais)'), dateField(next.expires_at, (at) => { next.expires_at = at; })) : null,
    pub ? googleBox(next.google, (on) => { next.google = on; }) : null, status, save);
}

/** La mer au soir, le titre, et la bouteille qui flotte devant. */
const departure = (heading: HTMLElement) => h('header.affiche.depart.soir.nuit', {}, heading, bottle('pose', '.devant.pied-noye.flotte'));

/** Bouteille jetée sans réseau : elle est en sûreté sur l'appareil et partira plus tard. */
function kept(page: HTMLElement, w: Waiting<Draft>) {
  page.classList.remove('temps-feuille');
  fill(page, departure(h('h1', {}, tr('Jetée'))),
    h('p.grand-texte', { role: 'status' }, tr('Ta bouteille est gardée sur cet appareil, avec l\'endroit et l\'heure où tu l\'as jetée. Elle partira au retour du réseau, quand le site sera ouvert.')),
    session.get() ? null : h('p.erreur', {}, tr('Tu devras aussi te connecter pour qu\'elle parte.')),
    h('p.doux', {}, tr`${formatPos({ lat: w.draft.lat!, lon: w.draft.lon! })}. N'efface pas les données du navigateur d'ici là.`),
    h('div.actions', {}, h('button.bouton', { type: 'button', onclick: () => void sendWaiting() }, tr('Réessayer maintenant')), h('a.contour', { href: '/ecrire' }, tr('En écrire une autre')), h('a.contour', { href: '/mes-bouteilles' }, tr('Voir mes bouteilles jetées'))));
  scrollTo(0, 0);
}

function thrown(page: HTMLElement, b: MyBottle, justNow = false) {
  sawNews(b);
  const pub = b.visibility === 'publique';
  const url = `${location.origin}/carte/${b.id}`;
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
    h('p.grand-texte', {}, `${b.held ? tr('Elle est bien arrivée') : pub ? tr('Elle est sur la carte') : tr('Elle se lit avec son lien')}. ${b.held ? tr('Elle contient un fichier : elle paraîtra sur la carte après une vérification.') : open ? tr('Elle peut déjà être ouverte.') : tr`Elle s'ouvrira le ${day(b.arrives_at!)}.`}`),
    pub ? h('div.partage', {}, link, copy, share) : b.suspended || b.status === 'finie' ? null : sendBox(b),
    b.body || justNow && b.title ? h('div.papier', {}, justNow && b.title ? h('h2', {}, b.title) : null, h('p.texte', {}, b.body)) : null,
    filesView(b.files) ?? (Object.keys(count).length ? h('p', {}, tr`Avec ${contents(count)}.`) : null),
    placeLine(b), b.cover ? h('img.photo-lieu', { src: b.cover.url, alt: tr('Photo du lieu') }) : null,
    b.expires_at ? h('p', {}, tr`${b.status === 'finie' ? tr('Elle a disparu') : tr('Elle disparaît')} le ${day(b.expires_at)}.`) : null,
    h('p.doux', {}, `${formatPos({ lat: b.lat!, lon: b.lon! })}. ${pub ? (b.found ? tr`Trouvée ${b.found} fois.` : tr('Pas encore trouvée.')) : b.status === 'ouverte' ? tr('Déjà lue.') : tr('Pas encore lue.')}`),
    pub && b.found || !pub && b.words ? logBook(b) : null,
    b.suspended || b.held ? null : againBox(b),
    b.suspended || b.status === 'finie' ? null : amendBox(page, b),
    h('div.actions', {}, h('a.contour', { href: '/mes-bouteilles' }, tr('Voir mes bouteilles jetées')), h('a.contour', { href: '/ecrire' }, tr('En écrire une autre'))));
  scrollTo(0, 0);
}

/** Jeter à nouveau : la même bouteille en brouillon, à compléter et à poser ici ou ailleurs. */
function againBox(b: MyBottle): HTMLElement {
  const id = crypto.randomUUID(), error = h('p.erreur', { role: 'alert' });
  const redo = h('button.contour', { type: 'button', onclick: async () => {
    redo.disabled = true; error.textContent = '';
    try { await api('POST', `/bottles/${b.id}/again`, { id }); go(`/ecrire/${id}`); } catch (e) { redo.disabled = false; error.textContent = (e as Error).message; }
  } }, tr('La jeter à nouveau'));
  return h('section', {}, h('h2', {}, tr('Donne-lui une suite')), h('p.doux', {}, tr('Reprends son message et ses fichiers, complète-les, puis jette-la au même endroit ou ailleurs. Celle-ci ne bouge pas.')), redo, error);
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
  return h('section', {}, h('h2', {}, b.visibility === 'privee' ? tr('Réponses') : tr('Qui l\'a trouvée')), error, list);
}
