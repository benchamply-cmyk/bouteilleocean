import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { formatPos, googleMapsUrl, parseCoasts, parsePos, wrapLon } from '../core/geo.ts';

const rings = parseCoasts(readFileSync(new URL('../web/public/cotes.txt', import.meta.url), 'utf8'));

test('côtes du monde lisibles', () => {
  assert.ok(rings.length > 100);
  assert.ok(rings.every((r) => r.pts.length >= 3 && r.minLon >= -180.1 && r.maxLon <= 180.1 && r.minLat >= -90 && r.maxLat <= 90));
  assert.deepEqual([wrapLon(181), wrapLon(-181), wrapLon(10)], [-179, 179, 10]);
});

test('positions lues et écrites', () => {
  assert.deepEqual(parsePos('48.3846, -4.4952'), { lat: 48.3846, lon: -4.4952 });
  assert.equal(parsePos('95, 10'), null);
  assert.equal(parsePos('Brest'), null);
  assert.equal(formatPos({ lat: 48.3846, lon: -4.4952 }), '48,3846° N, 4,4952° O');
  assert.equal(googleMapsUrl({ lat: 1, lon: 2 }), 'https://www.google.com/maps/search/?api=1&query=1.0000,2.0000');
});
