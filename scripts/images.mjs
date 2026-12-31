// Refait les icônes à partir des dessins de scripts/ (icone-pleine.svg : le jaune déborde, iOS arrondit les coins). web/public/icone.svg est la même, déjà arrondie.
// À lancer après un changement de dessin, avec Playwright installé sur la machine : node scripts/images.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const full = readFileSync('scripts/icone-pleine.svg', 'utf8');

const browser = await chromium.launch(), page = await browser.newPage();
async function draw(svg, width, height, path, { margin = 0, opaque = false } = {}) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>body{margin:0;background:transparent}svg{display:block;width:${width - 2 * margin}px;height:${height - 2 * margin}px;margin:${margin}px}</style>${svg}`);
  await page.screenshot({ path, omitBackground: !opaque });
}
await draw(full, 192, 192, 'web/public/icone-192.png', { opaque: true });
await draw(full, 512, 512, 'web/public/icone-512.png', { opaque: true });
await draw(full, 1024, 1024, 'mobile/assets/icone.png', { opaque: true });
// Android découpe l'icône à sa façon : le blanc est un disque, dans la zone toujours visible, et le jaune vient d'app.json.
await draw(readFileSync('scripts/icone-android.svg', 'utf8'), 1024, 1024, 'mobile/assets/icone-android.png');
for (const name of ['ouverture', 'ouverture-nuit']) await draw(readFileSync(`scripts/${name}.svg`, 'utf8'), 1024, 1024, `mobile/assets/${name}.png`);

// Repère de carte : une épingle bleu nuit, l'étui de laiton et sa rose des vents. Déjà ouverte : l'étui débouché et sa feuille, sans épingle. Proportions dans core/affiche.ts.
for (const [name, width, height] of [['repere', 62, 78], ['repere-ouvert', 48, 48]]) {
  const svg = readFileSync(`scripts/${name}.svg`, 'utf8');
  await draw(svg, width * 3, height * 3, `web/public/images/${name}.png`);
  for (const n of [1, 2, 3]) await draw(svg, width * n, height * n, `mobile/assets/images/${name}${n === 1 ? '' : `@${n}x`}.png`);
}

// Images montrées quand un lien du site est partagé : le slogan, et un accueil pour qui reçoit une bouteille privée.
const inline = (path, type) => `data:${type};base64,${readFileSync(`web/public/${path}`).toString('base64')}`;
await page.setViewportSize({ width: 1200, height: 630 });
for (const [file, size, title] of [['partage', 88, 'Écris ici.<br>On te lira<br>là-bas.'], ['partage-lettre', 104, 'Un message<br>t\'attend']]) {
  await page.setContent(`<style>@font-face{font-family:A;src:url(${inline('polices/archivo-large-900.woff2', 'font/woff2')})}
  body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:url(${inline('images/soir.webp', 'image/webp')}) center/cover;font-family:A;color:#ECC55C;text-transform:uppercase}
  body::before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgba(4,34,48,.72),rgba(4,34,48,.15))}
  h1{position:absolute;left:64px;top:60px;margin:0;font-size:${size}px;line-height:.92;letter-spacing:-5px;font-weight:900}
  p{position:absolute;left:68px;bottom:56px;margin:0;font-size:34px;letter-spacing:-1px;color:#fff;font-weight:900;text-transform:none}
  img{position:absolute;right:70px;bottom:40px;height:540px}</style><h1>${title}</h1><p>SeaCapsule</p><img src="${inline('images/droite.webp', 'image/webp')}">`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `web/public/images/${file}.jpg`, type: 'jpeg', quality: 82 });
}
await browser.close();
