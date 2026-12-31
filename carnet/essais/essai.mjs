// Essai de bout en bout, sur le site monté par monter.sh. Demande Playwright, ffmpeg et docker.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const SITE = 'http://localhost:8090', D = process.env.SORTIE || mkdtempSync(join(tmpdir(), 'carnet-'));
let ok = 0; const ko = [];
const verifier = (nom, v, detail = '') => { if (v) ok++; else { ko.push(nom); console.log('✗', nom, detail); } };
const dans = (...a) => execFileSync('docker', ['exec', 'carnet-web', ...a], { encoding: 'utf8' });
const wp = (...a) => dans('runuser', '-u', 'www-data', '--', '/usr/local/bin/wp', ...a).trim();
const php = c => wp('eval', c);
const courriels = () => dans('cat', '/tmp/mails.log').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
const lire = async (u, h = {}) => { const r = await fetch(u, { headers: h, redirect: 'manual' }); return { s: r.status, h: r.headers, o: Buffer.from(await r.arrayBuffer()) }; };

/* ---- Fichiers d'essai, avec une position dedans ---- */
execFileSync('python3', ['-c', `
import sys
from PIL import Image
def photo(nom, taille, c):
    e = Image.Exif(); g = e.get_ifd(0x8825); g[1]='N'; g[2]=(47.0,28.0,24.0); g[3]='W'; g[4]=(3.0,5.0,48.0); e[0x8825]=g; e[0x010F]='APPAREIL-SECRET'
    Image.new('RGB', taille, c).save(nom, exif=e)
photo(sys.argv[1]+'/petite.jpg',(1200,800),(18,72,95)); photo(sys.argv[1]+'/grande.jpg',(3000,2000),(236,197,92)); photo(sys.argv[1]+'/interne.jpg',(1300,900),(165,40,27)); photo(sys.argv[1]+'/webp.webp',(900,600),(20,120,90))
`, D]);
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=640x360:d=4', '-f', 'lavfi', '-i', 'sine=d=4', '-b:v', '6M', '-minrate', '6M', '-metadata', 'location=+47.4735-003.0967/', '-pix_fmt', 'yuv420p', '-shortest', '-f', 'mov', join(D, 'film.mov')]);
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=d=2', join(D, 'son.mp3')]);
writeFileSync(join(D, 'trace.gpx'), '<?xml version="1.0"?><gpx version="1.1"><wpt lat="47" lon="-3"/></gpx>');
verifier('la photo d’essai contient une position', readFileSync(join(D, 'petite.jpg')).includes('APPAREIL-SECRET'));
verifier('la vidéo d’essai contient une position', readFileSync(join(D, 'film.mov')).includes('+47.4735'));

const nav = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const erreurs = [];
const contexte = async (o = {}) => { const c = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', geolocation: { latitude: 47.4735, longitude: -3.0967 }, permissions: ['geolocation', 'microphone'], ...o }); c.setDefaultTimeout(12000); c.on('weberror', e => erreurs.push(e.error().message)); return c; };

/* ---- Invitation et connexion par code ---- */
const cap = await contexte({ viewport: { width: 1280, height: 900 } }), pc = await cap.newPage();
await pc.goto(SITE + '/wp-login.php');
await pc.screenshot({ path: join(D, 'connexion.png') });
await pc.fill('#user_login', 'cap'); await pc.fill('#user_pass', 'motdepasse-essai'); await pc.click('#wp-submit');
await pc.waitForURL('**/ecrire/');
await pc.goto(SITE + '/wp-admin/admin.php?page=carnet');
verifier('protection des fichiers vérifiée', (await pc.textContent('.wrap')).includes('✓ Protection'));
await pc.fill('[name=nom]', 'Zoé'); await pc.fill('[name=email]', 'zoe@essai.test'); await pc.click('text=Inviter >> nth=-1');
await pc.waitForSelector('.notice-success');
await pc.screenshot({ path: join(D, 'equipage.png') });
verifier('invitation envoyée', courriels().some(m => m.to === 'zoe@essai.test' && m.message.includes('/ecrire/')));

const zoe = await contexte(), p = await zoe.newPage();
await p.goto(SITE + '/ecrire/');
verifier('« Écrire » fermée sans connexion', !(await p.$('#carnet-ecrire')));
await p.click('text=Se connecter'); await p.fill('#carnet-email', 'zoe@essai.test'); await p.click('text=Recevoir un code');
await p.waitForSelector('#code');
const code = () => courriels().filter(m => m.to === 'zoe@essai.test').at(-1).message.match(/code : (\d{8})/)[1];
await p.fill('#code', '00000000'); await p.click('text=Entrer');
verifier('mauvais code refusé', (await p.textContent('#login')).includes('incorrect'));
await p.fill('#code', code()); await p.click('text=Entrer'); await p.waitForURL('**/ecrire/');
verifier('connexion par code', !!(await p.$('#carnet-ecrire')));
const jeton = (await zoe.cookies()).find(c => c.name.startsWith('wordpress_logged_in'));
verifier('connecté pour six mois', jeton.expires > Date.now() / 1000 + 170 * 86400);
const poster = (corps, h = {}) => fetch(SITE + '/wp-login.php?action=carnet_code', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...h }, body: new URLSearchParams(corps) });
verifier('un code ne sert qu’une fois', (await poster({ email: 'zoe@essai.test', code: code() })).status !== 302);
verifier('demande d’un autre site refusée', (await (await poster({ email: 'zoe@essai.test' }, { Origin: 'https://ailleurs.test' })).text()).includes('Demande refusée'));
const [connu, inconnu] = [await (await poster({ email: 'cap@essai.test' })).text(), await (await poster({ email: 'nul@essai.test' })).text()];
verifier('même réponse pour une adresse inconnue', connu.replaceAll('cap@', 'nul@') === inconnu);
const bon = courriels().filter(m => m.to === 'cap@essai.test').at(-1).message.match(/code : (\d{8})/)[1];
for (let i = 0; i < 5; i++) await poster({ email: 'cap@essai.test', code: '11111111' });
verifier('cinq essais au plus, même avec le bon code ensuite', (await poster({ email: 'cap@essai.test', code: bon })).status !== 302);

/* ---- Écrire un texte public, réseau coupé en route ---- */
await p.screenshot({ path: join(D, 'ecrire-vide.png'), fullPage: true });
await p.fill('[name=titre]', "Départ <b>d'essai</b>");
await p.fill('[name=texte]', 'Premier jour en mer.\nDeuxième ligne <script>alert(1)</script>\n\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ');
await p.check('[value=public]');
await p.fill('[name=note]', 'La clef du coffre est dans la xylophonerie.');
await p.reload();
verifier('texte commencé retrouvé après rechargement', (await p.inputValue('[name=texte]')).startsWith('Premier jour'));
await p.click('summary'); await p.fill('[name=lieu]', 'Belle-Île'); await p.click('[data-position]');
await p.waitForFunction(() => document.querySelector('[data-coords]').textContent.includes('47.4735'));
let morceaux = 0, coupe = 0;
await p.route('**/carnet/v1/morceau*', async r => {
  morceaux++;
  if (morceaux === 2) { coupe++; return r.abort('internetdisconnected'); }
  if (morceaux === 4) { coupe++; await r.fetch(); return r.abort('connectionreset'); } // reçu par le serveur, réponse perdue
  return r.continue();
});
const [images, autres] = [p.locator('[data-fichiers]').nth(0), p.locator('[data-fichiers]').nth(1)];
await images.setInputFiles(['petite.jpg', 'grande.jpg', 'interne.jpg', 'webp.webp', 'film.mov'].map(f => join(D, f)));
await autres.setInputFiles([join(D, 'son.mp3'), join(D, 'trace.gpx')]);
await p.click('[data-voix]'); await p.waitForTimeout(1500); await p.click('[data-voix]');
await p.waitForFunction(() => [...document.querySelectorAll('.ce-info')].filter(x => x.textContent.startsWith('Reçu')).length === 8, null, { timeout: 20000 }).catch(() => {});
const infos = await p.$$eval('.ce-info', l => l.map(x => x.textContent));
verifier('huit fichiers reçus malgré deux coupures', infos.length === 8 && infos.every(x => x.startsWith('Reçu')) && coupe === 2, JSON.stringify(infos));
await p.locator('.ce-liste li').nth(2).locator('[type=checkbox]').check();
await p.locator('.ce-liste li').nth(0).locator('input[type=text]').fill('Au "large" & loin');
await p.screenshot({ path: join(D, 'ecrire.png'), fullPage: true });
let doublon = 0;
await p.route('**/carnet/v1/texte*', async r => { if (!doublon++) { await r.fetch(); return r.abort('connectionreset'); } return r.continue(); });
p.on('dialog', d => d.accept());
await p.click('[data-publier]'); await p.waitForURL(/\/20\d\d\/\d\d\//, { timeout: 12000 });
const lien = p.url();
verifier('un seul texte malgré la réponse perdue', wp('post', 'list', '--post_type=post', '--author=' + wp('user', 'get', 'zoe', '--field=ID'), '--format=count', '--post_status=publish') === '1');
const vueZoe = await p.content();
await p.screenshot({ path: join(D, 'texte-equipage.png'), fullPage: true });
verifier('l’équipage lit la note', vueZoe.includes('xylophonerie'));
verifier('l’équipage voit la position', vueZoe.includes('47.47350'));
const id = php(`echo url_to_postid('${lien}');`);
const attaches = JSON.parse(php(`echo wp_json_encode(array_map(fn($a)=>['id'=>$a->ID,'t'=>$a->post_title,'m'=>$a->post_mime_type,'u'=>wp_get_attachment_url($a->ID),'l'=>wp_get_attachment_image_url($a->ID,'large'),'o'=>wp_get_original_image_url($a->ID)], get_posts(['post_type'=>'attachment','numberposts'=>-1])));`));
const F = Object.fromEntries(attaches.map(a => [a.t.startsWith('voix') ? 'voix' : a.t, a]));

/* ---- Ce que voit le public ---- */
const visiteur = await contexte(), v = await visiteur.newPage();
await v.goto(lien); await v.waitForTimeout(500);
await v.screenshot({ path: join(D, 'texte-public.png'), fullPage: true });
const vue = await v.content();
verifier('le public lit le texte', vue.includes('Premier jour en mer') && vue.includes('Belle-Île'));
verifier('le balisage saisi reste du texte', vue.includes('&lt;script&gt;alert(1)'));
verifier('la légende garde ses guillemets', (await v.getAttribute('img[class*="wp-image"]', 'alt')) === 'Au "large" & loin');
const secrets = t => ['xylophonerie', 'interne', '47.4735'].filter(x => t.replaceAll('carnet-interne', '').includes(x));
for (const [nom, u] of Object.entries({ page: lien, accueil: '/', flux: '/feed/', 'flux du texte': lien + 'feed/', REST: '/wp-json/wp/v2/posts?_embed=1', 'REST du texte': `/wp-json/wp/v2/posts/${id}?_embed=1`, oembed: '/wp-json/oembed/1.0/embed?url=' + encodeURIComponent(lien), plan: '/wp-sitemap.xml' }))
  verifier('rien d’interne dans : ' + nom, !secrets((await lire(new URL(u, SITE))).o.toString()).length, secrets((await lire(new URL(u, SITE))).o.toString()).join());
verifier('un mot de la note ne fait pas ressortir le texte', !(await lire(SITE + '/?s=xylophonerie')).o.toString().includes(lien) && (await lire(SITE + '/wp-json/wp/v2/posts?search=xylophonerie')).o.toString() === '[]');
verifier('le titre se cherche', (await lire(SITE + '/?s=Départ')).o.toString().includes(lien));
for (const r of ['media', 'Media', 'users', 'media/' + F.interne.id, 'users/1']) verifier('REST fermé : ' + r, (await lire(`${SITE}/wp-json/wp/v2/${r}`)).s === 401);
verifier('REST fermé sans jolies adresses', (await lire(`${SITE}/?rest_route=/wp/v2/media`)).s === 401);

/* ---- Fichiers ---- */
const petite = await lire(F.petite.u), grande = await lire(F.grande.l);
verifier('photo publique lisible', petite.s === 200 && grande.s === 200 && petite.h.get('content-type') === 'image/jpeg');
verifier('photo publique sans position ni appareil', !petite.o.includes('APPAREIL-SECRET') && !petite.o.includes('Exif') && !grande.o.includes('Exif'));
verifier('l’original d’une grande photo reste à bord', F.grande.o !== F.grande.u && (await lire(F.grande.o)).s === 404);
const webp = await lire(F.webp.u); verifier('photo WebP publique, sans position', webp.s === 200 && !webp.o.includes('EXIF'));
verifier('le menu se voit', await v.locator('.carnet-menu a').first().evaluate(e => getComputedStyle(e).color === 'rgb(255, 255, 255)'));
const film = await lire(F.film.u);
verifier('vidéo sans position', film.s === 200 && !film.o.includes('47.4735'));
writeFileSync(join(D, 'film-recu.mp4'), film.o); writeFileSync(join(D, 'petite-recue.jpg'), petite.o);
execFileSync('ffmpeg', ['-loglevel', 'error', '-xerror', '-i', join(D, 'film-recu.mp4'), '-f', 'null', '-']);
execFileSync('python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).load()', join(D, 'petite-recue.jpg')]);
const bout = await lire(F.film.u, { Range: 'bytes=100-199' }), queue = await lire(F.film.u, { Range: 'bytes=-50' });
verifier('lecture par morceaux', bout.s === 206 && bout.o.equals(film.o.subarray(100, 200)) && queue.o.equals(film.o.subarray(-50)) && (await lire(F.film.u, { Range: 'bytes=999999999-' })).s === 416);
verifier('son, voix et trace lisibles', (await lire(F.son.u)).s === 200 && (await lire(F.voix.u)).s === 200 && (await lire(F.trace.u)).h.get('content-disposition').startsWith('attachment'));
verifier('photo réservée refusée au public', (await lire(F.interne.u)).s === 404 && (await lire(F.interne.l)).s === 404);
verifier('photo réservée lue par l’équipage', (await zoe.request.get(F.interne.u)).status() === 200);
for (const x of ['/wp-content/uploads/', '/wp-content/uploads/.htaccess', '/wp-content/uploads/..%2f..%2fwp-config.php', '/wp-content/uploads/carnet-envois/', '/?carnet_fichier=1'])
  verifier('chemin fermé : ' + x, [403, 404].includes((await lire(SITE + x)).s), (await lire(SITE + x)).s);

/* ---- Repasser le texte en interne ferme aussi ses fichiers ---- */
wp('post', 'update', id, '--post_status=private');
verifier('texte repassé en interne : page et photos fermées', (await lire(lien)).s === 404 && (await lire(F.petite.u)).s === 404);
verifier('texte interne absent des listes', ![(await lire(SITE + '/')).o, (await lire(SITE + '/feed/')).o, (await lire(SITE + '/wp-json/wp/v2/posts')).o].some(o => o.toString().includes('Premier jour')));
await p.goto(SITE); verifier('texte interne dans la liste de l’équipage', (await p.content()).includes('Équipage seulement'));
await p.screenshot({ path: join(D, 'accueil-equipage.png'), fullPage: true });
wp('post', 'update', id, '--post_status=publish');
verifier('puis de nouveau public', (await lire(F.petite.u)).s === 200);

/* ---- Écriture commune : le responsable complète le texte dans l'éditeur ---- */
await pc.goto(`${SITE}/wp-admin/post.php?post=${id}&action=edit`);
await pc.waitForFunction(() => window.wp?.data?.select('core/block-editor')?.getBlocks().length > 3, null, { timeout: 12000 });
const invalides = await pc.evaluate(() => { const l = []; const f = bs => bs.forEach(b => { if (!b.isValid || b.name === 'core/missing') l.push(b.name); f(b.innerBlocks); }); f(wp.data.select('core/block-editor').getBlocks()); return l; });
verifier('l’éditeur accepte tous les blocs', !invalides.length, invalides.join());
await pc.evaluate(async () => { wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false); wp.data.dispatch('core/block-editor').insertBlock(wp.blocks.createBlock('core/paragraph', { content: 'Ajout du responsable.' }), 1); await wp.data.dispatch('core/editor').savePost(); });
await pc.screenshot({ path: join(D, 'editeur.png') });
await v.goto(lien);
verifier('le texte complété cite les deux auteurs', /par Zoé et cap/.test(await v.textContent('.carnet-entete')));
verifier('la note reste interne après l’éditeur', !(await v.content()).includes('xylophonerie') && (await lire(F.interne.u)).s === 404);

/* ---- Droits de l'équipier ---- */
verifier('l’équipier n’ouvre pas les réglages', (await zoe.request.get(SITE + '/wp-admin/options-general.php')).status() === 403 && (await zoe.request.get(SITE + '/wp-admin/admin.php?page=carnet')).status() === 403);
verifier('l’équipier ouvre l’éditeur', (await zoe.request.get(`${SITE}/wp-admin/post.php?post=${id}&action=edit`)).status() === 200);
verifier('envoi fermé au public', (await fetch(SITE + '/wp-json/carnet/v1/texte', { method: 'POST' })).status === 401);
const refus = await p.goto(SITE + '/ecrire/').then(() => p.evaluate(async () => { const r = await fetch(CARNET.api + 'morceau?cle=' + '0'.repeat(8) + '-0000-0000-0000-' + '0'.repeat(12) + '&nom=x.php&debut=0&total=5', { method: 'POST', headers: { 'X-WP-Nonce': CARNET.jeton, 'Content-Type': 'application/octet-stream' }, body: '<?php' }); return r.status; }));
verifier('fichier PHP refusé', refus === 415, refus);
await p.fill('[name=titre]', 'À finir'); await p.click('[data-brouillon]'); await p.waitForURL('**/post.php*');
const idb = wp('post', 'list', '--post_status=draft', '--field=ID', '--posts_per_page=1');
await pc.goto(SITE + '/ecrire/'); verifier('brouillon commun visible des autres', (await pc.textContent('.ce-brouillons')).includes('À finir'));

wp('post', 'update', idb, '--post_status=publish');
verifier('un brouillon d’équipage ne devient pas public par mégarde', wp('post', 'get', idb, '--field=post_status') === 'private');
wp('post', 'update', idb, '--post_status=publish');
verifier('le rendre public reste possible', wp('post', 'get', idb, '--field=post_status') === 'publish');

/* ---- Archive ---- */
await pc.goto(SITE + '/wp-admin/admin.php?page=carnet');
const [tel] = await Promise.all([pc.waitForEvent('download'), pc.click('text=Télécharger')]);
await tel.saveAs(join(D, 'archive.zip'));
const noms = execFileSync('python3', ['-c', `
import sys,zipfile
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
print("\\n".join(z.namelist())); t=[n for n in z.namelist() if n.endswith("texte.html") and "Départ" in n][0]; print("PAGE", z.read(t).decode().replace("\\n"," "))`, join(D, 'archive.zip')], { encoding: 'utf8' });
verifier('archive complète', ['petite.jpg', 'grande.jpg', 'interne.jpg', 'film.mov', 'son.mp3', 'trace.gpx', 'sommaire.txt'].every(x => noms.includes(x)) && noms.includes('xylophonerie'), noms.slice(0, 1500));
verifier('la page archivée ne dépend plus du site', !noms.split('PAGE')[1].includes('/wp-content/uploads/'), noms.split('PAGE')[1].match(/.{60}wp-content\/uploads.{60}/)?.[0]);

/* ---- Trop d'essais de mot de passe, puis désactivation ---- */
const passe = () => fetch(SITE + '/wp-login.php', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: 'wordpress_test_cookie=WP%20Cookie%20check' }, body: new URLSearchParams({ log: 'cap', pwd: 'faux' }) }).then(r => r.text());
for (let i = 0; i < 10; i++) await passe();
verifier('dix erreurs ferment la porte', (await passe()).includes('Trop d'));
wp('plugin', 'deactivate', 'carnet-equipage');
verifier('extension éteinte : note et fichiers restent fermés', (await lire(lien)).s === 404 && !(await lire(F.interne.u)).h.get('content-type').startsWith('image'));
wp('plugin', 'activate', 'carnet-equipage');

const journal = dans('cat', '/tmp/php.log').split('\n').filter(l => l.includes('carnet') && !l.includes('Pas de réseau'));
verifier('aucune alerte PHP du carnet', !journal.length, journal.slice(0, 5).join('\n'));
verifier('aucune erreur JavaScript', !erreurs.length, erreurs.slice(0, 5).join('\n'));
await nav.close();
console.log(`${ok} vérifications passées, ${ko.length} en échec. Captures : ${D}`);
process.exit(ko.length ? 1 : 0);
