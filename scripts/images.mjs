// Refait les icônes à partir de web/public/icone.svg.
// À lancer après un changement de dessin, avec Playwright installé sur la machine : node scripts/images.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const full = readFileSync('web/public/icone.svg', 'utf8').replace(' rx="224"', '');
const symbol = full.replace(/<rect [^>]*fill="url\(#g\)"\/>/, '');
const bare = symbol.replace(/<path d="M512 \d+V128"[^>]*\/>/g, '');

const browser = await chromium.launch(), page = await browser.newPage();
async function draw(svg, width, height, path, { margin = 0, opaque = false } = {}) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>body{margin:0;background:transparent}svg{display:block;width:${width - 2 * margin}px;height:${height - 2 * margin}px;margin:${margin}px}</style>${svg}`);
  await page.screenshot({ path, omitBackground: !opaque });
}
await draw(full, 192, 192, 'web/public/icone-192.png', { opaque: true });
await draw(full, 512, 512, 'web/public/icone-512.png', { opaque: true });
await draw(full, 1024, 1024, 'mobile/assets/icone.png', { opaque: true });
await draw(bare, 1024, 1024, 'mobile/assets/icone-android.png', { margin: 120 });
await draw(symbol, 1024, 1024, 'mobile/assets/ouverture.png');

// Repère de carte : une épingle bleu nuit, la bouteille en verre clair et sa lettre jaune. Déjà trouvée : épingle jaune, verre bleu nuit et lettre blanche. Proportions dans core/affiche.ts.
const pin = readFileSync('scripts/repere.svg', 'utf8'), swap = { '#063A4F': '#FFD447', '#FFD447': '#FFFFFF', '#FFFFFF': '#063A4F', '#D9F7E6': '#063A4F' }, found = pin.replace(/#063A4F|#FFD447|#FFFFFF|#D9F7E6/g, (c) => swap[c]);
for (const [svg, name] of [[pin, 'repere'], [found, 'repere-trouve']]) {
  await draw(svg, 186, 234, `web/public/images/${name}.png`);
  for (const n of [1, 2, 3]) await draw(svg, 62 * n, 78 * n, `mobile/assets/images/${name}${n === 1 ? '' : `@${n}x`}.png`);
}

// Images montrées quand un lien du site est partagé : le slogan, et un accueil pour qui reçoit une bouteille privée.
const inline = (path, type) => `data:${type};base64,${readFileSync(`web/public/${path}`).toString('base64')}`;
await page.setViewportSize({ width: 1200, height: 630 });
for (const [file, size, title] of [['partage', 88, 'Écris ici.<br>On te lira<br>là-bas.'], ['partage-lettre', 104, 'Un message<br>t\'attend']]) {
  await page.setContent(`<style>@font-face{font-family:A;src:url(${inline('polices/archivo-large-900.woff2', 'font/woff2')})}
  body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:url(${inline('images/soir.webp', 'image/webp')}) center/cover;font-family:A;color:#FFD447;text-transform:uppercase}
  body::before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgba(4,34,48,.72),rgba(4,34,48,.15))}
  h1{position:absolute;left:64px;top:60px;margin:0;font-size:${size}px;line-height:.92;letter-spacing:-5px;font-weight:900}
  p{position:absolute;left:68px;bottom:56px;margin:0;font-size:34px;letter-spacing:-1px;color:#fff;font-weight:900}
  img{position:absolute;right:70px;bottom:40px;height:540px}</style><h1>${title}</h1><p>Bouteille Ocean</p><img src="${inline('images/droite.webp', 'image/webp')}">`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `web/public/images/${file}.jpg`, type: 'jpeg', quality: 82 });
}
await browser.close();
