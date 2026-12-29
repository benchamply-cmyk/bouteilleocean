import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { circlePoints, clipRing, distanceKm, formatPos, googleDirectionsUrl, googleMapsUrl, parseCoasts, parsePos, plusCode, read3d, view3d, wrapLon } from '../core/geo.ts';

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

test('vue 3D : une adresse que le site relit', () => {
  assert.equal(view3d({ lat: 48.3846, lon: -4.4952 }, 1.234), '/carte#3d=48.385,-4.495,1.2');
  assert.deepEqual(read3d('#3d=48.385,-4.495,1.2'), { p: { lat: 48.385, lon: -4.495 }, km: 1.2 });
  assert.deepEqual(read3d(view3d({ lat: 0, lon: 0 }, 99_999).slice(6)), { p: { lat: 0, lon: 0 }, km: 20_000 });
  for (const x of ['', '#3d=95,0,1', '#3d=1,2', '#3d=1,2,0', '#3d=a,b,c']) assert.equal(read3d(x), null);
});

test('code plus et itinéraire', () => {
  assert.equal(plusCode({ lat: 43.5348, lon: 5.4469 }), '8FM7GCMW+WQ');
  // Exemples publiés avec l'algorithme de Google.
  assert.equal(plusCode({ lat: 47.365590, lon: 8.524997 }), '8FVC9G8F+6X');
  assert.equal(plusCode({ lat: -41.2730625, lon: 174.7859375 }), '4VCPPQGP+Q9');
  assert.equal(plusCode({ lat: 90, lon: 1 }), 'CFX3X2X2+X2');
  assert.equal(googleDirectionsUrl({ lat: 1, lon: 2 }), 'https://www.google.com/maps/dir/?api=1&destination=1.0000,2.0000');
});

test('cercle au sol, au bon rayon partout', () => {
  for (const c of [{ lat: 48.4, lon: -4.5 }, { lat: -17, lon: 179.99 }, { lat: 78, lon: 15 }]) {
    const pts = circlePoints(c, 8);
    assert.equal(pts.length, 48);
    for (const p of pts) { assert.ok(Math.abs(distanceKm(c, p) - 8) < 0.02); assert.ok(Math.abs(p.lon) <= 180); }
  }
});

test('côtes : seule la partie visible est dessinée, sans détail inutile', () => {
  const box = { minLon: -5.5, maxLon: -3.5, minLat: 47.5, maxLat: 49 };
  const near = rings.map((r) => clipRing(r, box, 0.005)).filter((p) => p.length);
  assert.ok(near.length > 0, 'la Bretagne est visible');
  for (const [lon, lat] of near.flat()) assert.ok(lon >= box.minLon && lon <= box.maxLon && lat >= box.minLat && lat <= box.maxLat);
  assert.deepEqual(rings.map((r) => clipRing(r, { minLon: -40, maxLon: -39, minLat: 40, maxLat: 41 }, 0.01)).filter((p) => p.length), []);
  const world = rings.map((r) => clipRing(r, { minLon: -180, maxLon: 180, minLat: -90, maxLat: 90 }, 0.4)).flat();
  assert.ok(world.length < 11000, `${world.length} points pour le monde entier`);
  // Au milieu des terres, le cadre entier est de la terre.
  assert.deepEqual(rings.map((r) => clipRing(r, { minLon: 2, maxLon: 3, minLat: 46, maxLat: 47 }, 0)).filter((p) => p.length).map((p) => p.length), [4]);
});
