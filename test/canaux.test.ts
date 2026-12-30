import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { channelOf, channels, channelUrl, mapsUrl, SCHEMES } from '../core/canaux.ts';
import { bottleThing, letterThing, readContact } from '../core/partage.ts';

const letter = (to = '') => letterThing('Léa @lea.mer', 'https://x.fr/b/pour-lea-abc', readContact(to));
const found = (place: string) => bottleThing('https://x.fr', { id: 'abc', lat: 48.38451, lon: -4.49521, place });

test('un lien privé ne se propose pas à la publication', () => {
  for (const where of ['ordinateur', 'telephone', 'app'] as const) {
    assert.ok(!channels(letter(), where).includes('facebook'), where);
    assert.ok(channels(found('exacte'), where).includes('facebook'), where);
  }
});
test('l\'app ne montre que les apps installées ; e-mail et SMS restent', () => {
  assert.deepEqual(channels(found('exacte'), 'app', (c) => c === 'whatsapp'), ['whatsapp', 'sms', 'mail']);
  assert.ok(!channels(found('exacte'), 'telephone').includes('gmail'));
  assert.ok(!channels(found('exacte'), 'ordinateur').includes('sms'));
});
test('chaque app s\'ouvre sur un message prêt, à la bonne personne', () => {
  const tel = letter('+33612345678');
  assert.equal(channelOf(tel.to), 'sms');
  assert.match(tel.message, /^Léa, je .*https:\/\/x\.fr\/b\/pour-lea-abc$/);
  assert.ok(channelUrl('sms', tel, 'app').startsWith('sms:+33612345678?&body=L%C3%A9a'));
  assert.ok(channelUrl('whatsapp', tel, 'app').startsWith('https://wa.me/33612345678?text='));
  assert.ok(channelUrl('whatsapp', letter('0612345678'), 'app').startsWith('https://wa.me/?text='), 'sans indicatif, la personne se choisit dans WhatsApp');
  assert.ok(channelUrl('mail', letter('lea@exemple.fr'), 'app').startsWith('mailto:lea@exemple.fr?subject='));
  assert.ok(channelUrl('gmail', letter('lea@exemple.fr'), 'app').startsWith('googlegmail://co?to=lea@exemple.fr&'));
  assert.ok(channelUrl('gmail', letter(), 'ordinateur').startsWith('https://mail.google.com/mail/?tf=cm&to=&'));
  assert.equal(channelUrl('instagram', letter('@lea'), 'app'), 'https://www.instagram.com/lea/');
  assert.equal(channelUrl('facebook', found('exacte'), 'app'), 'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fx.fr%2Fcarte%2Fabc');
});
test('l\'endroit ne s\'ouvre dans une carte que si l\'auteur le montre exactement', () => {
  for (const place of ['quartier', 'region', '']) assert.equal(found(place).spot, undefined, place);
  assert.equal(letter().spot, undefined);
  assert.match(mapsUrl('plans', found('exacte').spot!), /coordinate=48\.3845,-4\.4952&/);
  assert.ok(!found('exacte').message.includes('48.'), 'le message ne donne pas la position');
});
test('les apps cherchées sont déclarées pour l\'iPhone et Android', () => {
  const app = JSON.parse(readFileSync('mobile/app.json', 'utf8'));
  assert.deepEqual([...app.expo.ios.infoPlist.LSApplicationQueriesSchemes].sort(), Object.values(SCHEMES).map((s) => s.replace('://', '')).sort());
});
