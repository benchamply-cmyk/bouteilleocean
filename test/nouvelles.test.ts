import assert from 'node:assert/strict';
import { test } from 'node:test';
import { news, newsText, seenNow } from '../core/nouvelles.ts';

const b = (id: string, found: number, words = 0, more = {}) => ({ id, found, words, visibility: 'publique' as const, opened_at: null, title: '', num: 3, ...more });

test('nouvelles : seulement ce qui a changé depuis la dernière visite', () => {
  const list = [b('a', 2, 1), b('b', 1)];
  assert.deepEqual(news(list, null), {}, 'appareil neuf : tout est vu');
  assert.deepEqual(news([b('a', 2, 2), b('b', 1), b('c', 1)], seenNow(list)), { a: 1, c: 1 });
  assert.deepEqual(news([b('a', 1)], seenNow(list)), {}, 'un mot retiré n\'est pas une nouvelle');
});
test('nouvelles : une bouteille privée compte quand son lien est lu', () => {
  const p = b('p', 0, 0, { visibility: 'privee', opened_at: '2026-12-24T10:00:00Z' });
  assert.deepEqual(news([p], {}), { p: 1 });
  assert.match(newsText(p), /avec son lien/);
});
test('nouvelles : une réponse à une bouteille privée compte à part de sa lecture', () => {
  const read = b('p', 0, 0, { visibility: 'privee', opened_at: '2026-12-24T10:00:00Z' }), answered = { ...read, words: 1 };
  assert.deepEqual(news([answered], seenNow([read])), { p: 1 });
  assert.match(newsText(answered), /reçu une réponse/);
});
