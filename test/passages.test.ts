import assert from 'node:assert/strict';
import test from 'node:test';
import { bearing, windOf } from '../core/geo.ts';
import { addWord, flushWords, readWords } from '../core/mots.ts';
import { lightFirst, type Store } from '../core/outbox.ts';
import { addPassage, flushPassages, readPassages, type Spot } from '../core/passages.ts';

const memory = (): Store => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const fail = (status: number) => Object.assign(new Error(`erreur ${status}`), { status });
const at = (lat: number, accuracy = 10): Spot => ({ lat, lon: -4.5, accuracy, at: '2026-12-27T10:00:00Z' });

test('passage sans réseau : gardé tant que le serveur ne répond pas, puis ouvert une seule fois', async () => {
  const s = memory(), got: string[] = [];
  addPassage(s, 'a', 'Phare', at(48));
  for (const status of [0, 401, 429, 500]) assert.equal(await flushPassages(s, async () => { throw fail(status); }, () => {}), 0);
  assert.equal(readPassages(s)[0].error, undefined);
  assert.equal(await flushPassages(s, async (id) => id, (id, spot) => got.push(id + spot.at)), 1);
  assert.deepEqual(got, ['a2026-12-27T10:00:00Z']);
  assert.equal(readPassages(s).length, 0);
});

test('zone approximative : chaque relevé est essayé, les relevés voisins n\'en font qu\'un', async () => {
  const s = memory(), tried: number[] = [];
  addPassage(s, 'a', '', at(48, 40)); addPassage(s, 'a', '', at(48.0001, 5)); addPassage(s, 'a', '', at(48.01));
  assert.deepEqual(readPassages(s)[0].spots.map((q) => q.accuracy), [5, 10]);
  const n = await flushPassages(s, async (_id, q) => { tried.push(q.lat); if (q.lat < 48.005) throw fail(403); }, () => {});
  assert.equal(n, 1);
  assert.deepEqual(tried, [48.0001, 48.01]);
});

test('bouteille unique déjà prise : la raison reste, les autres passent, un nouveau relevé redonne sa chance', async () => {
  const s = memory();
  addPassage(s, 'a', '', at(48)); addPassage(s, 'b', '', at(47));
  assert.equal(await flushPassages(s, async (id) => { if (id === 'a') throw fail(410); }, () => {}), 1);
  assert.equal(readPassages(s)[0].error, 'erreur 410');
  assert.equal(await flushPassages(s, async () => { throw new Error('ne doit pas être appelé'); }, () => {}), 0);
  addPassage(s, 'a', '', at(48.1));
  assert.equal(readPassages(s)[0].error, undefined);
});

test('mot laissé sans réseau : gardé, puis envoyé ; un refus garde la raison', async () => {
  const s = memory(), w = { title: '', receipt: 'r', note: 'Merci', name: '', photo: null };
  addWord(s, { id: 'a', ...w }); addWord(s, { id: 'b', ...w });
  assert.equal(await flushWords(s, async () => { throw fail(0); }), 0);
  assert.equal(await flushWords(s, async (q) => { if (q.id === 'a') throw fail(404); }), 1);
  assert.deepEqual(readWords(s).map((q) => [q.id, q.error]), [['a', 'erreur 404']]);
});

test('file d\'attente : les légères d\'abord, une étape après la précédente', () => {
  const w = (id: string, size: number, after_id = '') => ({ draft: { id, after_id, media: size ? [{ size }] : [] }, opens_at: null, expires_at: null, name: '', dropped_at: '' });
  assert.deepEqual(lightFirst([w('suite', 0, 'video'), w('video', 80), w('photo', 5), w('texte', 0)]).map((q) => q.draft.id), ['texte', 'photo', 'video', 'suite']);
  // Un parcours qui boucle ne bloque pas l'envoi.
  assert.equal(lightFirst([w('x', 1, 'y'), w('y', 1, 'x')]).length, 2);
});

test('boussole : direction à suivre', () => {
  const brest = { lat: 48.39, lon: -4.49 };
  assert.equal(windOf(bearing(brest, { lat: 49.39, lon: -4.49 })), 'le nord');
  assert.equal(windOf(bearing(brest, { lat: 48.39, lon: -5.49 })), "l'ouest");
  assert.equal(windOf(bearing({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })), "l'est");
  assert.equal(windOf(359), 'le nord');
});
