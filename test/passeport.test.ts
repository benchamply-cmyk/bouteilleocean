import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { atSea, countryAt, parseCountries, passport } from '../core/passeport.ts';

const countries = parseCountries(readFileSync(new URL('../web/public/pays.txt', import.meta.url), 'utf8'));
const p = (lat: number, lon: number) => ({ lat, lon });

test('pays : intérieur, côte, enclave, petit État, pleine mer', () => {
  const cases: [number, number, string | null][] = [
    [48.85, 2.35, 'FR'], [48.39, -4.49, 'FR'], [43.29, 5.36, 'FR'], [28.12, -15.43, 'ES'], [14.6, -61.07, 'FR'], [40.7, -74.02, 'US'],
    [-29.6, 28.2, 'LS'], [43.735, 7.42, 'MC'], [-18.14, 178.44, 'FJ'], [-33.86, 151.21, 'AU'], [45, -20, null], [48.1, -7, null],
  ];
  for (const [lat, lon, code] of cases) assert.equal(countryAt(countries, p(lat, lon)), code, `${lat}, ${lon}`);
});

test('passeport : distance, pays et badges', () => {
  const none = passport([], countries);
  assert.deepEqual([none.km, none.codes.length, none.badges.some((b) => b.done)], [0, 0, false]);
  const r = passport([p(48.85, 2.35), p(51.5, -0.12), p(40.42, -3.7), p(45, -20)], countries);
  assert.deepEqual(r.codes, ['FR', 'GB', 'ES']);
  assert.ok(r.km > 2900 && r.km < 3300, String(r.km));
  assert.deepEqual(r.badges.filter((b) => b.done).map((b) => b.name), ['Première trouvaille', 'Passe-frontière', 'Grand voyage', 'Loin des côtes']);
});

test('mer : au large et près des côtes, pas à terre', () => {
  for (const [lat, lon, sea] of [[48.85, 2.35, false], [45, -20, true], [48.3, -5.3, true], [43, 5.3, true], [46.5, 2.5, false]] as [number, number, boolean][]) assert.equal(atSea(countries, p(lat, lon)), sea, `${lat}, ${lon}`);
  assert.equal(atSea([], p(45, -20)), false, 'contours pas encore chargés : aucun rappel');
});
