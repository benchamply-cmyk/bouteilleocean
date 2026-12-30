import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { aloud, arrivals, fromEdge, MOTIONS, PAPERS, PHRASE_MAX, progress, teaser, unveil, unveilFor } from '../core/papier.ts';
import { recap, warnings } from '../core/recap.ts';
import { baseOf } from '../core/reprise.ts';
import type { Draft, Phrase, PublicBottle } from '../core/types.ts';

const p = (more: Partial<Phrase> = {}): Phrase => ({ text: 'Cherche le banc bleu !', m: 1000, by: 'lettres', ...more });
const full = (u: ReturnType<typeof unveil>) => u.bits.map((b) => b.text).join('');

test('la phrase se dévoile en approchant, et entière seulement à la fin', () => {
  let last = -1;
  for (const d of [5000, 1000, 800, 500, 200, 101]) { const u = unveil(p(), d, 100); assert.ok(u.seen >= last && u.seen < u.all, String(d)); last = u.seen; }
  assert.equal(unveil(p(), 1000, 100).seen, 0);
  assert.equal(unveil(p(), null, 100).seen, 0);
  assert.equal(full(unveil(p(), 100, 100)), p().text);
  assert.equal(unveil(p(), 100, 100).all, 17);
  // Ouverte de plus loin que la phrase ne commence : tout d'un coup, jamais avant.
  assert.deepEqual([unveil(p(), 1500, 1000).seen, unveil(p(), 1000, 1000).seen], [0, 17]);
});

test('une lettre cachée est remplacée par une autre, et une lettre montrée le reste', () => {
  const far = unveil(p({ text: 'Été 🐚 à 9 h' }), 5000, 0);
  assert.equal(far.seen, 0);
  const real = [...'Été 🐚 à 9 h'], seen = [...full(far)];
  assert.equal(seen.length, real.length);
  for (const [i, c] of real.entries()) assert.equal(seen[i] === c, c === ' ', c);
  const at = (d: number) => { const u = unveil(p(), d, 0); let i = 0; return new Set(u.bits.flatMap((b) => [...b.text].map(() => (b.shown ? i++ : (i++, -1)))).filter((x) => x >= 0)); };
  const near = at(300);
  for (const i of at(700)) assert.ok(near.has(i));
});

test('mot par mot, dans l\'ordre, sans compter la ponctuation seule', () => {
  const u = unveil(p({ by: 'mots' }), 500, 0);
  assert.deepEqual([u.seen, u.all], [2, 4]);
  assert.ok(full(u).startsWith('Cherche le ') && !full(u).includes('banc'));
  assert.equal(aloud(u.bits), 'Cherche le … … !');
  assert.equal(progress(p({ by: 'mots' }), u), '2 mots sur 4. Approche encore.');
});

test('la distance se compte depuis le bord de la zone', () => {
  const b = { lat: 48, lon: -4, place: 'quartier', reach: 100 } as PublicBottle, me = { lat: 48.0063, lon: -4 };
  assert.equal(fromEdge(me, b), 0);
  assert.equal(unveilFor(b, p(), me).seen, 17);
  assert.ok(unveilFor({ ...b, place: 'exacte' }, p(), me).seen < 18);
  assert.equal(unveilFor({ ...b, place: 'exacte' }, p(), b).seen, 17);
});

test('un mouvement garde tout le texte, et un long message n\'attend pas', () => {
  const long = 'mot '.repeat(1250);
  for (const m of ['mots', 'maree'] as const) {
    const a = arrivals(` Un\n\ndeux  trois `, m), l = arrivals(long, m);
    assert.equal(a.map((w) => w.text).join(''), ' Un\n\ndeux  trois ');
    assert.ok(l.at(-1)!.at <= 6000 && l.length === 1250);
  }
  assert.deepEqual(arrivals('', 'mots'), []);
});

test('la liste dit si le texte vient de l\'auteur ou de l\'app', () => {
  assert.deepEqual(teaser({ body: '', preview: 'Viens', hints: 2 }), { text: 'Viens', said: true });
  assert.deepEqual(teaser({ body: '', preview: '', hints: 2, phrase: p() }), { text: 'Une phrase à découvrir en approchant', said: false });
  assert.equal(teaser({ body: '', preview: '', hints: 0 }).said, false);
  assert.deepEqual(teaser({ body: '', preview: '', hints: 0, reach: 0 }), { text: 'S\'ouvre de partout', said: false });
});

test('récapitulatif et conseils tiennent compte de la phrase', () => {
  const d = { id: 'x', title: '', body: 'a', preview: '', shown: [], parts: null, files_shown: [], onsite: false, relay: false, recipient: '', lat: 1, lon: 2, visibility: 'publique', place: 'exacte', once: false, hints: [], after_id: '', media: [], google: true, reach: 1000, spot: '', city: '',
    opens_at: null, expires_at: null, phrase: p(), paper: 'feuille', motion: 'pose' } satisfies Draft;
  assert.ok(recap(d, { name: '', cover: false }, (x) => x).some(([k, , v]) => k === 'jeu' && v === 'une phrase à découvrir'));
  assert.equal(warnings(d, {}).length, 1);
  assert.deepEqual([warnings({ ...d, reach: 100 }, {}), warnings({ ...d, place: 'quartier' }, {})], [[], []]);
});

test('le serveur accepte les mêmes papiers, mouvements et longueur', () => {
  const php = readFileSync('server/lib/Api.php', 'utf8'), list = (k: string) => [...php.match(new RegExp(`${k} = \\[([^\\]]*)`))![1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual([list('PAPERS'), list('MOTIONS')], [PAPERS.map(([k]) => k), MOTIONS.map(([k]) => k)]);
  assert.ok(php.includes(`self::text($p, 'text', ${PHRASE_MAX})`));
});

test('reprise d\'un brouillon : phrase, papier ou mouvement changés ailleurs comptent', () => {
  const d = { id: 'a', phrase: null, paper: 'feuille', motion: 'pose' } as unknown as Draft;
  for (const more of [{ phrase: p() }, { paper: 'nuit' }, { motion: 'maree' }, { guide: { r: 500, show: [] } }] as Partial<Draft>[]) assert.notEqual(baseOf({ ...d, ...more }), baseOf(d));
});
