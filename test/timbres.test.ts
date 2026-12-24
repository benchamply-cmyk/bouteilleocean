import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bottlePinSvg, bottleSvg, foamSvg, openSeaSvg, scrollSvg, skySvg, swellSvg, THROW_MS, throwAt } from '../core/bouteille.ts';
import { motifOf, MOTIFS, pinSvg, postmarkSvg, stampSvg } from '../core/timbres.ts';

test('une bouteille garde toujours le même motif', () => {
  assert.equal(motifOf('essai-1'), motifOf('essai-1', ''));
  const seen = new Set(Array.from({ length: 200 }, (_, i) => motifOf(`bouteille-${i}`)));
  assert.equal(seen.size, MOTIFS.length);
});

test('le titre choisit le motif quand il nomme un lieu connu', () => {
  assert.equal(motifOf('a', 'Au pied du PHARE'), 'phare');
  assert.equal(motifOf('a', 'L\'île d\'en face'), 'ile');
  assert.equal(motifOf('a', 'Pontivy'), motifOf('a'));
});

test('la bouteille flotte seulement dans le timbre d\'une bouteille jetée', () => {
  for (const m of MOTIFS) {
    assert.ok(stampSvg(m, true).length > stampSvg(m).length + 300, m);
    for (const s of [stampSvg(m, true), pinSvg(m)]) assert.doesNotMatch(s, /NaN|undefined/);
  }
});

test('chaque timbre découpe sa scène avec son propre identifiant', () => {
  const id = (s: string) => /clipPath id="(\w+)"/.exec(s)![1];
  assert.notEqual(id(stampSvg('phare')), id(stampSvg('phare')));
});

test('les dessins de la bouteille et de la mer sont complets', () => {
  for (const s of [bottlePinSvg(), bottleSvg(), bottleSvg({ cork: false, full: false }), scrollSvg(), foamSvg(), openSeaSvg(390, 700), skySvg(390, 700), swellSvg(390, 700)]) assert.doesNotMatch(s, /NaN|undefined/);
});

test('la bouteille lancée ne saute pas et finit près de l\'horizon', () => {
  for (const [w, h] of [[320, 480], [390, 700], [1280, 800]]) {
    let last = throwAt(0, w, h);
    for (let t = 10; t <= THROW_MS; t += 10) {
      const p = throwAt(t, w, h);
      assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < h / 20 && Math.abs(p.turn - last.turn) < 12, `${w}x${h} à ${t} ms`);
      last = p;
    }
    assert.ok(last.x < w && last.y > h * 0.5 && last.y < h * 0.56);
  }
});

test('le cachet porte la date', () => assert.match(postmarkSvg('TROUVÉE', '2026-08-14T12:00:00', 'X'), /14\.08.*2026/));
