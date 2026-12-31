import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ALL_TIPS, tipRank, TIPS } from '../core/bulles.ts';
// @ts-expect-error script sans types
import { carteApp, globeApp } from '../scripts/carte-app.mjs';

test('l\'app embarque la carte et le globe du site, à jour (sinon : npm run carte-app)', async () => {
  assert.equal(readFileSync('mobile/assets/carte.html', 'utf8'), await carteApp());
  assert.equal(readFileSync('mobile/assets/globe.html', 'utf8'), await globeApp());
});
test('ces pages n\'ouvrent aucun accès au réseau', async () => {
  for (const page of [await carteApp(), await globeApp()]) {
    assert.match(page, /default-src 'none'/);
    assert.doesNotMatch(/content="([^"]*)"><?/.exec(page.slice(page.indexOf('Content-Security-Policy')))![1], /https?:|connect-src|\*/);
  }
});
test('les bulles de guidage : six, courtes, comptées dans l\'ordre où on les découvre', () => {
  assert.equal(ALL_TIPS.length, 6);
  for (const k of ALL_TIPS) assert.ok(TIPS[k][1].length <= 60, k);
  assert.equal(tipRank('carte', []), 1);
  assert.equal(tipRank('carnet', ['carte', 'message']), 3);
  assert.equal(tipRank('carte', ['carte']), 1);
});
