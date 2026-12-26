import assert from 'node:assert/strict';
import test from 'node:test';
import { pointsOf, unrolled } from '../core/trace.ts';

test('trace : la ligne de changement de date se passe sans traverser la carte', () => {
  const line = { estimated: false, points: [[-18, 179], [-18, -179.5], [-17, -178]] as [number, number][] };
  assert.deepEqual(unrolled(line), [{ lat: -18, lon: 179 }, { lat: -18, lon: 180.5 }, { lat: -17, lon: 182 }]);
  assert.deepEqual(unrolled({ estimated: false, points: [[0, -179], [0, 179]] }).map((p) => p.lon), [-179, -181]);
  assert.deepEqual(unrolled({ estimated: true, points: [] }), []);
  assert.deepEqual(pointsOf({ lines: [line], from: null, to: null })[1], { lat: -18, lon: -179.5 });
});
