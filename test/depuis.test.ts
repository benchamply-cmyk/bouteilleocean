import assert from 'node:assert/strict';
import test from 'node:test';
import { countsAt, dotsAt, firstDay, steps, thin, type Depuis } from '../core/depuis.ts';

const d: Depuis = { points: [[1, 2, 100, 103], [3, 4, 102, 0]], days: [[100, 2, 0], [102, 1, 0], [103, 0, 2]] };

test('toutes les bouteilles : la carte se remplit jour après jour', () => {
  assert.equal(firstDay(d), 100);
  assert.deepEqual(dotsAt(d, 99), []);
  assert.deepEqual(dotsAt(d, 101).map((p) => [p.key, p.opened]), [['0', false]]);
  assert.deepEqual(dotsAt(d, 103).map((p) => [p.key, p.opened]), [['0', true], ['1', false]]);
  assert.deepEqual(countsAt(d, 102), { thrown: 3, opened: 0 });
  assert.deepEqual(countsAt(d, 999), { thrown: 3, opened: 2 });
});

test('relecture : du premier au dernier jour, sans dépasser le nombre d\'étapes', () => {
  assert.deepEqual(steps(5, 5), [5]);
  assert.deepEqual(steps(1, 4), [1, 2, 3, 4]);
  const long = steps(0, 1000);
  assert.equal(long.length, 60); assert.equal(long[0], 0); assert.equal(long[59], 1000);
});

test('des milliers de points : les voisins se confondent, aucun coin du monde ne se vide', () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ lat: (i % 100) / 1000, lon: Math.floor(i / 2500) * 90 + (i % 7) / 1000, key: String(i), opened: i === 0 }));
  const few = thin(many, 100);
  assert.ok(few.length <= 100 && few.some((p) => p.lon > 80) && few.some((p) => p.lon < 10) && few.some((p) => p.opened));
  assert.equal(thin(many.slice(0, 5), 100).length, 5);
});
