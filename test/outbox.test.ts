import assert from 'node:assert/strict';
import test from 'node:test';
import { dequeue, enqueue, flush, readOutbox, type Send, type Store } from '../core/outbox.ts';

const memory = (): Store => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const fail = (status: number) => Object.assign(new Error(`erreur ${status}`), { status });
const w = (id: string) => ({ draft: { id, lat: 48.1, lon: -4.2 }, opens_at: null, expires_at: null, name: '', dropped_at: '2026-12-27T10:00:00Z' });

test('hors ligne : la bouteille attend avec son lieu et son heure, puis part une seule fois', async () => {
  const s = memory(), calls: unknown[][] = [];
  enqueue(s, w('a')); enqueue(s, w('a')); enqueue(s, w('b'));
  assert.equal(readOutbox(s).length, 2);
  assert.equal(await flush(s, async () => { throw fail(0); }), 0);
  assert.equal(readOutbox(s).length, 2);
  assert.equal(await flush(s, async (...c) => { calls.push(c); }), 2);
  assert.deepEqual(calls[0], ['PUT', '/bottles/a', { id: 'a', lat: 48.1, lon: -4.2 }]);
  assert.deepEqual(calls[1], ['POST', '/bottles/a/throw', { opens_at: null, expires_at: null, dropped_at: '2026-12-27T10:00:00Z' }]);
  assert.equal(readOutbox(s).length, 0);
  assert.equal(await flush(s, async () => { throw new Error('ne doit pas être appelé'); }), 0);
});

test('réponse perdue : au renvoi, la bouteille déjà jetée est reconnue', async () => {
  const s = memory(); let thrown = false, lost = true;
  const send: Send = async (m) => {
    if (m === 'PUT' && thrown) throw fail(409);
    if (m === 'POST') { thrown = true; if (lost) { lost = false; throw fail(0); } }
  };
  enqueue(s, w('a'));
  assert.equal(await flush(s, send), 0);
  assert.equal(await flush(s, send), 1);
});

test('bouteille refusée : gardée avec la raison, sans bloquer les suivantes ; connexion ou serveur : on attend', async () => {
  const s = memory();
  enqueue(s, w('a')); enqueue(s, w('b'));
  assert.equal(await flush(s, async (_m, p) => { if (p.includes('/a')) throw fail(422); }), 1);
  assert.equal(readOutbox(s)[0].error, 'erreur 422');
  dequeue(s, 'a'); enqueue(s, w('c'));
  for (const status of [401, 429, 500]) await flush(s, async () => { throw fail(status); });
  assert.equal(readOutbox(s)[0].error, undefined);
});
