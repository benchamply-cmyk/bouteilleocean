// Prépare le serveur local des essais : un compte « Camille » et deux bouteilles publiques. Usage : node preparer.mjs <journal du serveur>
import { readFileSync } from 'node:fs';

const API = 'http://localhost:8080/api', log = process.argv[2];
export const lastCode = () => [...readFileSync(log, 'utf8').matchAll(/Ton code de connexion : (\d{6})/g)].at(-1)?.[1] ?? '';
if (process.argv[3] === 'code') { console.log(lastCode()); process.exit(); }

let token = '';
async function call(method, path, body) {
  const r = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${path} : ${r.status} ${await r.text()}`);
  return r.json();
}
const email = 'camille@essai.test';
await call('POST', '/auth/code', { email });
await new Promise((ok) => setTimeout(ok, 500));
token = (await call('POST', '/auth/verify', { email, code: lastCode() })).token;
await call('PATCH', '/me', { name: 'Camille' });
// 60 km entre les deux : assez pour les distinguer, pas assez pour que le serveur juge le trajet impossible.
for (const [id, title, preview, lat, lon, place] of [['essai-phare', 'Le phare', 'Face au large', 48.3846, -4.4952, 'exacte'], ['essai-dune', 'La dune', 'Derrière le troisième pin', 47.837, -4.352, 'region']]) {
  await call('PUT', `/bottles/${id}`, { title, preview, body: 'Assieds-toi sur le banc et regarde vers la rade.', shown: ['title', 'from'], visibility: 'publique', place, lat, lon, hints: [{ m: 50_000, text: 'Cherche près du port.' }] });
  await call('POST', `/bottles/${id}/throw`, {});
}
