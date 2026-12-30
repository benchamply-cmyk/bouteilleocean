import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SITE_URL } from '../core/liens.ts';
import { codeOf, letterText, letterUrl, mention, readContact, readTrophy, slug, trophyOf, trophyPath, trophyText, wayOf, wayUrl } from '../core/partage.ts';

const CODE = 'abcdefgh2345', OLD = 'Ab_-cdefghijklmnopqrst-abcdefghi';

test('les mots du lien sont lisibles, et le lien entre dans les apps 11 et 12', () => {
  assert.equal(slug('Joyeux Noël, Mamie !'), 'joyeux-noel-mamie');
  assert.equal(slug('Cœur 🌊 brisé'), 'coeur-brise');
  for (const words of ['a', 'Léa', 'Joyeux Noël, Mamie !', 'x'.repeat(200), 'mot '.repeat(40)]) {
    const url = letterUrl('https://x.fr', `pour-lea-${CODE}`, words);
    assert.match(url, /^https:\/\/x\.fr\/b\/[a-z0-9-]{20,64}$/, words);
    assert.ok(url.endsWith(`-${CODE}`));
  }
  assert.equal(letterUrl('', `pour-lea-${CODE}`, '🌊'), `/b/pour-lea-${CODE}`);
});

test('un lien d\'avant ne change pas', () => {
  assert.equal(OLD.length, 32);
  assert.equal(codeOf(OLD), null);
  assert.equal(letterUrl('', OLD, 'Joyeux Noël'), `/b/${OLD}`);
});

test('un contact est reconnu, un autre texte non', () => {
  assert.deepEqual(readContact(' lea@exemple.fr '), { kind: 'mail', value: 'lea@exemple.fr' });
  assert.deepEqual(readContact('0033 6 12-34.56 78'), { kind: 'tel', value: '+33612345678' });
  assert.deepEqual(readContact('@Lea.mer'), { kind: 'instagram', value: 'lea.mer' });
  assert.deepEqual(readContact('https://www.instagram.com/lea.mer/?hl=fr'), { kind: 'instagram', value: 'lea.mer' });
  for (const t of ['', 'Léa', '12', 'a@b', 'a@b.fr?bcc=c@d.fr', 'javascript:alert(1)']) assert.equal(readContact(t), null, t);
});

test('chaque moyen ouvre un message prêt', () => {
  const tel = readContact('+33612345678'), text = 'Ça & là ?';
  assert.equal(wayOf(tel), 'sms');
  assert.equal(wayUrl('sms', tel, text, ''), 'sms:+33612345678?&body=%C3%87a%20%26%20l%C3%A0%20%3F');
  assert.ok(wayUrl('whatsapp', tel, text, '').startsWith('https://wa.me/33612345678?text='));
  assert.ok(wayUrl('whatsapp', readContact('0612345678'), text, '').startsWith('https://wa.me/?text='), 'sans indicatif, la personne se choisit dans WhatsApp');
  assert.ok(wayUrl('mail', readContact('lea@exemple.fr'), text, 'S').startsWith('mailto:lea@exemple.fr?subject=S&body='));
  assert.equal(wayUrl('instagram', readContact('@lea'), text, ''), 'https://www.instagram.com/lea/');
  assert.match(letterText('Léa @lea.mer', 'https://x.fr/b/y'), /^Léa, je/);
});

test('la mention ne s\'écrit qu\'une fois', () => {
  assert.equal(mention('Léa', 'lea.mer'), 'Léa @lea.mer');
  assert.equal(mention(mention('Léa', 'lea.mer'), 'lea.mer'), 'Léa @lea.mer');
  assert.equal(mention('', 'lea.mer'), '@lea.mer');
});

test('une trouvaille ne dit que ce que la carte montre', () => {
  const t = trophyOf({ id: 'abc', title: 'Devant le phare', from: 'Ben', city: 'Brest', once: false }, false, '2026-12-30T10:00:00Z');
  assert.equal(t.url, `${SITE_URL}/carte/abc`);
  assert.deepEqual(readTrophy(trophyPath(t).split('/trouvaille')[1]!), t);
  assert.equal(trophyOf({ id: 'abc', title: '', from: '', once: true }, false, t.date).url, `${SITE_URL}/carte`);
  const letter = trophyOf(null, true, t.date);
  assert.deepEqual([letter.title, letter.from, letter.city, letter.url], ['', '', '', SITE_URL]);
  assert.ok(!trophyText(letter).includes('/b/'));
});

test('une adresse de trouvaille trafiquée ne mène pas ailleurs', () => {
  const bad = (o: object) => readTrophy(`#${encodeURIComponent(JSON.stringify(o))}`);
  assert.equal(readTrophy('#n\'importe'), null);
  assert.equal(readTrophy('#null'), null);
  assert.equal(bad({ letter: true, date: 'x' }), null);
  assert.equal(bad({ letter: false, date: '2026-12-30', url: `${SITE_URL}.pirate.fr/` })?.url, SITE_URL);
});
