import assert from 'node:assert/strict';
import test from 'node:test';
import { addPas, dueTrajet, flushTrajet, readTrajet, setTrajet } from '../core/trajet.ts';
import type { Store } from '../core/outbox.ts';

const memory = (): Store => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const fail = (status: number) => Object.assign(new Error('non'), { status });

test('trajet : éteint au départ, un point par ouverture espacée, rien au port', () => {
  const s = memory();
  assert.equal(dueTrajet(s, 1000), false);
  setTrajet(s, true);
  assert.equal(dueTrajet(s, 1000), true);
  assert.equal(addPas(s, { lat: 40, lon: -30 }, 1000), true);
  assert.equal(dueTrajet(s, 1300), false);
  assert.equal(dueTrajet(s, 1600), true);
  assert.equal(addPas(s, { lat: 40.0005, lon: -30 }, 1600), false);
  assert.equal(addPas(s, { lat: 40.0005, lon: -30 }, 1700, true), true, 'demandé par la personne');
  assert.equal(readTrajet(s).wait.length, 2);
});

test('trajet : gardé sans réseau, envoyé une fois, un point noté pendant l\'envoi reste', async () => {
  const s = memory(), sent: unknown[] = [];
  setTrajet(s, true); addPas(s, { lat: 40, lon: -30 }, 1000); addPas(s, { lat: 41, lon: -31 }, 9000);
  assert.equal(await flushTrajet(s, async () => { throw fail(0); }), 0);
  assert.equal(readTrajet(s).wait.length, 2);
  let first = true;
  assert.equal(await flushTrajet(s, async (_m, _p, b) => { sent.push(b); if (first) { first = false; addPas(s, { lat: 42, lon: -32 }, 20000); } }), 3);
  assert.deepEqual(sent, [{ points: [[40, -30, 1000], [41, -31, 9000]] }, { points: [[42, -32, 20000]] }]);
  assert.equal(readTrajet(s).wait.length, 0);
});

test('trajet retiré ailleurs : l\'enregistrement s\'arrête', async () => {
  const s = memory();
  setTrajet(s, true); addPas(s, { lat: 40, lon: -30 }, 1000);
  await flushTrajet(s, async () => { throw fail(404); });
  assert.deepEqual(readTrajet(s), { on: false, last: null, wait: [] });
});
