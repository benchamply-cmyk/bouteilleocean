import assert from 'node:assert/strict';
import test from 'node:test';
import { cutAt, cutOf, PREVIEW_MAX, rewrite, step, touch, words } from '../core/apercu.ts';
import { etapeOf } from '../core/etape.ts';

const body = 'Assieds-toi ici. Regarde le phare. Puis lis.';
const d = (preview = '', shown: ('title' | 'from' | 'body')[] = ['title'], text = body) => ({ body: text, preview, shown });

test('la coupe se retrouve dans un brouillon', () => {
  assert.equal(cutOf(d()), 0);
  assert.equal(cutOf(d('Assieds-toi ici.')), 16);
  assert.equal(cutOf(d('Ici.', ['title'], '\n Ici. Là.')), 6);
  assert.equal(cutOf(d('', ['body'])), body.length);
  assert.equal(cutOf(d('Un secret près du port')), null);
});

test('couper garde un aperçu qui tient, et ne montre tout que si c\'est demandé', () => {
  assert.deepEqual(cutAt(d(), 17), { preview: 'Assieds-toi ici.', shown: ['title'] });
  assert.deepEqual(cutAt(d('', ['title', 'body']), 0), { preview: '', shown: ['title'] });
  assert.deepEqual(cutAt(d(), body.length), { preview: '', shown: ['title', 'body'] });
  const long = 'mot '.repeat(200), cut = cutAt(d('', [], long), 600);
  assert.ok(cut.preview.length <= PREVIEW_MAX && cut.preview.endsWith('mot') && long.startsWith(cut.preview));
  assert.equal(cutAt(d('', [], 'a'.repeat(400) + ' b'), 400).preview.length, PREVIEW_MAX);
  assert.deepEqual(cutAt(d('', [], ''), 0), { preview: '', shown: [] });
});

test('réécrire le message déplace la coupe avec lui', () => {
  const seen = d('Assieds-toi ici.');
  assert.deepEqual(rewrite(seen, `${body} Fin.`), { body: `${body} Fin.` });
  assert.equal(rewrite(seen, body.replace('ici', 'juste ici')).preview, 'Assieds-toi juste ici.');
  assert.equal(rewrite(seen, '').preview, '');
  // Un aperçu écrit à part, ou rien de montré : seul le message change.
  assert.deepEqual([rewrite(d('Autre chose'), 'x'), rewrite(d(), 'x')], [{ body: 'x' }, { body: 'x' }]);
});

test('toucher un mot, ou avancer d\'une phrase', () => {
  const w = words(body);
  assert.equal(w.map((x) => x.text).join(''), body);
  const shown = cutAt(d(), touch(0, w[1]));
  assert.equal(shown.preview, 'Assieds-toi ici.');
  assert.equal(cutAt(d(), touch(16, w[1])).preview, 'Assieds-toi');
  assert.equal(cutAt(d(), step(body, 0, true)).preview, 'Assieds-toi ici.');
  assert.equal(cutAt(d(), step(body, 16, true)).preview, 'Assieds-toi ici. Regarde le phare.');
  assert.equal(cutAt(d(), step(body, 34, false)).preview, 'Assieds-toi ici.');
  assert.deepEqual([step(body, 16, false), step('sans point', 0, true), step('sans point', 10, false)], [0, 10, 0]);
});

test('un seul bouton principal, selon la distance', () => {
  const exact = { place: 'exacte' as const, reach: 100 }, zone = { place: 'quartier' as const, reach: 100 };
  assert.deepEqual([etapeOf(exact, 2100).at, etapeOf(exact, 340), etapeOf(exact, 100).at, etapeOf(exact, 160, 80).at], ['loin', { at: 'pres', left: 240 }, 'place', 'place']);
  assert.deepEqual([etapeOf(zone, 850).at, etapeOf(zone, 1200)], ['place', { at: 'pres', left: 300 }]);
});
