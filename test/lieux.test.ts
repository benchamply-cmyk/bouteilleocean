import assert from 'node:assert/strict';
import test from 'node:test';
import { findPlace, readPlace } from '../core/lieux.ts';
import { baseOf, hold, release, restore, resume } from '../core/reprise.ts';
import type { Draft } from '../core/types.ts';

const zocalo = { point: { lat: 19.4326, lon: -99.1332 } };

test('coordonnées, décimales ou en degrés', () => {
  assert.deepEqual(readPlace(' 19.4326, -99.1332 '), zocalo);
  const p = readPlace('48°23\'04.6"N 4°29\'42.7"W') as { point: { lat: number; lon: number } };
  assert.ok(Math.abs(p.point.lat - 48.38461) < 1e-4 && Math.abs(p.point.lon + 4.49519) < 1e-4);
  // Tel que Bouteille Ocean l'écrit : O est l'ouest.
  assert.deepEqual(readPlace('48,3846° N, 4,4952° O'), { point: { lat: 48.3846, lon: -4.4952 } });
});

test('liens Google Maps : le lieu, pas le centre de la carte', () => {
  for (const u of ['https://www.google.com/maps/place/Z%C3%B3calo/@19.5,-99.2,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d19.4326!4d-99.1332!16s', 'https://maps.google.com/?q=19.4326,-99.1332', 'https://www.google.com/maps/search/?api=1&query=19.4326%2C-99.1332',
    'https://www.google.com.mx/maps/@19.4326,-99.1332,15z?entry=ttu', 'https://www.google.com/maps/search/19.4326,+-99.1332', 'Zócalo\nhttps://maps.apple.com/?ll=19.4326,-99.1332&q=Z', 'https://www.google.com/maps/place/19%C2%B025\'57.4%22N+99%C2%B007\'59.5%22W/@19.4326,-99.1332,17z/data=!3d19.4326!4d-99.1332'])
    assert.deepEqual(readPlace(u), zocalo, u);
  assert.deepEqual(readPlace('https://maps.google.com?q=Av.+Madero+17,+M%C3%A9xico&ftid=0x85:0x1'), { text: '' });
  assert.deepEqual(readPlace('https://maps.google.com/?q=Av.+Madero+17,+M%C3%A9xico&ftid=0x85:0x1'), { text: 'Av. Madero 17, México' });
  assert.deepEqual(readPlace('Chez Pablo https://maps.app.goo.gl/AbCd1234?g_st=ic'), { short: 'https://maps.app.goo.gl/AbCd1234?g_st=ic' });
  assert.deepEqual(readPlace('https://exemple.fr/?q=1,2'), { text: '' });
  assert.deepEqual(readPlace('Av. Madero 17, México'), { text: 'Av. Madero 17, México' });
});

test('recherche : le serveur ne sert que s\'il le faut', async () => {
  const calls: unknown[] = [];
  const api = async <T,>(_m: string, _p: string, body?: unknown): Promise<T> => {
    calls.push(body);
    return ((body as { link?: string }).link ? { url: 'https://maps.google.com/?q=Av.+Madero+17&ftid=0x1' } : { places: [] }) as T;
  };
  assert.deepEqual(await findPlace(api, '19.4326, -99.1332'), zocalo);
  assert.equal(calls.length, 0);
  assert.deepEqual(await findPlace(api, 'https://maps.app.goo.gl/AbCd1234'), { places: [] });
  assert.deepEqual(calls, [{ link: 'https://maps.app.goo.gl/AbCd1234' }, { q: 'Av. Madero 17', lang: 'fr' }]);
  await assert.rejects(findPlace(api, 'https://exemple.fr/'), /Ce lien/);
});

test('reprise : même étape, et un brouillon changé ailleurs l\'emporte', () => {
  const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  const saved = { id: 'a', title: 'Avant', body: 'x' } as Draft, mine = { ...saved, title: 'Après' };
  hold(store, { id: 'a', step: 2, asked: 'Madero 17', base: baseOf(saved), draft: mine });
  assert.equal(resume(store, 'a')?.asked, 'Madero 17');
  assert.equal(resume(store, 'b'), null);
  assert.equal(restore(store, saved).title, 'Après');
  assert.equal(restore(store, { ...saved, body: 'changé' }).title, 'Avant');
  // Ce qui est visible ou caché, changé depuis un autre appareil, n'est pas écrasé.
  for (const other of [{ parts: [{ text: 'x', hidden: true }] }, { files_shown: ['f'] }, { onsite: true }]) assert.equal(restore(store, { ...saved, ...other }).title, 'Avant');
  release(store);
  assert.equal(resume(store, 'a'), null);
});
