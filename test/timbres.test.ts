import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bottlePinSvg, motifOf, MOTIFS, pinSvg, postmarkSvg, stampSvg } from '../core/timbres.ts';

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

test('la bouteille à poser est un dessin complet', () => assert.doesNotMatch(bottlePinSvg(), /NaN|undefined/));

test('le cachet porte la date', () => assert.match(postmarkSvg('TROUVÉE', '2026-08-14T12:00:00', 'X'), /14\.08.*2026/));
