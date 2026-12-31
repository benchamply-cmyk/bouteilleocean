import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { brokenSize, pinSize } from '../core/affiche.ts';
import { apart } from '../core/grappes.ts';
import { isBroken, OPENING } from '../core/ouverture.ts';
import { SABLE } from '../core/papier.ts';

test('une bouteille est montrée ouverte pour qui l\'a ouverte, et pour tous si elle est Unique', () => {
  const b = { id: 'a', once: false, found: 3 }, mine = new Set(['a']), none = new Set<string>();
  assert.equal(isBroken(b, mine), true);
  assert.equal(isBroken(b, none), false, 'une Intemporelle reste à trouver pour les autres');
  assert.equal(isBroken({ ...b, once: true }, none), true);
  assert.equal(isBroken({ ...b, once: true, found: 0 }, none), false);
});

test('les bouteilles ouvertes sortent des groupes', () => {
  const { whole, broken } = apart([{ id: 'a', done: true }, { id: 'b' }, { id: 'c', done: false }]);
  assert.deepEqual([whole.map((m) => m.id), broken.map((m) => m.id)], [['b', 'c'], ['a']]);
});

test('le tas de sable d\'une bouteille ouverte est une miette de loin et reste plus petit que les autres repères', () => {
  for (const side of [320, 390, 900, 1600]) {
    const all = Array.from({ length: 21 }, (_, z) => 256 * 2 ** z).map((w) => [brokenSize(w, side), pinSize(w, side).height]);
    assert.ok(all[2][0] <= 10 && all[20][0] >= 28);
    all.forEach(([d, h], i) => assert.ok(d < h / 1.9 && (!i || d >= all[i - 1][0])));
  }
});

test('le film est léger, lisible avant la fin de son chargement, et dure ce que dit core/ouverture.ts', () => {
  const path = 'web/public/films/ouverture.mp4', film = readFileSync(path);
  assert.ok(statSync(path).size < 1_500_000);
  assert.ok(film.indexOf('moov') < film.indexOf('mdat'));
  const at = film.indexOf('mvhd'), ms = (film.readUInt32BE(at + 20) / film.readUInt32BE(at + 16)) * 1000;
  assert.ok(Math.abs(ms - OPENING.film) < 40, `${ms} ms`);
  assert.ok(OPENING.full < OPENING.film);
  const css = readFileSync('web/public/style.css', 'utf8');
  assert.ok(css.includes(`.bris.feuille-pleine { background: ${SABLE.fond}`) && css.includes(`.p-feuille { --feuille: ${SABLE.fond}`), 'le film finit sur la couleur de la lettre');
});
