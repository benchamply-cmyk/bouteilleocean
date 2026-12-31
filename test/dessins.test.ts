import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
// @ts-expect-error script sans types
import { carteApp } from '../scripts/carte-app.mjs';

test('l\'app embarque la carte du site, à jour (sinon : npm run carte-app)', async () => {
  assert.equal(readFileSync('mobile/assets/carte.html', 'utf8'), await carteApp());
});
test('cette page n\'ouvre aucun accès au réseau', async () => {
  const page = await carteApp();
  assert.match(page, /default-src 'none'/);
  assert.doesNotMatch(/content="([^"]*)"><?/.exec(page.slice(page.indexOf('Content-Security-Policy')))![1], /https?:|connect-src|\*/);
});
