// Fabrique les images et les vidéos Instagram à partir de contenu.mjs.
//   node social/rendre.mjs images|videos|planches|tout [code…]     ex. : node social/rendre.mjs images C01 A03
// « planches » : une image par scène de chaque vidéo, pour relire sans attendre le rendu complet.
// Demande Playwright, ffmpeg, et Python avec numpy pour le son. Tout sort dans social/sortie/, hors de Git.
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { throwAt, THROW, THROW_MS } from '../core/affiche.ts';
import { parseCoasts } from '../core/geo.ts';
import { AFFICHES, CARROUSELS, REELS, STORIES, PROFIL, MODELES } from './contenu.mjs';

const ICI = new URL('.', import.meta.url).pathname, SORTIE = `${ICI}sortie`, PUBLIC = `${ICI}../web/public`;
const { chromium } = createRequire(import.meta.url)('playwright');
const [quoi = 'tout', ...codes] = process.argv.slice(2), voulu = (c) => !codes.length || codes.includes(c);
const uri = (f, type) => `data:${type};base64,${readFileSync(`${PUBLIC}/${f}`).toString('base64')}`;
const IMAGES = { ...Object.fromEntries(['houle', 'soir', 'plage', 'mer', 'pose', 'droite', 'vide', 'bouchon', 'rouleau'].map((n) => [n, uri(`images/${n}.webp`, 'image/webp')])), repere: uri('images/repere.png', 'image/png'), icone: `data:image/svg+xml,${encodeURIComponent(readFileSync(`${PUBLIC}/icone.svg`, 'utf8').replace(' rx="224"', ''))}` };
const police = (nom, f, w) => `@font-face{font-family:'${nom}';font-weight:${w};src:url(${uri(`polices/${f}.woff2`, 'font/woff2')})}`;
const PAGE = `<!doctype html><meta charset="utf-8"><style>${police('Archivo', 'archivo-500', 500)}${police('Archivo', 'archivo-700', 700)}${police('Archivo Large', 'archivo-large-900', 900)}${readFileSync(`${ICI}style.css`, 'utf8')}</style><body></body>
<script>const IMAGES=${JSON.stringify(IMAGES)},COTES=${JSON.stringify(parseCoasts(readFileSync(`${PUBLIC}/cotes.txt`, 'utf8')).map((r) => r.pts))};
const THROW=${JSON.stringify(THROW)},THROW_MS=${THROW_MS},mix=(a,b,p)=>a+(b-a)*p;${throwAt.toString()}</script><script>${readFileSync(`${ICI}scene.js`, 'utf8')}</script>`;

// Marges utiles. Reel et story : l'interface d'Instagram couvre le haut, le bas et la droite.
const POST = { w: 1080, h: 1440, m: { h: 90, b: 150, g: 76, d: 76 } }, REEL = { w: 1080, h: 1920, m: { h: 270, b: 430, g: 76, d: 130 } }, STORY = { w: 1080, h: 1920, m: { h: 270, b: 300, g: 76, d: 76 } };
const nav = await chromium.launch();
const ouvrir = async ({ w, h }) => { const p = await nav.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => { throw e; }); await p.setContent(PAGE); await p.evaluate(() => Promise.all(['500 20px Archivo', '700 20px Archivo', "900 20px 'Archivo Large'"].map((f) => document.fonts.load(f)))); return p; };
const alertes = [];
/** Habillage commun des scènes d'une vidéo : lettres et listes en grand, mer animée sous les aplats. */
const habille = (r, s, n) => {
  const plat = !s.b && !s.carte && !s.lancer && !s.ouvrir && (s.fond === 'jaune' || s.fond === 'nuit');
  return { grand: true, vif: n === 0, ...(plat ? { mer: { i: n, n: r.scenes.length, vit: 1 }, h: 0.6 } : {}), ...(!s.t && !s.compte ? (plat ? { milieuHaut: true } : { milieu: true }) : {}), ...s };
};
async function fixe(page, f, scene, chemin) {
  if (scene.photo) scene = { ...scene, photo: `data:image/jpeg;base64,${readFileSync(scene.photo).toString('base64')}` };
  await page.evaluate(([s, w, h, m]) => monter(s, w, h, m), [scene, f.w, f.h, f.m]);
  await page.evaluate(() => aller(99, 99));
  if (await page.evaluate(() => deborde())) alertes.push(chemin);
  await page.screenshot({ path: `${SORTIE}/${chemin}`, type: 'jpeg', quality: 92 });
}
const dossier = (d) => mkdirSync(`${SORTIE}/${d}`, { recursive: true });

if (quoi === 'images' || quoi === 'tout') {
  const page = await ouvrir(POST);
  for (const c of CARROUSELS.filter((x) => voulu(x.code))) {
    dossier(`carrousels/${c.code}`);
    for (const [i, s] of c.scenes.entries()) {
      const nue = !s.b && (s.fond === 'jaune' || s.fond === 'nuit');
      await fixe(page, POST, { grand: true, ...(nue ? { mer: { i, n: c.scenes.length }, h: s.s ? 0.42 : 0.55 } : {}), ...(s.t ? {} : nue ? { milieuHaut: true } : { milieu: true }), pied: i === c.scenes.length - 1 ? 'bouteilleocean.com' : i ? `${i + 1}/${c.scenes.length}` : 'Fais glisser →', ...s }, `carrousels/${c.code}/${c.code}-${i + 1}.jpg`);
    }
  }
  dossier('affiches');
  for (const a of AFFICHES.filter((x) => voulu(x.code))) await fixe(page, POST, { pied: true, ...a.scene }, `affiches/${a.code}.jpg`);
  await page.setViewportSize({ width: STORY.w, height: STORY.h });
  dossier('stories'); dossier('couvertures');
  for (const s of STORIES.filter((x) => voulu(x.code))) await fixe(page, STORY, s.scene, `stories/${s.code}.jpg`);
  for (const r of REELS.filter((x) => voulu(x.code))) await fixe(page, { ...REEL, m: { h: 330, b: 330, g: 76, d: 76 } }, r.couverture, `couvertures/${r.code}.jpg`);
  dossier('modeles');
  await page.setViewportSize({ width: POST.w, height: POST.h });
  for (const m of MODELES.filter((x) => voulu(x.code))) await fixe(page, POST, { grand: true, ...(m.scene.fond === 'jaune' ? { mer: { i: 1, n: 3 }, milieuHaut: true } : m.scene.t ? {} : { milieu: true }), ...m.scene }, `modeles/${m.code}.jpg`);
  if (!codes.length) {
    dossier('profil');
    await page.setViewportSize({ width: 1080, height: 1080 });
    for (const { nom, html, fond } of PROFIL) {
      await page.evaluate(([h, f]) => { document.body.className = ''; document.body.style.cssText = `width:1080px;height:1080px;background:${f}`; document.body.innerHTML = h.replace('ICONE', IMAGES.icone); return Promise.all([...document.images].map((i) => i.decode())); }, [html, fond]);
      await page.screenshot({ path: `${SORTIE}/profil/${nom}.png` });
    }
  }
  await page.close();
}
if (quoi === 'videos' || quoi === 'tout') {
  dossier('reels');
  const IPS = 30, file = REELS.filter((x) => voulu(x.code));
  const faire = async () => {
    for (let r = file.shift(); r; r = file.shift()) {
      const page = await ouvrir(REEL), cdp = await page.context().newCDPSession(page), total = r.scenes.reduce((n, s) => n + s.d, 0), wav = `${SORTIE}/reels/${r.code}.wav`;
      let debut = 0; const sons = r.scenes.flatMap((s) => { const a = debut; debut += s.d; return [['coupe', a], ...(s.lancer ? [['plouf', a + THROW.fly / 1000]] : []), ...(s.ouvrir ? [['bouchon', a + 0.7]] : []), ...(s.son ? [[s.son, a + 0.1]] : [])]; });
      execFileSync('python3', [`${ICI}son.py`, wav, String(total), JSON.stringify(sons)]);
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(IPS), '-c:v', 'mjpeg', '-i', '-', '-i', wav, '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', `${SORTIE}/reels/${r.code}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (const [n, s] of r.scenes.entries()) {
        await page.evaluate(([x, w, h, m]) => monter(x, w, h, m), [habille(r, s, n), REEL.w, REEL.h, REEL.m]);
        if (await page.evaluate(() => deborde())) alertes.push(`${r.code} scène ${n + 1}`);
        for (let i = 0; i < Math.round(s.d * IPS); i++) {
          await page.evaluate(([t, d]) => aller(t, d), [i / IPS, s.d]);
          const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true });
          if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((ok) => ff.stdin.once('drain', ok));
        }
      }
      ff.stdin.end();
      await new Promise((ok, ko) => ff.on('close', (c) => (c ? ko(new Error(`ffmpeg ${r.code}`)) : ok())));
      execFileSync('rm', [wav]); await page.close(); console.log(r.code, `${total.toFixed(1)} s`);
    }
  };
  await Promise.all([faire(), faire(), faire()]);
}
if (quoi === 'planches') {
  dossier('planches');
  const page = await ouvrir(REEL);
  for (const r of REELS.filter((x) => voulu(x.code))) for (const [n, s] of r.scenes.entries()) {
    await page.evaluate(([x, w, h, m]) => monter(x, w, h, m), [habille(r, s, n), REEL.w, REEL.h, REEL.m]);
    if (await page.evaluate(() => deborde())) alertes.push(`${r.code} scène ${n + 1}`);
    await page.evaluate((d) => aller(d * 0.85, d), s.d);
    await page.screenshot({ path: `${SORTIE}/planches/${r.code}-${n + 1}.jpg`, type: 'jpeg', quality: 80 });
  }
}
await nav.close();
if (alertes.length) { console.error('Texte trop long pour le cadre :', alertes.join(', ')); process.exitCode = 1; }
