// Remplit le brouillon de la fiche App Store avec fiche.json et les images de ce dossier. Ne soumet jamais l'app et n'affiche aucune coordonnée.
import { createHash, sign } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const ici = new URL('./', import.meta.url);
const fiche = JSON.parse(readFileSync(new URL('fiche.json', ici), 'utf8'));
const { ASC_P8, ASC_KEY_ID, ASC_ISSUER } = process.env;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton = () => {
  const now = Math.floor(Date.now() / 1000);
  const t = `${b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${b64({ iss: ASC_ISSUER, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' })}`;
  return `${t}.${sign('sha256', Buffer.from(t), { key: ASC_P8, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};
const api = async (method, path, data) => {
  const r = await fetch(`https://api.appstoreconnect.apple.com${path.startsWith('/v') ? path : `/v1/${path}`}`, {
    method, headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/json' }, body: data && JSON.stringify(data) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} ${r.status} ${JSON.parse(t || '{}').errors?.map((e) => `${e.code} : ${e.detail}`).join(' | ')}`);
  return t ? JSON.parse(t) : {};
};
const patch = (type, id, attributes, relationships) => api('PATCH', `${type}/${id}`, { data: { type, id, attributes, relationships } });
const lien = (type, id) => ({ data: { type, id } });
let echecs = 0;
const etape = async (nom, f) => { try { console.log('OK', nom, (await f()) ?? ''); } catch (e) { echecs++; console.log('ÉCHEC', nom, e.message); } };

const app = (await api('GET', 'apps?filter[bundleId]=com.bouteilleocean.app')).data[0];
const version = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS`)).data.find((v) => v.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION');
if (!version) throw new Error('Aucune version en brouillon');
const info = (await api('GET', `apps/${app.id}/appInfos`)).data.find((i) => (i.attributes.state ?? i.attributes.appStoreState) === 'PREPARE_FOR_SUBMISSION');
console.log('Langue principale', app.attributes.primaryLocale, '| version', version.attributes.versionString, '| droits', app.attributes.contentRightsDeclaration);

await etape('Version, copyright, publication manuelle', () => patch('appStoreVersions', version.id, { versionString: fiche.version, copyright: fiche.copyright, releaseType: 'MANUAL' }).then(() => {}));
await etape('Build', async () => {
  const b = (await api('GET', `builds?filter[app]=${app.id}&filter[version]=${fiche.build}`)).data[0];
  await api('PATCH', `appStoreVersions/${version.id}/relationships/build`, lien('builds', b.id));
  return b.attributes.processingState;
});
await etape('Catégories', () => patch('appInfos', info.id, undefined, { primaryCategory: lien('appCategories', 'TRAVEL'), secondaryCategory: lien('appCategories', 'ENTERTAINMENT') }).then(() => {}));
await etape('Droits sur le contenu', () => patch('apps', app.id, { contentRightsDeclaration: 'USES_THIRD_PARTY_CONTENT' }).then(() => {}));
await etape('Nom, sous-titre, confidentialité', async () => {
  const l = (await api('GET', `appInfos/${info.id}/appInfoLocalizations`)).data;
  await patch('appInfoLocalizations', l.find((x) => x.attributes.locale === fiche.langue).id, fiche.info);
  return l.map((x) => x.attributes.locale).join();
});
const textes = (await api('GET', `appStoreVersions/${version.id}/appStoreVersionLocalizations`)).data;
const loc = textes.find((x) => x.attributes.locale === fiche.langue);
await etape('Textes', () => patch('appStoreVersionLocalizations', loc.id, fiche.texte).then(() => {}));
await etape('Âge', async () => {
  const a = (await api('GET', `appInfos/${info.id}/ageRatingDeclaration`)).data;
  await patch('ageRatingDeclarations', a.id, fiche.age);
  return (await api('GET', `appInfos/${info.id}`)).data.attributes.appStoreAgeRating;
});
await etape('Notes pour l\'examen', async () => {
  const d = (await api('GET', `appStoreVersions/${version.id}/appStoreReviewDetail`).catch(() => ({}))).data;
  if (d?.attributes.notes === fiche.notes) return 'déjà en place';
  // Apple refuse de modifier les notes tant que le contact n'est pas saisi sur son site.
  if (d) await patch('appStoreReviewDetails', d.id, { notes: fiche.notes });
  else await api('POST', 'appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: { notes: fiche.notes }, relationships: { appStoreVersion: lien('appStoreVersions', version.id) } } });
});
await etape('Prix gratuit', async () => {
  const c = (await api('GET', `apps/${app.id}/appPriceSchedule`).catch(() => ({}))).data;
  if (c && (await api('GET', `appPriceSchedules/${c.id}/manualPrices`).catch(() => ({}))).data?.length) return 'déjà réglé';
  const p = (await api('GET', `apps/${app.id}/appPricePoints?filter[territory]=FRA&limit=1`)).data[0];
  if (Number(p.attributes.customerPrice) !== 0) throw new Error('Premier prix non nul');
  await api('POST', 'appPriceSchedules', { data: { type: 'appPriceSchedules', relationships: { app: lien('apps', app.id), baseTerritory: lien('territories', 'FRA'), manualPrices: { data: [{ type: 'appPrices', id: '${prix}' }] } } },
    included: [{ type: 'appPrices', id: '${prix}', attributes: { startDate: null }, relationships: { appPricePoint: lien('appPricePoints', p.id) } }] });
});
await etape('Pays', async () => {
  if ((await api('GET', `apps/${app.id}/appAvailabilityV2`).catch(() => ({}))).data) return 'déjà réglé';
  const pays = (await api('GET', 'territories?limit=200')).data.map((t) => t.id);
  const ouverts = pays.filter((t) => !fiche.paysExclus.includes(t));
  await api('POST', '/v2/appAvailabilities', { data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { app: lien('apps', app.id), territoryAvailabilities: { data: pays.map((t) => ({ type: 'territoryAvailabilities', id: `\${${t}}` })) } } },
    included: pays.map((t) => ({ type: 'territoryAvailabilities', id: `\${${t}}`, attributes: { available: ouverts.includes(t) }, relationships: { territory: lien('territories', t) } })) });
  return `${ouverts.length} ouverts sur ${pays.length}`;
});
await etape('Images', async () => {
  const jeux = (await api('GET', `appStoreVersionLocalizations/${loc.id}/appScreenshotSets`)).data;
  let jeu = jeux.find((j) => j.attributes.screenshotDisplayType === 'APP_IPHONE_67');
  jeu ??= (await api('POST', 'appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: 'APP_IPHONE_67' }, relationships: { appStoreVersionLocalization: lien('appStoreVersionLocalizations', loc.id) } } })).data;
  const images = readdirSync(ici).filter((n) => n.endsWith('.jpg')).sort().map((nom) => { const octets = readFileSync(new URL(nom, ici)); return { nom, octets, md5: createHash('md5').update(octets).digest('hex') }; });
  const la = (await api('GET', `appScreenshotSets/${jeu.id}/appScreenshots`)).data;
  if (la.map((x) => x.attributes.sourceFileChecksum).join() === images.map((x) => x.md5).join()) return 'déjà en place';
  if (la.length) throw new Error(`${la.length} images différentes déjà présentes, rien n'est remplacé`);
  const ids = [];
  for (const { nom, octets, md5 } of images) {
    const s = (await api('POST', 'appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName: nom, fileSize: octets.length }, relationships: { appScreenshotSet: lien('appScreenshotSets', jeu.id) } } })).data;
    for (const o of s.attributes.uploadOperations) {
      const r = await fetch(o.url, { method: o.method, headers: Object.fromEntries(o.requestHeaders.map((h) => [h.name, h.value])), body: octets.subarray(o.offset, o.offset + o.length) });
      if (!r.ok) throw new Error(`${nom} : envoi ${r.status}`);
    }
    await patch('appScreenshots', s.id, { uploaded: true, sourceFileChecksum: md5 });
    ids.push(s.id);
  }
  for (const id of ids) for (let i = 0; ; i++) {
    const { state, errors } = (await api('GET', `appScreenshots/${id}`)).data.attributes.assetDeliveryState;
    if (state === 'COMPLETE') break;
    if (state === 'FAILED' || i > 40) throw new Error(`image ${state} ${JSON.stringify(errors)}`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  return `${ids.length} images acceptées`;
});
process.exit(echecs ? 1 : 0);
