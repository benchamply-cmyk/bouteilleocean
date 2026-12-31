import assert from 'node:assert/strict';
import test from 'node:test';
import { endOf, missing, reaches, reachFor, reachOf, recap, setEnd, upToDate, warnings } from '../core/recap.ts';
import { etapeOf } from '../core/etape.ts';
import type { Draft } from '../core/types.ts';

const NOW = Date.parse('2027-01-10T12:00:00Z');
const d = (more: Partial<Draft> = {}): Draft => ({ id: 'x', title: 'Le phare', body: 'Bonjour', preview: '', shown: ['title', 'from', 'spot', 'city'], parts: null, files_shown: [], onsite: false, recipient: '', lat: 1, lon: 2, visibility: 'publique', place: 'exacte',
  once: false, hints: [], after_id: '', media: [], google: true, reach: 100, relay: false, spot: '', city: '', opens_at: null, expires_at: null, phrase: null, paper: 'feuille', motion: 'pose', ...more });
const rows = (x: Draft, more = {}) => Object.fromEntries(recap(x, { name: 'Sam', cover: false, ...more }, (iso) => iso.slice(0, 10)).map(([, k, v]) => [k, v]));

test('rien ne part sans choix de l\'auteur', () => {
  assert.equal(missing(d(), false, NOW), '');
  assert.match(missing(d({ body: ' ' }), false, NOW), /message ou un fichier/);
  assert.equal(missing(d({ body: '' }), true, NOW), '');
  assert.match(missing(d({ visibility: null }), false, NOW), /pour qui/);
  assert.match(missing(d({ lat: null }), false, NOW), /endroit/);
  assert.match(missing(d({ place: null }), false, NOW), /position montrée/);
  assert.match(missing(d({ expires_at: '2027-01-01T00:00:00Z' }), false, NOW), /date de fin/);
});

test('ancien brouillon : les nouveaux réglages prennent leur valeur de départ', () => {
  const { google, reach, files_shown, onsite, parts, ...rest } = d(), old = { ...rest, shown: ['title'] };
  assert.deepEqual([upToDate(old as Draft).google, upToDate(old as Draft).reach], [true, 100]);
  assert.deepEqual([upToDate(d({ google: false, reach: 50 })).google, upToDate(d({ google: false, reach: 50 })).reach], [false, 100]);
  const kept = upToDate(old as Draft);
  assert.deepEqual([kept.shown, kept.files_shown, kept.onsite, kept.parts], [['title', 'spot', 'city'], [], false, [{ text: 'Bonjour', hidden: true }]]);
  assert.deepEqual(upToDate(d({ shown: ['title'] })).shown, ['title']);
  assert.deepEqual([reachOf({}), reachOf({ reach: 1000 })], [50, 1000]);
});

test('récapitulatif : ce que chacun verra', () => {
  const r = rows(d({ spot: 'Le port', city: 'Brest', reach: 1000, place: 'quartier', preview: 'Un début', hints: [{ m: 500, text: 'x' }, { m: 200, text: ' ' }], once: true }));
  assert.equal(r['Position montrée'], 'Une zone d\'environ 1 km');
  assert.equal(r['Ouverture'], 'à moins de 1 km, tout de suite');
  assert.equal(r['Ce que tout le monde verra'], 'titre, signature, aperçu, ville');
  assert.equal(r['Pour la trouver'], '1 indice');
  assert.equal(r.Fin, 'unique, pour la première personne sur place');
  assert.equal(rows(upToDate(d({ preview: 'Bonj' })))['Ce que tout le monde verra'], 'titre, signature, une partie du message');
  assert.deepEqual([rows(d()).Fin, rows(d())['Pour la trouver'], rows(d({ city: 'Brest' }), { cover: true })['La fiche du lieu']], ['intemporelle', 'ni phrase ni indice', 'Brest, photo du lieu']);
  assert.equal(rows(d(), { cover: true })['Ce que tout le monde verra'], 'titre, signature');
  assert.equal(rows(d({ shown: ['cover'] }), { cover: true })['Ce que tout le monde verra'], 'photo du lieu');
  assert.match(rows(d({ after_id: 'y' }))['Sur Google'], /étape reste cachée/);
  const p = rows(d({ visibility: 'privee', recipient: 'Alex', expires_at: '2027-02-01T00:00:00Z' }));
  assert.deepEqual(p, { 'Pour qui': 'Alex, par un lien', 'Position montrée': 'Le point exact', 'Ce qui se voit avant de l\'ouvrir': 'titre, signature', Ouverture: 'avec le lien, de partout, tout de suite', Fin: 'disparaît le 2027-02-01', 'La fiche du lieu': 'rien' });
  const s = rows(d({ visibility: 'privee', onsite: true, once: true, hints: [{ m: 500, text: 'x' }], files_shown: ['a'], spot: 'Le port', shown: [] }), { files: ['a', 'b'] });
  assert.deepEqual([s.Ouverture, s.Fin, s['Pour la trouver'], s['Ce qui se voit avant de l\'ouvrir']], ['à moins de 100 m, tout de suite', 'unique, pour la première personne sur place', '1 indice, guidée par une carte des environs', '1 fichier']);
  assert.equal(rows(d({ visibility: null, place: null }))['Pour qui'], 'à choisir');
});

test('de partout : seulement une publique que chacun peut ouvrir', () => {
  const any = d({ reach: 0 });
  assert.deepEqual([rows(any).Ouverture, upToDate(any).reach, reaches(any).includes(0)], ['de partout, tout de suite', 0, true]);
  for (const x of [d({ reach: 0, once: true }), d({ reach: 0, visibility: 'privee', onsite: true })]) assert.deepEqual([reachFor(x), reaches(x).includes(0), rows(x).Ouverture], [100, false, 'à moins de 100 m, tout de suite']);
  assert.match(warnings(d({ reach: 0, hints: [{ m: 500, text: 'a' }] }), {})[0], /de partout/);
  assert.deepEqual([etapeOf({ place: 'exacte', reach: 0 }, 9e6).at, etapeOf({ place: 'exacte', reach: 100 }, 9e6).at], ['place', 'loin']);
});

test('réglages qui se contredisent', () => {
  assert.deepEqual(warnings(d(), {}), []);
  assert.equal(warnings(d({ shown: ['body'], once: true }), {}).length, 1);
  assert.equal(warnings(d({ hints: [{ m: 500, text: '' }] }), {}).length, 1);
  assert.match(warnings(d({ hints: [{ m: 5000, text: 'a' }, { m: 500, text: 'b' }], reach: 1000 }), {})[0], /500 m arrive trop tard/);
  assert.deepEqual(warnings(d({ hints: [{ m: 500, text: 'b' }], reach: 1000, place: 'region' }), {}), []);
  assert.match(warnings(d({ after_id: 'y' }), { afterOnce: true })[0], /unique/);
  assert.deepEqual(warnings(d({ visibility: 'privee', shown: ['body'], once: true }), { afterOnce: true }), []);
  assert.equal(warnings(d({ visibility: 'privee', onsite: true, shown: ['body'], once: true, after_id: 'y' }), { afterOnce: true }).length, 1);
});

test('fin : intemporelle, unique, ou la date d\'une bouteille plus ancienne', () => {
  assert.deepEqual([endOf(d()), endOf(d({ once: true })), endOf(d({ expires_at: 'x' }))], ['jamais', 'unique', 'date']);
  assert.deepEqual([setEnd('jamais', 'x'), setEnd('unique', 'x'), setEnd('date', 'x')], [{ once: false, expires_at: null }, { once: true, expires_at: null }, { once: false, expires_at: 'x' }]);
});

test('le voyage : non au départ, et seulement pour une bouteille publique', () => {
  const old = d({}) as Partial<Draft>; delete old.relay;
  assert.equal(upToDate(old as Draft).relay, false, 'un brouillon d\'avant ne voyage pas');
  const line = (x: Draft) => recap(x, { name: '', cover: false }, (t) => t).find(([k]) => k === 'voyage')?.[2] ?? '';
  assert.match(line(d({ visibility: 'publique', relay: true })), /^oui/);
  assert.equal(line(d({ visibility: 'privee', relay: true })), '');
});
