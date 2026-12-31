import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { EN } from '../core/anglais.ts';

const lire = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
/** Adresses, identifiants et noms de code : jamais lus par une personne, ils gardent l'ancien nom. */
const cache = (t: string): string => t.replace(/com\.bouteilleocean\.app|com\.bottleearth\.app|bouteilleocean\.com|"(slug|scheme)": "[^"]*"/g, '');
/** Anciens noms et mauvaises écritures. */
const FAUX = /Bouteille Ocean|Sea ?Capsule|\bcapsules?\b|Earth[ -]Bottles?|Bottles Earth|BottleEarth/i;

test('la marque s\'écrit Bottle Earth, et plus aucun texte montré ne porte un ancien nom', () => {
  const textes: [string, string][] = Object.entries(EN).map(([fr, en]) => [fr, `${fr}\n${en}`]);
  for (const f of ['web/public/index.html', 'web/public/app.html', 'web/public/manifest.webmanifest', 'mobile/app.json', 'mobile/langues/en.json', 'mobile/store/fiche.json', 'mobile/testflight/a-tester.txt']) textes.push([f, cache(lire(f)).replace(/(class|src|href|id)="[^"]*"/g, '')]);
  for (const [ou, t] of textes) {
    assert.doesNotMatch(t, FAUX, ou);
  }
  for (const f of readdirSync(new URL('../server/lib', import.meta.url)).filter((n) => n.endsWith('.php'))) assert.doesNotMatch(lire(`server/lib/${f}`), FAUX, f);
});

test('ancien domaine : l\'app installée y garde son serveur, ses pages et ses liens', () => {
  const regles = [...lire('netlify.toml').matchAll(/from = "https:\/\/bouteilleocean\.com(\/[^"]*)"/g)].map((m) => m[1]!);
  assert.ok(regles.includes('/') && regles.includes('/b/*'));
  for (const garde of ['/*', '/api', '/globe', '/trouvaille', '/.well-known', '/images', '/polices', '/monde', '/app', '/style', '/sw']) assert.ok(!regles.some((r) => r === garde || garde !== '/*' && r.startsWith(garde)), garde);
});
