import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { elementsATester, lienInvitation, sansLien } from '../mobile/testflight/elements.ts';

const lien = 'https://bottle-earth.com/invitation/ABCD-2345';
const liste = readFileSync(new URL('../mobile/testflight/a-tester.txt', import.meta.url), 'utf8');

test('éléments à tester : invitation en tête, reprise de version en version', () => {
  const texte = elementsATester(lien, liste);
  assert.ok(texte.split('\n')[0].endsWith(lien));
  assert.ok(texte.includes(liste.trim()));
  assert.equal(lienInvitation(['New version', null, texte, 'https://bouteilleocean.com/invitation/VIEUX-111']), lien);
  assert.equal(lienInvitation(['Crée ton compte ici : https://bouteilleocean.com/invitation/ABCD-2345\n']), lien, 'un lien d\'avant sort à la nouvelle adresse');
  assert.equal(lienInvitation(['New version', undefined]), null);
  assert.throws(() => elementsATester(lien, ' \n'));
  assert.throws(() => elementsATester(lien, 'a'.repeat(4000)));
});

test('éléments à tester : le vrai lien reste hors du dépôt et des journaux', () => {
  assert.equal(lienInvitation([liste]), null);
  assert.ok(!sansLien(`refusé : ${lien}`).includes('ABCD'));
});
