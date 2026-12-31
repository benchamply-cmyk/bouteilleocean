import assert from 'node:assert/strict';
import { test } from 'node:test';
import { measure, pinSize, poseHeight, POSTERS, posterOf, SCROLL_LEAN, slide, THROW_MS, throwAt, titleSize } from '../core/affiche.ts';

test('une bouteille garde toujours la même affichette', () => {
  assert.equal(posterOf('essai-1'), posterOf('essai-1'));
  assert.equal(new Set(Array.from({ length: 200 }, (_, i) => posterOf(`bouteille-${i}`))).size, POSTERS.length);
});

test('un grand titre tient dans sa place sans couper ses mots', () => {
  for (const text of ['Partie', 'Des messages en bouteille', 'Mon carnet de bord', 'Où la jeter ?', 'Écris ici', 'Mes bouteilles', 'Bouteille n° 12', 'La lettre retrouvée sous le banc du vieux phare de Kermorvan']) for (const room of [280, 350, 800]) {
    const size = titleSize(text, room, 120);
    assert.ok(size <= 120 && (size === 22 || size * measure(text).word <= room), `${text} dans ${room}`);
  }
  assert.equal(titleSize('Anticonstitutionnellement', 200, 60), 22);
});

test('un long titre est plus petit qu\'un titre court', () => assert.ok(titleSize('Des messages cachés dans le monde entier', 800, 80) < titleSize('Partie', 800, 80)));

test('la feuille passe le goulot droite, puis se pose penchée', () => {
  assert.deepEqual(slide(0), { side: 0, turn: -SCROLL_LEAN });
  assert.equal(slide(0.8).side, 0);
  assert.ok(Math.abs(slide(1).turn) < 1e-9);
});

test('la bouteille lancée ne saute pas et finit à flot, au milieu de l\'écran', () => {
  for (const [w, h] of [[320, 480], [390, 700], [1280, 800]]) {
    let last = throwAt(0, w, h);
    for (let t = 10; t <= THROW_MS; t += 10) {
      const p = throwAt(t, w, h);
      assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < Math.max(w, h) / 20 && Math.abs(p.turn - last.turn) < 12, `${w}x${h} à ${t} ms`);
      last = p;
    }
    assert.ok(last.wet === 1 && Math.abs(last.turn) < 0.5 && last.y + poseHeight(w, h) / 2 < h);
  }
});

test('le repère est petit de loin, grandit au zoom et s\'adapte à l\'écran', () => {
  const at = (zoom: number, side: number) => pinSize(256 * 2 ** zoom, side).height;
  for (const side of [320, 390, 900, 1600]) {
    const all = Array.from({ length: 21 }, (_, z) => at(z, side));
    all.forEach((h, z) => assert.ok(!z || h >= all[z - 1]));
    assert.ok(all[2] <= 36 && all[2] >= 28 && all[20] >= 2 * all[2], `écran de ${side}`);
    assert.ok(all[20] <= 78);
  }
  assert.ok(at(3, 390) < at(3, 900));
});
