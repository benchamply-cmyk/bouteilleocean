import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeLine, duration, guidanceUrl, onFoot } from '../core/itineraire.ts';

test('tracé de Google relu (exemple de sa documentation)', () => {
  assert.deepEqual(decodeLine('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [{ lat: 38.5, lon: -120.2 }, { lat: 40.7, lon: -120.95 }, { lat: 43.252, lon: -126.453 }]);
  assert.deepEqual(decodeLine(''), []);
});
test('durée, moyen de transport et guidage', () => {
  assert.deepEqual([duration(20), duration(2460), duration(3900)], ['1 min', '41 min', '1 h 05']);
  assert.ok(onFoot({ lat: 48, lon: -4 }, { lat: 48.02, lon: -4 }) && !onFoot({ lat: 48, lon: -4 }, { lat: 48.1, lon: -4 }));
  assert.match(guidanceUrl({ lat: 1, lon: 2 }, true), /destination=1\.0000,2\.0000&travelmode=walking&dir_action=navigate$/);
});
