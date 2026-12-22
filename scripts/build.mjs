// Construit le site statique dans dist/ : pages, styles, côtes et un seul fichier JavaScript.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stampSvg } from '../core/timbres.ts';

rmSync('dist', { recursive: true, force: true });
cpSync('web/public', 'dist', { recursive: true });
await build({ entryPoints: ['web/src/main.ts'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', logLevel: 'info' });

// Les timbres de la page de présentation : <!-- timbre:phare -->, ou <!-- timbre:phare+bouteille -->.
const home = readFileSync('dist/index.html', 'utf8');
writeFileSync('dist/index.html', home.replace(/<!-- timbre:(\w+)(\+bouteille)? -->/g, (_, motif, thrown) => `<div class="timbre">${stampSvg(motif, !!thrown)}</div>`));

// La version du cache hors ligne change dès qu'un fichier du site change.
const hash = createHash('sha256');
for (const f of ['app.js', 'style.css', 'cotes.txt', 'pays.txt', 'index.html', 'app.html', 'manifest.webmanifest', 'icone.svg', ...readdirSync('dist/polices').map((f) => `polices/${f}`)]) hash.update(readFileSync(`dist/${f}`));
const sw = readFileSync('web/src/sw.js', 'utf8');
writeFileSync('dist/sw.js', sw.replace('ocean-VERSION', `ocean-${hash.update(sw).digest('hex').slice(0, 12)}`));
