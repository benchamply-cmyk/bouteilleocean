// Ouvre le globe 3D de Google sur le site public, comme un visiteur. Écrit une ligne par problème, et rien si la carte s'affiche.
// Google n'annonce une clé refusée que dans un vrai navigateur : une simple lecture de page ne la verrait pas.
// Usage : node deploy/google-maps.mjs [adresse du site] [--detail [image.jpg]]. Compte pour un affichage de carte chez Google.
import { chromium } from 'playwright-core';

const args = process.argv.slice(2), at = args.indexOf('--detail'), detail = at >= 0, image = detail ? args[at + 1] : undefined;
const site = (at === 0 ? undefined : args[0]) ?? 'https://bouteilleocean.com';
// La clé est publique, mais elle n'a rien à faire dans un journal ou une alerte.
const hide = (s) => s.replace(/AIza[\w-]{35}/g, 'AIza…');
const problems = [], log = (...a) => { if (detail) console.log(hide(a.join(' '))); };

const browser = await chromium.launch({ channel: 'chrome', executablePath: process.env.CHROME || undefined });
try {
  const page = await browser.newPage({ locale: 'fr-FR', viewport: { width: 1200, height: 800 } });
  const errors = [];
  page.on('console', (m) => { log('console', m.type(), m.text()); if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => { log('erreur', e.message); errors.push(e.message); });
  page.on('requestfailed', (r) => log('requête perdue', r.url().slice(0, 200), r.failure()?.errorText));
  page.on('response', (r) => {
    const u = new URL(r.url());
    if (!r.ok() || u.pathname.startsWith('/api/') || /Authenticate|QuotaService/.test(u.pathname)) log(r.status(), u.origin + u.pathname);
  });
  await page.goto(`${site}/carte`, { waitUntil: 'load', timeout: 45_000 });
  // Le globe se choisit avec son bouton, ou se propose au premier mouvement de la carte. Les bulles de guidage couvrent la page à la première visite.
  await page.getByRole('button', { name: 'Passer', exact: true }).click({ timeout: 5_000 }).catch(() => {});
  await page.getByRole('group', { name: 'Affichage de la carte' }).getByRole('button', { name: 'Globe 3D', exact: true }).click({ timeout: 20_000 }).catch(() => {});
  const button = page.getByRole('button', { name: 'Ouvrir le globe 3D' });
  if (!await button.waitFor({ timeout: 20_000 }).then(() => true, () => false)) problems.push('Le globe 3D n\'est plus proposé sur la carte du site : clé absente ou serveur en panne.');
  else {
    await button.click();
    await page.locator('.fond gmp-map-3d').waitFor({ timeout: 30_000 }).catch(() => {});
    // Le refus d'une clé arrive après l'affichage de la carte.
    await page.waitForTimeout(8_000);
    const open = await page.locator('.carte:not(.dessous) > gmp-map-3d').isVisible(), said = (await page.locator('.fond > .avis').textContent())?.trim();
    log('carte ouverte', open, '| message', said || 'aucun');
    const cause = errors.map((e) => /Google Maps JavaScript API error: (\w+)/.exec(e)?.[1]).find(Boolean);
    // La machine du contrôle peut ne pas savoir dessiner en 3D : seule une clé refusée ou un chargement manqué est une panne.
    const weak = !!said?.includes('sur cet appareil');
    if (cause || !open && !weak) problems.push(`Le globe 3D ne s'affiche pas sur le site${cause ? ` : Google répond ${cause}` : said ? ` : « ${said} »` : ''}.`);
  }
  if (image) await page.screenshot({ path: image, type: 'jpeg', quality: 45 });
} catch (e) { problems.push(`Google Maps n'a pas pu être contrôlé : ${e.message.split('\n')[0]}`); } finally { await browser.close(); }
for (const p of problems) console.log(hide(p));
