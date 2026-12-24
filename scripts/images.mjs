// Refait les icônes et les repères de carte à partir de web/public/icone.svg et core/timbres.ts.
// À lancer après un changement de dessin, avec Playwright installé sur la machine : node scripts/images.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { BOTTLE_PIN, bottlePinSvg } from '../core/bouteille.ts';
import { MOTIFS, PIN, pinSvg } from '../core/timbres.ts';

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
mkdirSync('mobile/assets/reperes', { recursive: true });
for (const [name, svg, size] of [...MOTIFS.map((m) => [m, pinSvg(m), PIN]), ['bouteille', bottlePinSvg(), BOTTLE_PIN]])
  for (const k of [1, 2, 3]) await draw(svg.replace(/ width="\d+" height="\d+"/, ''), size.width * k, size.height * k, `mobile/assets/reperes/${name}${k > 1 ? `@${k}x` : ''}.png`);
await browser.close();
