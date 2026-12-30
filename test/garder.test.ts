import assert from 'node:assert/strict';
import test from 'node:test';
import { askCopy, firstOffer, flushCopies, coverPreview, lastChoice, waitingCopies, type Ask } from '../core/garder.ts';
import type { Store } from '../core/outbox.ts';

const memory = (): Store => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const fail = (status: number) => Object.assign(new Error(`erreur ${status}`), { status });
const ask = (ref: string, more: Partial<Ask> = {}): Ask => ({ id: 'a', email: 'x@exemple.fr', format: 'epub', lang: 'fr', ref, ...more });

test('copie : envoyée tout de suite, adresse et format proposés la fois suivante', async () => {
  const s = memory(), calls: unknown[][] = [];
  assert.deepEqual(lastChoice(s), { email: '', format: 'pdf', style: 'nuit', title: '' });
  assert.equal(await askCopy(s, async (...c) => { calls.push(c); }, ask('1')), 'envoyee');
  assert.deepEqual(calls, [['POST', '/copie', ask('1')]]);
  assert.deepEqual(lastChoice(s), { email: 'x@exemple.fr', format: 'epub', style: 'nuit', title: '' });
  await askCopy(s, async () => {}, ask('2', { id: undefined, book: true, format: 'epub', style: 'aquarelle', title: 'Mes Ithaque', name: 'Léa' }));
  await askCopy(s, async () => {}, ask('3', { format: 'pdf' }));
  assert.deepEqual(lastChoice(s), { email: 'x@exemple.fr', format: 'pdf', style: 'aquarelle', title: 'Mes Ithaque', name: 'Léa' }, 'le style du recueil reste, sans changer le format des copies');
  assert.equal(waitingCopies(s).length, 0);
});

test('copie sans réseau : gardée, puis envoyée après la bouteille, sans doublon', async () => {
  const s = memory(), calls: unknown[] = [];
  const ok = async (_m: string, _p: string, b: unknown) => { calls.push((b as Ask).ref); };
  assert.equal(await askCopy(s, async () => { throw fail(0); }, ask('1')), 'attente');
  assert.equal(await askCopy(s, async () => { throw fail(0); }, ask('1')), 'attente');
  assert.equal(await askCopy(s, async () => { throw new Error('ne doit pas être appelé'); }, ask('2', { id: 'b' }), true), 'attente');
  assert.equal(waitingCopies(s).length, 2);
  assert.equal(await flushCopies(s, ok, ['b'], true), 1);
  assert.equal(await flushCopies(s, ok, [], false), 0, 'sa propre bouteille attend la connexion');
  assert.equal(await flushCopies(s, ok, [], true), 1);
  assert.deepEqual(calls, ['1', '2']);
  assert.equal(await flushCopies(s, ok, [], true), 0);
});

test('copie refusée : dite tout de suite, effacée de l\'attente ; limite ou panne : on réessaie', async () => {
  const s = memory();
  await assert.rejects(askCopy(s, async () => { throw fail(422); }, ask('1')));
  assert.equal(waitingCopies(s).length, 0);
  await askCopy(s, async () => { throw fail(0); }, ask('1', { receipt: 'r' }));
  await askCopy(s, async () => { throw fail(0); }, ask('2', { id: undefined, secret: 's' }));
  for (const status of [0, 401, 409, 429, 502]) await flushCopies(s, async () => { throw fail(status); }, [], false);
  assert.equal(waitingCopies(s).length, 2);
  assert.equal(await flushCopies(s, async (_m, _p, b) => { if ((b as Ask).ref === '1') throw fail(403); }, [], false), 1);
  assert.equal(waitingCopies(s).length, 0);
  await askCopy(s, async () => { throw fail(0); }, ask('3'), false, 0);
  assert.equal(await flushCopies(s, async () => {}, [], true, 31 * 86_400_000), 0);
  assert.equal(waitingCopies(s).length, 0);
});

test('copie : la question ne vient qu\'une fois par bouteille', () => {
  const s = memory();
  assert.equal(firstOffer(s, { id: 'a' }), true);
  assert.equal(firstOffer(s, { id: 'a', receipt: 'r' }), false);
  assert.equal(firstOffer(s, { secret: 'b' }), true);
});

test('carnet : il attend toutes les bouteilles et la connexion, sans changer le format préféré', async () => {
  const s = memory(), calls: unknown[] = [];
  const ok = async (_m: string, _p: string, b: unknown) => { calls.push((b as Ask).book); };
  await askCopy(s, ok, ask('1', { format: 'pdf' }));
  assert.equal(await askCopy(s, ok, ask('2', { id: undefined, book: true }), true), 'attente');
  assert.equal(lastChoice(s).format, 'pdf');
  assert.equal(await flushCopies(s, ok, ['a'], true) + await flushCopies(s, ok, [], false), 0);
  assert.equal(await flushCopies(s, ok, [], true), 1);
  assert.deepEqual(calls, [undefined, true]);
});

test('couvertures du recueil : une seule demande après la frappe, une réponse en retard est ignorée', async () => {
  const asked: unknown[] = [], shown: unknown[] = [], answers: (() => void)[] = [];
  const preview = coverPreview((_m, _p, b) => { asked.push((b as { title: string }).title); return new Promise((ok) => answers.push(() => ok({ covers: { nuit: String(asked.at(-1)), parchemin: '', aquarelle: '' } }))); }, (c) => shown.push(c.nuit), 'fr', 5);
  const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  preview(undefined, ''); await wait(3);
  preview('Léa', 'M'); preview('Léa', 'Mes'); answers[0](); await wait(15);
  assert.deepEqual(asked, ['', 'Mes']);
  answers[1](); await wait(1);
  assert.deepEqual(shown, ['Mes']);
});
