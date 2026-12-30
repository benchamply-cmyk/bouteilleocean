import assert from 'node:assert/strict';
import test from 'node:test';
import { closeUp, ease, flight, landing } from '../core/vol.ts';

const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} loin de ${b}`);

test('vol : part et arrive exactement aux deux vues, de loin comme sur place', () => {
  for (const [a, b] of [[{ x: 0.5, y: 0.4, w: 1 }, { x: 0.49, y: 0.35, w: 0.001 }], [{ x: 0.1, y: 0.1, w: 0.01 }, { x: 0.9, y: 0.6, w: 0.02 }], [{ x: 0.5, y: 0.5, w: 1 }, { x: 0.5, y: 0.5, w: 0.01 }]]) {
    const f = flight(a, b), s = f.at(0), e = f.at(1 - 1e-9);
    for (const k of ['x', 'y', 'w'] as const) { near(s[k], a[k]); near(e[k], b[k], 1e-5); }
    assert.deepEqual(f.at(1), b);
    assert.ok(f.length > 0);
  }
});
test('vol : du monde vers une bouteille, la vue ne fait que se resserrer ; entre deux endroits éloignés, elle prend de la hauteur', () => {
  const down = flight({ x: 0.5, y: 0.4, w: 1 }, { x: 0.49, y: 0.35, w: 0.001 }), w = Array.from({ length: 21 }, (_, i) => down.at(i / 20).w);
  w.forEach((v, i) => i && assert.ok(v < w[i - 1] * 1.001));
  assert.ok(flight({ x: 0.1, y: 0.1, w: 0.01 }, { x: 0.9, y: 0.1, w: 0.01 }).at(0.5).w > 0.3);
  assert.equal(ease(0), 0); assert.equal(ease(1), 1); assert.equal(ease(0.5), 0.5);
});
test('arrivée : la plus proche si la position est connue, sinon la dernière jetée', () => {
  const a = { id: 'a', lat: 10, lon: 10, thrown_at: '2026-01-01T00:00:00Z' }, b = { id: 'b', lat: -20, lon: 100, thrown_at: '2026-02-01T00:00:00Z' };
  assert.equal(landing([a, b], null), b);
  assert.equal(landing([a, b], { lat: 11, lon: 11 }), a);
  assert.equal(landing([], null), null);
});
test('vue 3D : descend sur la bouteille regardée, et laisse les autres vues en place', () => {
  const m = [{ lat: 10, lon: 10, radius: 0 }], zone = [{ lat: 10, lon: 10, radius: 10 }];
  assert.deepEqual(closeUp({ p: { lat: 10.1, lon: 10 }, km: 300 }, m), { p: { lat: 10, lon: 10 }, km: 3 });
  assert.equal(closeUp({ p: { lat: 10, lon: 10 }, km: 300 }, zone).km, 60);
  for (const s of [{ p: { lat: 10, lon: 10 }, km: 12000 }, { p: { lat: 14, lon: 10 }, km: 300 }, { p: { lat: 10, lon: 10 }, km: 1 }]) assert.equal(closeUp(s, m), s);
  const s = { p: { lat: 0, lon: 0 }, km: 100 };
  assert.equal(closeUp(s, []), s);
});
