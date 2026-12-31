import { api, ApiError, session, type Attached, type FileView, type Kind } from './api.ts';
import { fill, h } from './dom.ts';
import { tr } from '../../core/langue.ts';

// ---------- Fichiers gardés sur l'appareil jusqu'à leur envoi ----------

function db<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => {
    const open = indexedDB.open('bouteille-ocean', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('fichiers');
    open.onerror = () => fail(new Error(tr('Cet appareil refuse de garder des fichiers.')));
    open.onsuccess = () => {
      const t = open.result.transaction('fichiers', mode), r = act(t.objectStore('fichiers'));
      t.oncomplete = () => { open.result.close(); ok(r.result); };
      t.onabort = t.onerror = () => { open.result.close(); fail(new Error(tr('Plus de place sur cet appareil.'))); };
    };
  });
}
const getFile = (id: string) => db<Blob | undefined>('readonly', (s) => s.get(id));
export const dropFile = (id: string) => db('readwrite', (s) => s.delete(id)).catch(() => {});

const MAX: Record<Kind, number> = { photo: 15e6, voix: 6e6, video: 80e6 };
export async function keepFile(kind: Kind, blob: Blob): Promise<Attached> {
  if (blob.size > MAX[kind]) throw new Error(tr`Fichier trop gros : ${MAX[kind] / 1e6} Mo au plus.`);
  const id = crypto.randomUUID();
  await db('readwrite', (s) => s.put(blob, id));
  return { id, kind, size: blob.size };
}

/** Réduit la photo sur l'appareil. La redessiner retire aussi le lieu et la date de prise de vue. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => { throw new Error(tr('Cette photo est illisible ici. Essaie en JPEG.')); });
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error(tr('Photo illisible.')))), 'image/jpeg', 0.84));
}

// ---------- Envoi en morceaux, repris là où il s'est arrêté ----------

type Progress = { received: number; ready: boolean };

async function sendChunk(url: string, body: Blob): Promise<Progress> {
  const r = await fetch(url, { method: 'PUT', body, headers: { 'Content-Type': 'application/octet-stream' } }).catch(() => { throw new ApiError(0, tr('Réseau coupé pendant l\'envoi. Il reprendra où il en était.')); });
  const out = await r.json().catch(() => null);
  if (!r.ok || !out) throw new ApiError(r.status, out?.message ?? tr('Le serveur ne répond pas. Réessaie plus tard.'));
  return out;
}

export async function upload(path: string, a: Attached, more: object = {}, tell: (part: number) => void = () => {}): Promise<void> {
  const s = await api<Progress & { key: string; chunk: number }>('POST', path, { ...a, ...more });
  let at: Progress = s;
  if (!at.ready) {
    const blob = await getFile(a.id);
    if (!blob) throw new ApiError(422, tr('Un fichier a disparu de cet appareil. Retire-le de la bouteille puis ajoute-le de nouveau.'));
    while (!at.ready) {
      const before = at.received;
      at = await sendChunk(`/api/media/${a.id}/${s.key}/${before}`, blob.slice(before, before + s.chunk));
      if (!at.ready && at.received === before) throw new ApiError(500, tr('L\'envoi n\'avance pas. Réessaie plus tard.'));
      tell(at.received / a.size);
    }
  }
  await dropFile(a.id);
}

// ---------- Affichage ----------

const PART: Record<Kind, [string, string]> = { photo: ['photo', 'photos'], voix: [tr('message vocal'), tr('messages vocaux')], video: [tr('vidéo'), tr('vidéos')] };
export const contents = (c: Partial<Record<Kind, number>>): string =>
  (Object.entries(c) as [Kind, number][]).map(([k, n]) => `${n} ${PART[k][n > 1 ? 1 : 0]}`).join(', ');

function show(kind: Kind, url: string): HTMLElement {
  if (kind === 'photo') return h('img', { src: url, alt: tr('Photo jointe à la bouteille'), loading: 'lazy' });
  if (kind === 'voix') return h('audio', { src: url, controls: true, preload: 'metadata' });
  return h('video', { src: url, controls: true, playsInline: true, preload: 'metadata' });
}
export const filesView = (files: FileView[] | undefined): HTMLElement | null => (files?.length ? h('div.fichiers', {}, ...files.map((f) => show(f.kind, f.url))) : null);

/** Photo du lieu, facultative et unique. Elle attend le réseau avec les autres fichiers, dans la même `list`. */
export function coverPicker(bottle: string, list: Attached[], sent: FileView | null, changed: (has: boolean) => void): HTMLElement {
  const shown = h('div'), error = h('p.erreur', { role: 'alert' });
  let url = '';
  const mine = () => list.find((a) => a.cover);
  const forget = () => {
    const a = mine();
    if (a) { list.splice(list.indexOf(a), 1); void dropFile(a.id); }
    URL.revokeObjectURL(url); url = '';
    if (a && session.get()) void api('DELETE', `/bottles/${bottle}/media/${a.id}`).catch(() => {});
  };
  const draw = async () => {
    const a = mine();
    if (a && !url) { const b = await getFile(a.id).catch(() => undefined); if (b) url = URL.createObjectURL(b); }
    const src = a ? url : sent?.url;
    fill(shown, src ? h('img.photo-lieu', { src, alt: tr('Photo du lieu') }) : null, src ? h('button.lien', { type: 'button', onclick: async () => {
      error.textContent = '';
      try { if (a) forget(); else { await api('DELETE', `/bottles/${bottle}/media/${sent!.id}`); sent = null; } changed(!!(mine() || sent)); void draw(); } catch (e) { error.textContent = (e as Error).message; }
    } }, tr('Retirer la photo du lieu')) : null);
    pick.textContent = src ? tr('Changer la photo du lieu') : tr('Ajouter une photo du lieu');
  };
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = input.files?.[0];
    input.value = ''; error.textContent = '';
    if (!f) return;
    try { const a = await keepFile('photo', await shrinkPhoto(f)); forget(); list.push({ ...a, cover: true }); changed(!!(mine() || sent)); void draw(); } catch (e) { error.textContent = (e as Error).message; }
  } });
  const pick = h('button.contour', { type: 'button', onclick: () => input.click() });
  void draw();
  return h('div.choix-photo', {}, shown, input, pick, error);
}

/** Choix des fichiers pendant l'écriture. `list` est modifiée sur place, puis `changed` est appelé. */
export function picker(bottle: string, list: Attached[], sent: FileView[], changed: () => void): HTMLElement {
  const shown = h('div.fichiers'), status = h('p.etat', { role: 'status' });
  const say = (t: string, bad = false) => { status.className = bad ? 'etat erreur' : 'etat'; status.textContent = t; };
  const urls = new Map<string, string>();
  const item = (kind: Kind, url: string, remove: () => void) => h('figure', {}, show(kind, url), h('button.lien', { type: 'button', onclick: remove }, tr('Retirer')));
  const inside = () => list.filter((a) => !a.cover);
  const full = () => inside().length + sent.length >= 5;
  const draw = async () => {
    for (const a of inside()) if (!urls.has(a.id)) { const b = await getFile(a.id).catch(() => undefined); if (b) urls.set(a.id, URL.createObjectURL(b)); }
    fill(shown, ...sent.map((f) => item(f.kind, f.url, async () => {
      try { await api('DELETE', `/bottles/${bottle}/media/${f.id}`); sent.splice(sent.indexOf(f), 1); void draw(); } catch (e) { say((e as Error).message, true); }
    })), ...inside().map((a) => item(a.kind, urls.get(a.id) ?? '', () => {
      URL.revokeObjectURL(urls.get(a.id) ?? '');
      list.splice(list.indexOf(a), 1); void dropFile(a.id); changed(); void draw();
      if (session.get()) void api('DELETE', `/bottles/${bottle}/media/${a.id}`).catch(() => {});
    })));
    for (const b of buttons) b.hidden = full();
  };
  const add = async (kind: Kind, blob: Blob) => {
    say(tr('Préparation…'));
    try { list.push(await keepFile(kind, kind === 'photo' ? await shrinkPhoto(blob) : blob)); changed(); say(''); void draw(); } catch (e) { say((e as Error).message, true); }
  };
  const choose = (kind: Kind, label: string, accept: string) => {
    const input = h('input', { type: 'file', accept, hidden: true, onchange: () => { const f = input.files?.[0]; input.value = ''; if (f) void add(kind, f); } });
    return h('span', {}, input, h('button.contour', { type: 'button', onclick: () => input.click() }, label));
  };
  const buttons: HTMLElement[] = [choose('photo', tr('Ajouter une photo'), 'image/*'), recorder((b) => add('voix', b), say), choose('video', tr('Ajouter une vidéo'), 'video/mp4,video/quicktime')];
  void draw();
  return h('section', {}, h('h2', {}, tr('Photo, voix, vidéo')), h('p.doux', {}, tr('Cinq fichiers au plus, cachés avec le message. Le lieu de prise de vue est retiré.')), shown, h('div.actions', {}, ...buttons), status);
}

const LIMIT = 180;

function recorder(done: (b: Blob) => Promise<void>, say: (t: string, bad?: boolean) => void): HTMLElement {
  let rec: MediaRecorder | null = null, timer = 0;
  const b = h('button.contour', { type: 'button', onclick: async () => {
    if (rec) return rec.stop();
    b.disabled = true;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      const parts: Blob[] = [], r = new MediaRecorder(mic, { audioBitsPerSecond: 64_000 });
      let left = LIMIT;
      rec = r;
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { mic.getTracks().forEach((t) => t.stop()); clearInterval(timer); rec = null; b.textContent = tr('Enregistrer ma voix'); b.classList.remove('enregistre'); void done(new Blob(parts, { type: r.mimeType })); };
      r.start();
      b.classList.add('enregistre');
      const tick = () => {
        b.textContent = tr`Arrêter (${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')})`;
        // Page quittée ou temps écoulé : le micro ne reste jamais ouvert.
        if (left-- <= 0 || !b.isConnected) r.stop();
      };
      tick(); say('');
      timer = window.setInterval(tick, 1000);
    } catch { say(tr('Micro refusé ou absent. Autorise-le pour ce site dans les réglages du navigateur.'), true); }
    b.disabled = false;
  } }, tr('Enregistrer ma voix'));
  return b;
}
