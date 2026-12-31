// Refait les images d'océan des pages (atlantique, pacifique, en français et en anglais) et la terre du globe de l'accueil, avec le dessin de Notre Carte (web/src/atlas.ts).
// À lancer seulement si ce dessin change : node scripts/fonds.mjs (Playwright et Chromium nécessaires).
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const { chromium } = createRequire(import.meta.url)('playwright');
const page = `import { drawGround, mercX, mercY } from './web/src/atlas.ts';
window.dessine = (o, type, q) => new Promise((ok) => { const c = document.createElement('canvas'); let late, end;
  const draw = () => { drawGround(c, { dpr: 1, night: false, light: false, side: 900, ...o, cx: mercX(o.lon), cy: o.lat === undefined ? 0.5 : mercY(o.lat) }, () => { clearTimeout(late); late = setTimeout(draw, 50); }); clearTimeout(end); end = setTimeout(() => ok(c.toDataURL(type, q)), 5000); };
  draw(); });`;
const { outputFiles: [js] } = await build({ stdin: { contents: page, resolveDir: '.' }, bundle: true, write: false, format: 'iife' });
const server = createServer((q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end('<link rel="stylesheet" href="/style.css"><script src="/dessin.js"></script>'); }
  if (q.url === '/dessin.js') return r.end(js.text);
  const file = `web/public${q.url}`;
  if (file.endsWith('.css')) r.setHeader('content-type', 'text/css');
  if (existsSync(file)) r.end(readFileSync(file)); else { r.statusCode = 404; r.end(); }
}).listen(8098);
const browser = await chromium.launch();
const make = async (locale, name, o, q = 0.72) => {
  const tab = await browser.newPage({ locale });
  await tab.goto('http://localhost:8098/');
  const url = await tab.evaluate(([o, q]) => window.dessine(o, 'image/webp', q), [o, q]);
  writeFileSync(`web/public/images/${name}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  await tab.close();
};
for (const [locale, end] of [['fr-FR', ''], ['en-US', '-en']]) {
  await make(locale, `atlantique${end}`, { w: 900, h: 1000, dpr: 1.5, scale: 1500, lon: -40, lat: 24 });
  await make(locale, `pacifique${end}`, { w: 900, h: 1000, dpr: 1.5, scale: 1500, lon: -136, lat: 24 });
}
// La terre entière, de 83° nord à 83° sud, sans noms : web/src/terre.ts écrit les grands noms lui-même.
for (const [name, w] of [['terre', 4096], ['terre-petite', 2048]]) await make('fr-FR', name, { w, h: Math.round(w * 0.8894), scale: w, lon: 0, bare: true });
await browser.close();
server.close();
