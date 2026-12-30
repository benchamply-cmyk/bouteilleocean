// Accès à l'API App Store Connect, partagé par la fiche App Store et TestFlight.
import { sign } from 'node:crypto';

const { ASC_P8, ASC_KEY_ID, ASC_ISSUER } = process.env;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton = () => {
  const now = Math.floor(Date.now() / 1000);
  const t = `${b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${b64({ iss: ASC_ISSUER, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' })}`;
  return `${t}.${sign('sha256', Buffer.from(t), { key: ASC_P8, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};
export const api = async (method, path, data) => {
  const r = await fetch(`https://api.appstoreconnect.apple.com${path.startsWith('/v') ? path : `/v1/${path}`}`, {
    method, headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/json' }, body: data && JSON.stringify(data) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} ${r.status} ${JSON.parse(t || '{}').errors?.map((e) => `${e.code} : ${e.detail}`).join(' | ')}`);
  return t ? JSON.parse(t) : {};
};
export const patch = (type, id, attributes, relationships) => api('PATCH', `${type}/${id}`, { data: { type, id, attributes, relationships } });
export const lien = (type, id) => ({ data: { type, id } });
