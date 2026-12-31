// Construit les deux pages dessinées par l'app, dans mobile/assets : « Notre Carte » (carte.html) et le globe de l'accueil (globe.html). À relancer après un changement de web/src/map.ts, web/src/atlas.ts, web/src/terre.ts ou core/atlas.ts : npm run carte-app.
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';

/** Page complète. Les textes anglais du site n'y sont pas : la carte n'écrit que des noms de lieux. */
async function page(entry, style, body, first) {
  const { outputFiles } = await build({
    entryPoints: [`web/src/${entry}.ts`], bundle: true, minify: true, format: 'iife', target: ['safari16', 'chrome100'], write: false, charset: 'utf8',
    plugins: [{ name: 'sans-anglais', setup: (b) => b.onLoad({ filter: /core\/anglais\.ts$/ }, () => ({ contents: 'export const EN = {};' })) }],
  });
  // Rien ne sort et rien n'entre par le réseau : tout vient de l'app.
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; font-src blob: data:">
<style>${style}</style>
<body>${body}<script>window.BO_LANGUE='fr';${first}</script><script>${outputFiles[0].text.replaceAll('</script', '<\\/script').trim()}</script></body></html>\n`;
}
export const carteApp = () => page('carteapp', 'html,body{margin:0;height:100%;overflow:hidden;background:#0A3F5A;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}.carte{position:fixed;inset:0}.carte canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:0}.zoom{display:none}', '', '');
/** L'app remplace `{}` par l'image et les lettres, en base64. */
export const globeApp = () => page('terreapp', 'html,body{margin:0;height:100%;overflow:hidden;background:transparent}#globe,canvas{display:block;width:100%;height:100%}canvas{opacity:0;transition:opacity .6s}canvas.pret{opacity:1}.pause{display:none}', '<div id="globe"></div>', 'window.BO_FICHIERS={}');
if (import.meta.filename === process.argv[1]) { writeFileSync('mobile/assets/carte.html', await carteApp()); writeFileSync('mobile/assets/globe.html', await globeApp()); }
