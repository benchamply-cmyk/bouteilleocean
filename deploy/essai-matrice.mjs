import { chromium, webkit, firefox, devices } from 'playwright';
const hide = (s) => s.replace(/AIza[\w-]{35}/g, 'AIza…');
const H = 'https://bouteilleocean.com', [name] = process.argv.slice(2);
const cases = {
  webkit: [webkit, {}, H], iphone: [webkit, devices['iPhone 15'], H], android: [chromium, devices['Pixel 7'], H], firefox: [firefox, {}, H],
  www: [chromium, {}, 'https://www.bouteilleocean.com'], netlify: [chromium, {}, 'https://bouteilleocean.netlify.app'],
  vues: [chromium, {}, H], retour: [webkit, {}, H],
};
const [type, opt, site] = cases[name], b = await type.launch(), ctx = await b.newContext({ locale: 'fr-FR', ...opt }), page = await ctx.newPage();
let tiles = 0; const say = (...a) => console.log(name, '|', hide(a.join(' ')).slice(0, 600));
page.on('console', (m) => { if (m.type() === 'error' || /API error|Content Security/.test(m.text())) say('console', m.text()); });
page.on('pageerror', (e) => say('erreur', e.message));
page.on('response', (r) => { const u = new URL(r.url()); if (r.ok() && /\/(maps\/)?(vt|kh)\b/.test(u.pathname)) tiles++; if (!r.ok() && r.status() >= 400) say(r.status(), u.origin + u.pathname); });
const state = async (l) => say(l, 'adresse', page.url(), '| ouverte', await page.locator('.choix-carte.fait').isVisible(), '| message', await page.locator('.fond > .avis').allTextContents(), '| images', tiles);
try {
  await page.goto(`${site}/carte`, { timeout: 30000 });
  const btn = page.getByRole('button', { name: 'Ouvrir Google Maps' });
  await btn.waitFor({ timeout: 15000 }); await btn.click(); await page.waitForTimeout(7000); await state('ouverture');
  if (name === 'vues') for (const v of ['roadmap', 'satellite', 'terrain', '3d']) { tiles = 0; await page.locator('.choix-carte select').selectOption(v); await page.waitForTimeout(v === '3d' ? 12000 : 3000); await state(v); }
  if (name === 'retour') { tiles = 0; await page.reload(); await page.waitForTimeout(7000); await state('rechargée'); tiles = 0; await page.goto(`${site}/ecrire`); await page.waitForTimeout(6000); await state('écrire'); }
} catch (e) { say('échec', e.message.split('\n')[0]); await state('échec').catch(() => {}); }
await page.screenshot({ path: `/tmp/${name}.jpg`, type: 'jpeg', quality: 35 });
await b.close();
