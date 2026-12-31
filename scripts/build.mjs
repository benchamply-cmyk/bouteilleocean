// Construit le site statique dans dist/ : pages, styles, côtes et un seul fichier JavaScript.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { measure } from '../core/affiche.ts';
import { EN } from '../core/anglais.ts';
import { INSTAGRAM, instagramUrl } from '../core/liens.ts';

rmSync('dist', { recursive: true, force: true });
cpSync('web/public', 'dist', { recursive: true });
await build({ entryPoints: ['web/src/main.ts'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', logLevel: 'info' });
await build({ entryPoints: ['web/src/accueil.ts'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/accueil.js' });

// La scène du voyage et sa bibliothèque 3D : un fichier à part, demandé par cette page seulement.
await build({ entryPoints: ['web/src/voyage/scene.ts'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/voyage.js', logLevel: 'info' });

// Les grands titres de la page de présentation prennent leur mesure ici, comme dans l'app web.
const insta = INSTAGRAM ? `<a href="${instagramUrl(INSTAGRAM)}" target="_blank" rel="noopener">Instagram</a>` : '';
const home = readFileSync('dist/index.html', 'utf8').replace('<a href="mailto:', `${insta}<a href="mailto:`).replaceAll('&nbsp;', '\u00a0');
const sized = (page) => page.replace(/<(h[123])( class="[^"]*")?>([^<]+)</g, (_, tag, cls = '', text) => { const { word, shrink } = measure(text); return `<${tag}${cls} style="--mot:${word.toFixed(2)};--serre:${shrink.toFixed(2)}">${text}<`; });
writeFileSync('dist/index.html', sized(home));

// La même page en anglais, à l'adresse /en/. Un texte sans traduction arrête la construction.
const english = (text) => { if (!/[a-zà-ÿ]{2}/i.test(text) || text.startsWith('Bouteille Ocean') && text.length < 16) return text; if (!EN[text]) throw new Error(`Accueil sans traduction : ${text}`); return EN[text]; };
const [head, body] = home.split('<body');
mkdirSync('dist/en');
writeFileSync('dist/en/index.html', sized([
  head.replace('lang="fr"', 'lang="en"').replace(/<title>([^<]+)/, (_, t) => `<title>${english(t)}`).replace(/(name="description"|og:description") content="([^"]+)"/g, (_, k, t) => `${k} content="${english(t)}"`),
  body.replace('<a href="/en/?presentation" lang="en" data-langue="en">English</a>', '<a href="/?presentation" lang="fr" data-langue="fr">@@</a>').replace(/>([^<>]*[a-zà-ÿ][^<>]*)</gi, (_, t) => `>${english(t)}<`).replace('@@', 'Français').replace('class="marque" href="/"', 'class="marque" href="/en/"'),
].join('<body')));

// Aperçu montré par les messageries quand un lien est partagé. Le même pour toutes les bouteilles : rien de leur contenu ne sort ici.
const app = readFileSync('dist/app.html', 'utf8');
const card = (title, text, image) => `<meta property="og:type" content="website"><meta property="og:site_name" content="Bouteille Ocean"><meta property="og:locale" content="fr_FR">
  <meta property="og:title" content="${title}"><meta property="og:description" content="${text}">
  <meta property="og:image" content="https://bouteilleocean.com/images/${image}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">`;
for (const [file, title, text, image, more] of [
  ['app', 'Bouteille Ocean', 'Écris ici. On te lira là-bas.', 'partage', ''],
  ['partage-lettre', 'Une bouteille pour toi', 'Quelqu\'un t\'a envoyé un message dans une bouteille. Ouvre-la.', 'partage-lettre', '\n  <meta name="robots" content="noindex">'],
  ['partage-invitation', 'Une invitation à bord', 'Quelqu\'un t\'invite sur Bouteille Ocean. Ouvre ce lien pour créer ton compte.', 'partage', '\n  <meta name="robots" content="noindex">'],
  ['partage-trace', 'Un trajet en mer', 'Quelqu\'un te montre la route de son bateau.', 'partage', '\n  <meta name="robots" content="noindex">'],
  ['partage-voyage', 'Le voyage', 'La route du bateau, au ras de l\'eau, et les bouteilles jetées en chemin.', 'partage', ''],
  ['partage-carte', 'Une bouteille à trouver', 'Un message est caché quelque part. Va sur place pour le lire en entier.', 'partage', ''],
]) writeFileSync(`dist/${file}.html`, app.replace('</head>', `  ${card(title, text, image)}${more}\n</head>`));

// La version du cache hors ligne change dès qu'un fichier du site change.
const hash = createHash('sha256');
for (const f of ['app.js', 'accueil.js', 'entree.js', 'en/index.html', 'style.css', 'cotes.txt', 'pays.txt', 'index.html', 'app.html', 'manifest.webmanifest', 'icone.svg', ...['polices', 'images', 'monde'].flatMap((d) => readdirSync(`dist/${d}`).map((f) => `${d}/${f}`))]) hash.update(readFileSync(`dist/${f}`));
const sw = readFileSync('web/src/sw.js', 'utf8');
writeFileSync('dist/sw.js', sw.replace('ocean-VERSION', `ocean-${hash.update(sw).digest('hex').slice(0, 12)}`));
