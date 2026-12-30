import { readTrophy, trophyHead, trophyText, type Trophy } from '../../core/partage.ts';
import { SITE_NAME } from '../../core/liens.ts';
import { tr } from '../../core/langue.ts';
import { day, fill, h } from './dom.ts';

/** Format portrait d'Instagram. */
const W = 1080, H = 1350, PAD = 72;
const picture = (src: string): Promise<HTMLImageElement> => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error(tr('L\'image ne se prépare pas. Réessaie.'))); i.src = src; });

/** Coupe un texte en lignes qui tiennent dans `width`. Au-delà de `max`, la dernière finit par des points. */
function lines(c: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const out: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = out.at(-1);
    if (last !== undefined && c.measureText(`${last} ${word}`).width <= width) out[out.length - 1] = `${last} ${word}`; else out.push(word);
  }
  const fit = (t: string) => { if (c.measureText(t).width <= width) return t; while (t && c.measureText(`${t}…`).width > width) t = t.slice(0, -1); return `${t.trimEnd()}…`; };
  if (out.length > max) out.splice(max - 1, Infinity, `${out[max - 1]}…`);
  return out.map(fit);
}

/** Dessine l'image sur l'appareil : rien n'est envoyé. */
export async function drawTrophy(t: Trophy): Promise<HTMLCanvasElement> {
  const [sea, bottle] = await Promise.all([picture('/images/soir.webp'), picture('/images/pose.webp'), document.fonts.load('900 100px "Archivo Large"'), document.fonts.load('700 40px Archivo')]);
  const el = h('canvas', { width: W, height: H }), c = el.getContext('2d')!;
  const k = Math.max(W / sea.width, H / sea.height);
  c.drawImage(sea, (W - sea.width * k) * 0.32, (H - sea.height * k) / 2, sea.width * k, sea.height * k);
  const shade = c.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(4,34,48,.72)'); shade.addColorStop(0.55, 'rgba(4,34,48,.1)'); shade.addColorStop(1, 'rgba(4,34,48,.55)');
  c.fillStyle = shade; c.fillRect(0, 0, W, H);
  c.textBaseline = 'alphabetic';
  // Titre d'affiche, en trois lignes au plus.
  let size = 128;
  const title = trophyHead(t).toUpperCase(), titled = () => { c.font = `900 ${size}px "Archivo Large", sans-serif`; (c as { letterSpacing?: string }).letterSpacing = `${-size * 0.045}px`; };
  titled();
  while (size > 60 && (lines(c, title, W - 2 * PAD, 9).length > 4 || title.split(' ').some((w) => c.measureText(w).width > W - 2 * PAD))) { size -= 4; titled(); }
  c.fillStyle = '#FFD447';
  let y = PAD + size * 0.8;
  for (const line of lines(c, title, W - 2 * PAD, 4)) { c.fillText(line, PAD, y); y += size * 0.92; }
  // La bouteille, posée sur l'eau.
  const bh = Math.min(700, H - 200 - (y - size * 0.72)), bw = bh * bottle.width / bottle.height;
  c.drawImage(bottle, W - bw - 60, H - 170 - bh, bw, bh);
  // Ce que la carte montre déjà.
  (c as { letterSpacing?: string }).letterSpacing = '0px';
  c.fillStyle = '#fff'; y = Math.max(y + 10, 640);
  const room = W - bw - 60 - PAD + 60;
  if (t.title) { c.font = '700 50px Archivo, sans-serif'; for (const line of lines(c, tr`« ${t.title} »`, room, 3)) { c.fillText(line, PAD, y); y += 60; } y += 12; }
  c.font = '700 38px Archivo, sans-serif';
  for (const text of [t.from && tr`de ${t.from}`, t.city, day(t.date)]) if (text) for (const line of lines(c, text, room, 2)) { c.fillText(line, PAD, y); y += 50; }
  c.fillStyle = '#063A4F'; c.fillRect(0, H - 170, W, 170);
  c.fillStyle = '#fff'; c.font = '700 36px Archivo, sans-serif'; c.fillText(t.letter ? tr('Et si tu jetais la tienne ?') : tr('À toi de chercher la tienne'), PAD, H - 102);
  c.fillStyle = '#FFD447'; c.font = '900 50px "Archivo Large", sans-serif'; (c as { letterSpacing?: string }).letterSpacing = '-2px'; c.fillText(SITE_NAME, PAD, H - 44);
  return el;
}

const NAME = 'bouteille-ocean.png';
/** Bouton qui prépare l'image, la montre, puis la partage ou l'enregistre. */
export function trophyBox(make: () => Trophy): HTMLElement {
  const box = h('div.trophee'), error = h('p.erreur', { role: 'alert' });
  const go = h('button.bouton', { type: 'button', onclick: async () => {
    go.disabled = true; error.textContent = '';
    try { fill(box, await shown(make())); } catch (e) { go.disabled = false; error.textContent = (e as Error).message; }
  } }, tr('Montrer ma trouvaille'));
  box.append(go, error);
  return box;
}

async function shown(t: Trophy): Promise<HTMLElement> {
  const canvas = await drawTrophy(t), blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error(tr('L\'image ne se prépare pas. Réessaie.')))), 'image/png'));
  const file = new File([blob], NAME, { type: 'image/png' }), url = URL.createObjectURL(blob), text = trophyText(t);
  const share = 'canShare' in navigator && navigator.canShare({ files: [file] })
    ? h('button.bouton', { type: 'button', onclick: () => navigator.share({ files: [file], text }).catch(() => {}) }, tr('Partager l\'image')) : null;
  const copy = h('button.contour', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(text); copy.textContent = tr('Copié'); } catch { copy.textContent = text; } } }, tr('Copier le texte'));
  return h('div.trophee', {}, h('img', { src: url, alt: trophyHead(t), width: W, height: H }),
    h('p.doux', {}, t.letter ? tr('L\'image ne dit ni de qui elle vient, ni ce qu\'elle contient.') : tr('L\'image montre seulement ce que tout le monde voit déjà sur la carte. Le message reste secret.')),
    h('div.actions', {}, share, h(share ? 'a.contour' : 'a.bouton', { href: url, download: NAME }, tr('Enregistrer l\'image')), copy));
}

/** Page ouverte par l'app : elle dessine l'image, et la rend à l'app si celle-ci l'attend. */
export function trophyPage(): HTMLElement {
  const t = readTrophy(location.hash), page = h('main.page', {}, h('h1', {}, tr('Ma trouvaille')));
  const app = (window as { ReactNativeWebView?: { postMessage(text: string): void } }).ReactNativeWebView;
  if (!t) { page.append(h('p', {}, tr('Rien à montrer ici.')), h('a.bouton', { href: '/carte' }, tr('Voir la carte'))); return page; }
  if (app) {
    const bare = h('main.trophee-app');
    void drawTrophy(t).then((c) => { bare.append(c); app.postMessage(c.toDataURL('image/png')); }).catch(() => app.postMessage('echec'));
    return bare;
  }
  void shown(t).then((el) => page.append(el)).catch((e: Error) => page.append(h('p.erreur', { role: 'alert' }, e.message)));
  return page;
}
