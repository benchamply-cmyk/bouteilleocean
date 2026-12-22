// Construit le site statique dans dist/ : pages, styles, côtes et un seul fichier JavaScript.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
cpSync('web/public', 'dist', { recursive: true });
await build({ entryPoints: ['web/src/main.ts'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', logLevel: 'info' });

// La version du cache hors ligne change dès qu'un fichier du site change.
const hash = createHash('sha256');
for (const f of ['app.js', 'style.css', 'cotes.txt', 'pays.txt', 'index.html', 'app.html', 'manifest.webmanifest', 'icone.svg']) hash.update(readFileSync(`dist/${f}`));
const sw = readFileSync('web/src/sw.js', 'utf8');
writeFileSync('dist/sw.js', sw.replace('ocean-VERSION', `ocean-${hash.update(sw).digest('hex').slice(0, 12)}`));
