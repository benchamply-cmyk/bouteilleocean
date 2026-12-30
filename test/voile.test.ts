import assert from 'node:assert/strict';
import test from 'node:test';
import { etapeOf } from '../core/etape.ts';
import type { Draft, Part, Shown } from '../core/types.ts';
import { closedText, hiddenFiles, paragraphs, PREVIEW_MAX, rewrite, show, toggle, touch, veil, words } from '../core/voile.ts';

const body = 'Assieds-toi ici. Regarde le phare.\n\nPuis lis.\nFin.';
type D = Pick<Draft, 'body' | 'preview' | 'shown' | 'parts'>;
const d = (preview = '', shown: Shown[] = ['title'], text = body, parts: Part[] | null = null): D => ({ body: text, preview, shown, parts });
const apply = (x: D, more: Partial<Draft>): D => ({ ...x, ...more });

test('un brouillon plus ancien garde ce qu\'il montrait', () => {
  assert.deepEqual(veil(d()), { body, parts: [{ text: body, hidden: true }], preview: '', shown: ['title'] });
  const some = veil(d('Assieds-toi ici.'));
  assert.deepEqual([some.parts![0], some.preview], [{ text: 'Assieds-toi ici.', hidden: false }, 'Assieds-toi ici. …']);
  assert.deepEqual(veil(d('', ['body'])), { body, parts: [{ text: body, hidden: false }], preview: '', shown: ['body'] });
  // Écrit à part : l'accroche reste, le message est caché.
  const apart = veil(d('Un secret près du port'));
  assert.deepEqual([apart.parts!.length, apart.parts![0].hidden, apart.preview], [1, true, 'Un secret près du port']);
  assert.deepEqual(veil(d('', [], '')), { body: '', parts: [], preview: '', shown: [] });
  assert.deepEqual(veil(apply(d(), some)), some);
});

test('chaque paragraphe se cache ou se montre seul', () => {
  const p = paragraphs(d());
  assert.deepEqual(p.map((x) => x.text).join(''), body);
  assert.deepEqual(p.map((x) => x.seen), [0, 0, 0]);
  const x = apply(d(), show(d(), p[1], p[1].text.length));
  assert.equal(x.preview, '… Puis lis. …');
  assert.deepEqual(paragraphs(x).map((q) => q.seen > 0), [false, true, false]);
  let all = x;
  for (const i of [0, 2]) all = apply(all, show(all, p[i], p[i].text.length));
  assert.deepEqual([all.shown, all.preview, all.parts!.length], [['title', 'body'], '', 1]);
  const back = apply(all, show(all, p[0], 0));
  assert.deepEqual([back.shown, back.preview], [['title'], '… Puis lis.\nFin.']);
  const none = apply(x, show(x, p[1], 0));
  assert.deepEqual([none.preview, none.parts!.length], ['', 1]);
});

test('toucher un mot montre seulement le début de son paragraphe', () => {
  const p = paragraphs(d())[0], w = words(p.text);
  assert.equal(w.map((x) => x.text).join(''), p.text);
  const x = apply(d(), show(d(), p, touch(p, w[1])));
  assert.equal(x.preview, 'Assieds-toi ici. …');
  const q = paragraphs(x)[0];
  assert.equal(apply(x, show(x, q, touch(q, w[1]))).preview, 'Assieds-toi …');
});

test('réécrire le message garde les réglages, sans jamais montrer un nouveau paragraphe', () => {
  const p = paragraphs(d()), x = apply(d(), show(d(), p[1], p[1].text.length));
  assert.equal(rewrite(x, body.replace('Puis lis', 'Puis bien lis')).preview, '… Puis bien lis. …');
  assert.equal(rewrite(x, `Avant. ${body}`).preview, '… Puis lis. …');
  assert.equal(rewrite(x, body.replace('Fin.', 'Secret.\nFin.')).preview, '… Puis lis. …');
  assert.equal(rewrite(x, '').preview, '');
  const open = apply(d(), veil(d('', ['body'])));
  assert.ok(rewrite(open, `${body} Encore.`).shown!.includes('body'));
  assert.ok(!rewrite(open, `${body}\n\nUn secret`).shown!.includes('body'));
  assert.equal(rewrite(open, body.replace('\n\nPuis', '\nSECRET\n\nPuis')).preview, 'Assieds-toi ici. Regarde le phare. … Puis lis.\nFin.');
  assert.ok(rewrite(open, body.replace('Puis', 'Et puis')).shown!.includes('body'));
  assert.equal(rewrite(d('Autre chose'), 'x').preview, 'Autre chose');
  // Le premier mot écrit est caché.
  assert.deepEqual(rewrite(d('', [], ''), 'A').parts, [{ text: 'A', hidden: true }]);
});

test('aperçu gardé pour les anciennes apps : jamais trop long', () => {
  const x = d('', [], `${'mot '.repeat(200)}\nfin`), r = show(x, paragraphs(x)[0], 800);
  assert.equal(r.preview!.length, PREVIEW_MAX);
});

test('bouteille fermée : passages visibles, et fichiers qui restent à découvrir', () => {
  const parts = [{ text: 'Ici.', hidden: false }, { text: '', hidden: true }];
  assert.deepEqual(closedText({ body: '', preview: 'Ici. …', parts }), parts);
  assert.deepEqual(closedText({ body: '', preview: 'Accroche', parts: [{ text: '', hidden: true }] }), [{ text: 'Accroche', hidden: false }]);
  assert.deepEqual([closedText({ body: 'Tout', preview: '' }), closedText({ body: '', preview: '' })], [[{ text: 'Tout', hidden: false }], []]);
  assert.deepEqual(hiddenFiles({ contents: { photo: 2, voix: 1 }, files: [{ id: 'a', kind: 'photo', mime: '', url: '' }, { id: 'b', kind: 'voix', mime: '', url: '' }] }), { photo: 1 });
  assert.deepEqual([toggle(['a'], 'b', true), toggle(['a', 'b'], 'b', false)], [['a', 'b'], ['a']]);
});

test('un seul bouton principal, selon la distance', () => {
  const exact = { place: 'exacte' as const, reach: 100 }, zone = { place: 'quartier' as const, reach: 100 };
  assert.deepEqual([etapeOf(exact, 2100).at, etapeOf(exact, 340), etapeOf(exact, 100).at, etapeOf(exact, 160, 80).at], ['loin', { at: 'pres', left: 240 }, 'place', 'place']);
  assert.deepEqual([etapeOf(zone, 850).at, etapeOf(zone, 1200)], ['place', { at: 'pres', left: 300 }]);
});
