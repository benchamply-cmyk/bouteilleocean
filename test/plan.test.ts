import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceKm } from '../core/geo.ts';
import { addStep, fit, inside, labels, layers, lengthKm, local, nearby, trailPath, type PlanData, type Trail } from '../core/plan.ts';

const o = { lat: 47.4735, lon: -3.0967 }, at = (north: number, east = 0) => ({ lat: o.lat + north / 110574, lon: o.lon + east / (111320 * Math.cos((o.lat * Math.PI) / 180)) });
const plan: PlanData = { ...o, r: 1000, water: [[[0, 0, 10, 0, 0, 10, -10, -10]]], sand: [], green: [], streams: [], roads: [{ c: 2, d: [[-5, 1, 10, 2]] }], buildings: [], names: [{ t: 'Port', x: 0, y: 0, k: 1 }, { t: 'Quai', x: 5, y: 3, k: 4 }, { t: 'Rue du Phare', x: 0, y: 80, k: 4 }] };

test('position sur la carte : est à droite, nord en haut, au mètre près', () => {
  const p = local(o, at(100, 50));
  assert.ok(Math.abs(p.x - 50) < 0.5 && Math.abs(p.y + 100) < 0.5);
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - distanceKm(o, at(100, 50)) * 1000) < 1);
  // De part et d'autre du 180e méridien, deux points voisins le restent.
  assert.ok(Math.abs(local({ lat: 0, lon: 179.999 }, { lat: 0, lon: -179.999 }).x) < 300);
});

test('le tracé garde un point utile, ni immobile ni trop vague', () => {
  let t: Trail = [];
  t = addStep(t, { ...at(0), accuracy: 5 });
  assert.equal(addStep(t, { ...at(2), accuracy: 5 }), t);
  assert.equal(addStep(t, { ...at(50), accuracy: 200 }), t);
  t = addStep(t, { ...at(50), accuracy: 5 });
  assert.equal(t.length, 2);
  assert.ok(Math.abs(lengthKm(t) - 0.05) < 0.002);
  for (let i = 2; i < 5000; i++) t = addStep(t, { ...at(i * 50), accuracy: 5 });
  assert.ok(t.length <= 2000 && t[0][0] === Number(o.lat.toFixed(5)));
});

test('l\'auteur ne voit que les environs, pas le départ', () => {
  const t: Trail = [at(9000), at(900), at(10)].map((p) => [p.lat, p.lon]);
  assert.equal(nearby(t, { ...o, place: 'exacte' }, 1000).length, 2);
  assert.equal(nearby(t, { ...o, place: 'exacte' }, 500).length, 1);
  assert.equal(nearby(t, { ...o, place: 'quartier' }, 500).length, 2);
});

test('la fenêtre montre la bouteille et la personne, sans sortir de la carte', () => {
  const v = fit(plan, [{ x: 0, y: 0 }, { x: 300, y: -200 }]);
  assert.ok(Math.abs(300 - v.x) < v.half && Math.abs(-200 - v.y) < v.half && Math.abs(v.x) < v.half);
  assert.deepEqual(fit(plan, [{ x: 0, y: 0 }, { x: 50_000, y: 0 }]), fit(plan, [{ x: 0, y: 0 }]));
  assert.ok(inside(plan, { x: 9999, y: 0, half: 1 }).x < 1000 && inside(plan, { x: 0, y: 0, half: 9999 }).half === 1000);
});

test('dessin : couches non vides, noms qui ne se touchent pas', () => {
  const list = layers(plan, false);
  assert.equal(list.length, 3);
  assert.equal(list[0].d, 'M0 0L10 0L10 10L0 0Z');
  assert.equal(trailPath(o, [[o.lat, o.lon], [at(100).lat, o.lon]]), 'M0 0L0 -100');
  assert.deepEqual(labels(plan, { x: 0, y: 0, half: 200 }, 1, 200).map((n) => n.t), ['Port', 'Rue du Phare']);
  assert.deepEqual(labels(plan, { x: 0, y: 0, half: 1000 }, 5, 1000).map((n) => n.t), ['Port']);
});
