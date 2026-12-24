import assert from 'node:assert/strict';
import test from 'node:test';
import { grouper, groups, opening, stacked } from '../core/grappes.ts';
import { trails } from '../core/parcours.ts';
import { ALL, search } from '../core/recherche.ts';
import type { MyBottle, PublicBottle } from '../core/types.ts';

const at = (id: string, lat: number, lon: number) => ({ id, lat, lon });

test('groupes : de loin les voisines se rejoignent, de près elles se séparent', () => {
  const l = [at('a', 48.38, -4.49), at('b', 48.4, -4.5), at('c', 44.6, -1.2), at('d', -20, 57)];
  assert.deepEqual(groups(l, 1000).map((g) => g.items.length), [3, 1]);
  assert.equal(groups(l, 1e7).length, 4);
  assert.deepEqual(groups(l, 1000, 'b').map((g) => g.items.map((m) => m.id)), [['a', 'c'], ['b'], ['d']]);
});
test('groupes : voisines de part et d\'autre du 180e méridien', () => assert.equal(groups([at('a', 0, 179.9), at('b', 0, -179.9)], 1000).length, 1));
test('groupes : au même endroit, une liste ; sinon, zoomer', () => {
  const [same] = groups([at('a', 10, 10), at('b', 10, 10.00005)], 1e6), [near] = groups([at('a', 10, 10), at('b', 10, 10.1)], 1e4);
  assert.ok(stacked(same) && !stacked(near));
  assert.ok(opening(near, 5000) < 40 && opening(near, 5000) > 20);
});
test('groupes : 10 000 bouteilles sans attente, et gardées entre deux dessins', () => {
  const l = Array.from({ length: 10_000 }, (_, i) => at(String(i), ((i * 37) % 160) - 80, ((i * 91) % 360) - 180)), g = grouper<(typeof l)[number]>();
  const t = performance.now(), out = g(l, 1000);
  assert.ok(performance.now() - t < 500);
  assert.equal(g(l, 1001), out);
  assert.equal(out.reduce((n, x) => n + x.items.length, 0), 10_000);
});

const bottle = (id: string, more: Partial<PublicBottle>) => ({ id, num: 1, title: '', from: '', preview: '', body: '', found: 0, once: false, contents: {}, lat: 0, lon: 0, ...more }) as PublicBottle;
test('recherche : accents, mots dans le désordre, filtres et pays', () => {
  const l = [bottle('a', { title: 'Le phare oublié', from: 'Éva', contents: { photo: 1 } }), bottle('b', { preview: 'Sous le pin', found: 2, once: true }), bottle('c', { parcours: true, title: 'Départ' })];
  const ids = (s: object) => search(l, { ...ALL, ...s }, (id) => id === 'b', (b) => (b.id === 'a' ? 'FR' : null)).map((b) => b.id);
  assert.deepEqual(ids({ text: 'eva PHARE' }), ['a']);
  assert.deepEqual(ids({ kind: 'jamais' }), ['a', 'c']);
  assert.deepEqual([ids({ kind: 'trouvees' }), ids({ kind: 'photo' }), ids({ kind: 'unique' }), ids({ kind: 'parcours' }), ids({ country: 'FR' })], [['b'], ['a'], ['b'], ['c'], ['a']]);
  assert.equal(ids({}).length, 3);
});

test('parcours : ordre, embranchement, et bouteilles seules à part', () => {
  const b = (id: string, after_id: string, thrown_at: string | null) => ({ id, after_id, thrown_at, visibility: 'publique' }) as MyBottle;
  const [one, ...rest] = trails([b('d', 'c', null), b('c', 'a', '3'), b('b', 'a', '2'), b('a', '', '1'), b('seule', '', '1'), b('orpheline', 'partie', '1')]);
  assert.deepEqual(one.map((s) => [s.b.id, s.rank]), [['a', 1], ['b', 2], ['c', 2], ['d', 3]]);
  assert.equal(rest.length, 0);
});
