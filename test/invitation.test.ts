import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteCode, inviteText } from '../core/invitation.ts';

test('code d\'invitation : saisi, collé en lien ou dans le message entier', () => {
  const i = { code: 'ABCD-2345', url: 'https://bouteilleocean.com/invitation/ABCD-2345', accounts: 0, max: 100 };
  assert.equal(inviteCode(' abcd 2345 '), 'abcd 2345');
  assert.equal(inviteCode(i.url), i.code);
  assert.equal(inviteCode(inviteText(i)), i.code);
  assert.equal(inviteCode(''), '');
});
