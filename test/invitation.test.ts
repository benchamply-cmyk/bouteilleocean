import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteCode, inviteText, sixDigits } from '../core/invitation.ts';

test('code d\'invitation : saisi, collé en lien ou dans le message entier', () => {
  const i = { code: 'ABCD-2345', url: 'https://bouteilleocean.com/invitation/ABCD-2345', accounts: 0, max: 100 };
  assert.equal(inviteCode(' abcd 2345 '), 'abcd 2345');
  assert.equal(inviteCode(i.url), i.code);
  assert.equal(inviteCode(inviteText(i)), i.code);
  assert.equal(inviteCode(''), '');
});

test('code à 6 chiffres : tapé, espacé, ou collé avec le texte de l\'e-mail', () => {
  assert.equal(sixDigits('123456'), '123456');
  assert.equal(sixDigits('123 456'), '123456');
  assert.equal(sixDigits('Ton code de connexion : 012345\n\nIl est valable 30 minutes.'), '012345');
  assert.equal(sixDigits('12345'), '');
  assert.equal(sixDigits('1234567'), '');
});
