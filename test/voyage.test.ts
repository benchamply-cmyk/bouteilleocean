import assert from 'node:assert/strict';
import test from 'node:test';
import { course, dayOf, marine, milesAt, stopAt, timeAt, type Trip } from '../core/voyage.ts';

const D = 86400, T0 = 1_800_000_000;
// Route inventée, vers l'ouest le long de l'équateur : un degré vaut 60 milles.
const trip: Trip = {
  name: 'Camille', delay: 3, start: T0, over: false, from: null, to: null, last: { lat: 0, lon: -34, at: T0 + 6 * D },
  lines: [{ estimated: true, points: [[0, -31], [0, -34]], times: [T0 + 2 * D, T0 + 6 * D] }, { estimated: false, points: [[0, -30], [0, -30.001], [0, -31]], times: [T0, T0 + D, T0 + 2 * D] }],
  stops: [{ lat: 0, lon: -30, from: T0, to: T0 + D, name: 'Départ' }, { lat: 0, lon: -34, from: T0 + 6 * D, to: T0 + 6 * D, name: 'Arrivée' }], bottles: [],
};

test('route remise dans l\'ordre, en milles', () => {
  const c = course(trip);
  assert.deepEqual(c.points.map((p) => p.lon), [-30, -31, -31, -34].filter((x, i, a) => x !== a[i - 1]));
  assert.ok(Math.abs(c.total - 240) < 1);
  assert.ok(Math.abs(milesAt(c, T0 + 4 * D) - 150) < 1 && Math.abs(timeAt(c, 150) - (T0 + 4 * D)) < 600);
});

test('escale, large, puis escale suivante', () => {
  const c = course(trip), names = [0, 60, 150, c.total].map((m) => stopAt(trip, c, m)).map(({ stop, sea }) => (sea ? 'mer' : stop!.name));
  assert.deepEqual(names, ['Départ', 'mer', 'mer', 'Arrivée']);
});

test('jour du voyage, et route vide ou d\'un seul point', () => {
  assert.deepEqual([dayOf(T0, T0), dayOf(T0, T0 + D - 1), dayOf(T0, T0 + D), dayOf(T0, T0 - 5)], [1, 1, 2, 1]);
  const none = course({ lines: [], from: null, to: null });
  assert.deepEqual([none.total, milesAt(none, 1), timeAt(none, 1)], [0, 0, 0]);
  assert.equal(course({ lines: [], from: null, to: null, last: { lat: 1, lon: 2, at: 3 } }).points.length, 1);
});

test('position en degrés et minutes', () => {
  assert.equal(marine({ lat: 32.791, lon: -16.999 }), '32°\u00a047′\u00a0N, 17°\u00a000′\u00a0O');
});
