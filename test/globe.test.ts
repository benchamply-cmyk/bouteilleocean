import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { spotOf } from '../core/globe.ts';

test('la position de Google est recopiée champ par champ', () => {
  // Comme LatLngAltitude chez Google : des accesseurs sur le prototype, rien à copier avec `...`.
  class Google { #v = [46.1, -1.2, 3]; get lat() { return this.#v[0]; } get lng() { return this.#v[1]; } get altitude() { return this.#v[2]; } }
  assert.deepEqual(spotOf(new Google()), { lat: 46.1, lng: -1.2, altitude: 3 });
  assert.doesNotMatch(readFileSync(new URL('../web/src/globe.ts', import.meta.url), 'utf8'), /\.\.\.map\.center/);
});
