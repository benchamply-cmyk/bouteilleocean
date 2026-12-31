import assert from 'node:assert/strict';
import test from 'node:test';
import { exportable, myKml } from '../core/kml.ts';
import type { MyBottle } from '../core/types.ts';

const bottle = (x: Partial<MyBottle>): MyBottle => ({ id: 'b', num: 1, title: 'Un & <deux>', body: 'le message', preview: 'aperçu', recipient: 'Zoé', secret: 'cle-secrete', lat: 48.38461234, lon: -4.4952, place: 'region', visibility: 'privee', status: 'en_mer', thrown_at: '2026-12-20T12:00:00Z', ...x }) as MyBottle;

test('fichier Google Earth : titre, date et position exacte, rien d\'autre', () => {
  const kml = myKml([bottle({})]);
  assert.match(kml, /<name>Un &amp; &lt;deux&gt;<\/name><description>Jetée le 20 décembre 2026<\/description>/);
  assert.match(kml, /<coordinates>-4\.495200,48\.384612,0<\/coordinates>/);
  for (const hidden of ['le message', 'aperçu', 'Zoé', 'cle-secrete']) assert.ok(!kml.includes(hidden), hidden);
});

test('fichier Google Earth : bouteilles jetées seulement, terminées comprises', () => {
  const list = [bottle({ thrown_at: null, status: 'brouillon' }), bottle({ num: 2, title: '', status: 'finie' }), bottle({ num: 3, lat: 0, lon: 0 })];
  assert.deepEqual(exportable(list).map((b) => b.num), [2, 3]);
  assert.match(myKml(list), /<name>Bouteille n° 2<\/name>/);
  assert.equal(myKml(list).match(/<Placemark>/g)?.length, 2);
});
