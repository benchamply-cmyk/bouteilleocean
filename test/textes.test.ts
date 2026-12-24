import assert from 'node:assert/strict';
import test from 'node:test';
import { DOCS, MOTIFS, motifLabel, partsFor } from '../core/textes.ts';

test('chaque texte est complet pour le site et pour l\'app, sans marque de tri', () => {
  for (const doc of Object.values(DOCS)) for (const where of ['site', 'app'] as const) {
    const parts = partsFor(doc, where);
    assert.ok(parts.length > 3 && parts.every((p) => p.title && p.items.length));
    assert.ok(!parts.some((p) => p.items.some((t) => /^(site|app):/.test(t))));
  }
  const google = (w: 'site' | 'app') => JSON.stringify(partsFor(DOCS.confidentialite, w));
  assert.ok(google('app').includes('Apple Plans') && !google('site').includes('Apple Plans'));
});

test('motif inconnu : « Autre raison »', () => {
  assert.equal(motifLabel(''), 'Autre raison');
  assert.equal(motifLabel(MOTIFS[0].id), MOTIFS[0].label);
});
