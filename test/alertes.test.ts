import assert from 'node:assert/strict';
import test from 'node:test';
import { ALERT_M, alertRadius, alertText, HERE, planZones } from '../core/alertes.ts';
import { distanceKm } from '../core/geo.ts';
import type { PublicBottle } from '../core/types.ts';

const NOW = Date.parse('2027-01-10T12:00:00Z'), me = { lat: 0, lon: 0 };
const b = (id: string, lat: number, more: Partial<PublicBottle> = {}): PublicBottle => ({
  id, lat, lon: 0, num: 1, title: '', from: '', preview: '', body: '', found: 0, once: false, expires_at: null, hints: 0, contents: {},
  place: 'exacte', thrown_at: '2027-01-01T00:00:00Z', arrives_at: '2027-01-01T00:00:00Z', ...more });
const ids = (list: PublicBottle[], skip: string[] = []) => planZones(list, me, new Set(skip), NOW).map((z) => z.id);

test('seules les bouteilles ouvrables et pas encore vues sont surveillées, la plus proche d\'abord', () => {
  assert.deepEqual(ids([b('loin', 0.5), b('pres', 0.01), b('vue', 0.01), b('future', 0.01, { arrives_at: '2027-02-01T00:00:00Z' }),
    b('finie', 0.01, { expires_at: '2027-01-05T00:00:00Z' }), b('prise', 0.01, { once: true, found: 1 }), b('unique', 0.02, { once: true })], ['vue']), ['pres', 'unique', 'loin', HERE]);
});

test('vingt zones au plus, et aucune bouteille oubliée n\'est atteinte avant un nouveau choix', () => {
  const all = Array.from({ length: 60 }, (_, i) => b(`b${i}`, 0.005 * (60 - i)));
  const zones = planZones(all, me, new Set(), NOW), here = zones.at(-1)!;
  assert.equal(zones.length, 20);
  assert.equal(here.id, HERE);
  for (const x of all) if (!zones.some((z) => z.id === x.id)) assert.ok(distanceKm(me, x) * 1000 - ALERT_M >= here.radius - 1);
});

test('une position approximative élargit la zone et change le texte', () => {
  const x = b('a', 0.01, { place: 'region', title: 'Le phare', preview: 'Face au large' });
  assert.equal(planZones([x], me, new Set(), NOW)[0].radius, 8300);
  assert.deepEqual(alertText(x), { title: 'Une bouteille se cache dans le coin', body: 'Le phare. Face au large' });
  assert.match(alertText(b('a', 0)).title, /300 m/);
});

test('une bouteille qui s\'ouvre de loin prévient avant', () => {
  assert.deepEqual([alertRadius(b('a', 0)), alertRadius(b('a', 0, { reach: 100 })), alertRadius(b('a', 0, { reach: 1000 })), alertRadius(b('a', 0, { reach: 10_000, place: 'quartier' }))], [300, 300, 1200, 11_000]);
  assert.match(alertText(b('a', 0, { reach: 10_000 })).title, /10,2 km/);
});
