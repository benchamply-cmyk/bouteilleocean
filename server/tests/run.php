<?php
declare(strict_types=1);
require_once __DIR__ . '/../lib/Api.php';
require_once __DIR__ . '/../lib/Smtp.php';
require_once __DIR__ . '/../lib/Trajet.php';
require_once __DIR__ . '/../lib/Push.php';
require_once __DIR__ . '/../lib/Plan.php';

$fails = 0; $n = 0;
function check(bool $ok, string $label): void { global $fails, $n; $n++; if (!$ok) $fails++; echo ($ok ? 'ok : ' : 'ÉCHEC : ') . $label . "\n"; }

// SQLite par défaut ; BO_TEST_DSN permet de rejouer les mêmes tests sur une base MySQL vide.
$dsn = getenv('BO_TEST_DSN') ?: 'sqlite::memory:';
$mysql = str_starts_with($dsn, 'mysql:');
// Même réglage tolérant que la base d'OVH.
$store = new Store(new PDO($dsn, getenv('BO_TEST_USER') ?: null, getenv('BO_TEST_PASSWORD') ?: null, $mysql ? [PDO::MYSQL_ATTR_INIT_COMMAND => "SET SESSION sql_mode = ''"] : []));
// Base de la première version, avec une ligne : elle évolue sans rien perdre, et donne la même structure qu'une base neuve.
(new ReflectionMethod($store, 'tables'))->invoke($store);
$store->run("INSERT INTO reports (id, bottle_id, reason, created_at) VALUES ('ancien', 'b', 'gardé', 'x')");
check($store->version() === 0, 'base d\'avant la numérotation reconnue');
(new ReflectionMethod($store, 'moderation'))->invoke($store);
$store->run("INSERT INTO bottles (id, user_id, title, body, preview, shown, recipient, created_at, updated_at, once, hints, contents, visibility, place, found, suspended) VALUES ('vieille', 'u', '', '', '', 'title,from', '', 'x', 'x', 0, '[]', '{}', 'publique', 'exacte', 0, 0), ('muette', 'u', '', '', '', '', '', 'x', 'x', 0, '[]', '{}', 'publique', 'exacte', 0, 0)");
$store->migrate();
check(array_column($store->all('SELECT id, shown FROM bottles'), 'shown', 'id') == ['vieille' => 'title,from,spot,city', 'muette' => 'spot,city'], 'bouteilles d\'avant : nom du lieu et ville restent montrés');
$store->run('DELETE FROM bottles');
$store->migrate();
check($store->version() === Store::VERSION && $store->one('SELECT reason, find_id FROM reports') === ['reason' => 'gardé', 'find_id' => null], 'base mise à jour sans perte, même après une étape interrompue');
$store->run('DELETE FROM reports');
$now = 1_800_000_000;
$mails = [];
$mailUp = true;
$dir = sys_get_temp_dir() . '/bo-essais-' . bin2hex(random_bytes(4));
$media = new Media($dir);
$make = function (array $beta = [], array $more = [], ?Closure $route = null, ?Closure $plan = null, ?Closure $push = null, array $also = []) use ($store, $media, &$mails, &$mailUp, &$now): Api {
    return new Api($store, str_repeat('k', 32),
        function (string $to, string $s, string $b, ?array $file = null) use (&$mails, &$mailUp): bool { $mails[] = [$to, $s, $b, $file]; return $mailUp; },
        function () use (&$now): int { return $now; }, $media, $beta, 'contact@exemple.fr', ...['adminEmails' => ['modo@exemple.fr'], 'review' => $more, 'itinerary' => $route, 'plan' => $plan, 'push' => $push, ...$also]);
};
$api = $make();
$call = function (string $m, string $p, ?string $token = null, ?array $in = null, string $ip = '1.1.1.1') use (&$api): array {
    return $api->handle($m, $p, $token ? ['authorization' => "Bearer $token"] : [], $in === null ? '' : json_encode($in), $ip);
};
$in = function (int $days) use (&$now): string { return gmdate('Y-m-d\TH:i:s\Z', $now + $days * 86400); };
$code = function () use (&$mails): string { preg_match('/\d{6}/', end($mails)[2], $m); return $m[0]; };
$login = function (string $email) use ($call, $code): string {
    $call('POST', '/auth/code', null, ['email' => $email]);
    return $call('POST', '/auth/verify', null, ['email' => $email, 'code' => $code()])[1]['token'];
};

if ($mysql) {
    try { $store->run('INSERT INTO hits (k, at_ts) VALUES (?, 0)', [str_repeat('x', 81)]); $cut = true; } catch (PDOException) { $cut = false; }
    check(!$cut, 'texte trop long : refusé, jamais coupé en silence');
}

// ---------- Compte ----------
check($call('GET', '/health')[0] === 200, 'santé publique');
check($call('GET', '/bottles')[0] === 401, 'bouteilles refusées sans connexion');
check($call('POST', '/auth/code', null, ['email' => 'pas une adresse'])[0] === 422, 'adresse invalide refusée');
$auteur = $login('Auteur@Exemple.fr');
check($call('GET', '/me', $auteur)[1]['email'] === 'auteur@exemple.fr', 'connexion par code, adresse normalisée');
check($call('POST', '/auth/verify', null, ['email' => 'auteur@exemple.fr', 'code' => $code()])[0] === 401, 'un code ne sert qu\'une fois');
$call('PATCH', '/me', $auteur, ['name' => 'Camille']);

$call('POST', '/auth/code', null, ['email' => 'essais@exemple.fr']);
$good = $code();
for ($i = 0; $i < 5; $i++) $call('POST', '/auth/verify', null, ['email' => 'essais@exemple.fr', 'code' => $good === '000000' ? '111111' : '000000']);
check($call('POST', '/auth/verify', null, ['email' => 'essais@exemple.fr', 'code' => $good])[0] === 401, 'après 5 essais, même le bon code est refusé');
$call('POST', '/auth/code', null, ['email' => 'tard@exemple.fr']);
$first = $code();
$now += 1200;
$call('POST', '/auth/code', null, ['email' => 'tard@exemple.fr']);
check($code() === $first && str_contains(end($mails)[1], $first), 'code redemandé : le même repart, lisible dès l\'objet');
$now += 1200;
check($call('POST', '/auth/verify', null, ['email' => 'tard@exemple.fr', 'code' => " $first "])[0] === 200, 'code redemandé : le premier e-mail, en retard, marche encore');
$call('POST', '/auth/code', null, ['email' => 'tard@exemple.fr']);
check($code() !== $first, 'code utilisé : le suivant est un autre');
$now += 1801;
check($call('POST', '/auth/verify', null, ['email' => 'tard@exemple.fr', 'code' => $code()])[0] === 401, 'code expiré après 30 minutes');
$call('POST', '/auth/code', null, ['email' => 'essais@exemple.fr'], '2.2.2.1');
check($code() !== $good && $call('POST', '/auth/verify', null, ['email' => 'essais@exemple.fr', 'code' => $code()])[0] === 200, 'après trop d\'essais, un nouveau code repart');
for ($i = 0; $i < 4; $i++) $call('POST', '/auth/code', null, ['email' => 'spam@exemple.fr'], '2.2.2.2');
check($call('POST', '/auth/code', null, ['email' => 'spam@exemple.fr'], '3.3.3.3')[0] === 429, 'envois limités par adresse');

$api = $make(['proche@exemple.fr']);
$before = count($mails);
for ($i = 0; $i < 3; $i++) $answer = $call('POST', '/auth/code', null, ['email' => 'inconnu@exemple.fr']);
check($answer === [200, ['ok' => true]] && count($mails) === $before + 2 && end($mails)[1] === 'Il manque ton invitation' && !preg_match('/\d{6}/', end($mails)[2]), 'bêta : adresse non admise, aucun code ; l\'e-mail dit qu\'il manque l\'invitation, deux fois par jour au plus');
$before = count($mails);
$call('POST', '/auth/code', null, ['email' => 'proche@exemple.fr']);
check(count($mails) === $before + 1, 'bêta : adresse admise');

// Invitation : un code partagé ouvre la création de compte, et ne dépend d'aucune liste.
$ask = fn(string $email, string $invite, string $ip = '8.8.1.1'): array => $call('POST', '/auth/code', null, ['email' => $email, 'invitation' => $invite], $ip);
check($ask('ami@exemple.fr', 'ABCD-EFGH')[0] === 403, 'invitation : aucun code tant que personne n\'en a créé');
$chef = $login('modo@exemple.fr');
$proche = $login('proche@exemple.fr');
check($call('GET', '/moderation/invitation', $proche)[0] === 404 && $call('POST', '/moderation/invitation', $proche)[0] === 404 && $call('GET', '/moderation/invitation')[0] === 401, 'invitation : réservée à la modération');
$call('DELETE', '/me', $proche);
$now++;
$invite = $call('GET', '/moderation/invitation', $chef)[1]['invitation'];
check(preg_match('/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/', $invite['code']) === 1 && $invite['url'] === "https://bottle-earth.com/invitation/{$invite['code']}" && $invite['accounts'] === 0, 'invitation : code créé tout seul, avec son lien');
check($call('GET', '/moderation/invitation', $chef)[1]['invitation'] === $invite, 'invitation : le code ne change pas tout seul');
check($call('GET', '/moderation/invitation', $chef)[1]['codes']['sans'] === 2 && !str_contains((string)$store->recall('codes'), '@'), 'invitation : demandes de code comptées, sans adresse');
$before = count($mails);
foreach (range(1, 6) as $i) $wrong = $ask('ami@exemple.fr', 'ZZZZ-ZZZZ');
check($wrong[0] === 403 && $wrong[1]['error'] === 'invitation' && $ask('modo@exemple.fr', 'ZZZZ-ZZZZ')[1] === $wrong[1] && count($mails) === $before, 'invitation : code faux refusé, même réponse pour un compte connu');
check($ask('ami@exemple.fr', ' ' . strtolower(str_replace('-', ' ', $invite['code'])))[0] === 200 && count($mails) === $before + 1, 'invitation : minuscules et espaces acceptés, et les fautes de frappe ne bloquent pas l\'adresse');
$ami = $call('POST', '/auth/verify', null, ['email' => 'ami@exemple.fr', 'code' => $code()])[1]['token'];
check($call('GET', '/me', $ami)[0] === 200 && $call('GET', '/moderation/invitation', $chef)[1]['invitation']['accounts'] === 1, 'invitation : compte créé et compté');
check($call('PUT', '/moderation/invitation', $ami, ['install' => 'https://testflight.apple.com/join/Abc12345'])[0] === 404 && $call('PUT', '/moderation/invitation', $chef, ['install' => 'https://exemple.fr/join/Abc12345'])[0] === 422
    && $call('PUT', '/moderation/invitation', $chef, ['install' => 'https://testflight.apple.com/join/Abc12345'])[0] === 200 && $call('GET', '/me', $ami)[1]['install'] === 'https://testflight.apple.com/join/Abc12345', 'invitation : lien TestFlight posé par la modération, proposé aux comptes');
$now += 100 * 86400;
$api = $make(['proche@exemple.fr']);
check($call('GET', '/moderation/invitation', $chef)[1]['invitation']['code'] === $invite['code'], 'invitation : toujours valable des mois après, sur un serveur relancé');
$new = $call('POST', '/moderation/invitation', $chef)[1]['invitation'];
check($new['code'] !== $invite['code'] && $ask('autre@exemple.fr', $invite['code'], '8.8.1.2')[0] === 403, 'invitation : changer le code coupe l\'ancien');
$before = count($mails);
check($call('POST', '/auth/code', null, ['email' => 'ami@exemple.fr'], '8.8.1.2')[0] === 200 && count($mails) === $before + 1, 'invitation : un compte déjà créé se connecte encore, sans code');

// Compte simple : une adresse ou un numéro suffit, sans rien vérifier. Tout autre compte reste protégé.
$simple = function (string $id, string $invite = '', string $ip = '8.8.2.1', ?string $token = null) use ($call): array { return $call('POST', '/auth/simple', $token, ['email' => $id, 'invitation' => $invite], $ip); };
$before = count($mails);
check($simple('marin@exemple.fr')[1] === ['need' => 'invitation'] && $simple('marin@exemple.fr', 'ZZZZ-ZZZZ')[0] === 403, 'compte simple : l\'invitation est demandée à la création');
$marin = $simple(' Marin@Exemple.fr ', $new['code'])[1];
check(($marin['created'] ?? false) && $call('GET', '/me', $marin['token'])[1]['simple'] === true, 'compte simple : créé avec une adresse seule');
$back = $simple('marin@exemple.fr', 'ZZZZ-ZZZZ')[1];
check(isset($back['token']) && !isset($back['created']) && count($mails) === $before, 'compte simple : on y revient avec l\'adresse seule, sans e-mail, même avec une vieille invitation');
$tel = $simple('06 12 34 56 78', $new['code'])[1];
check($tel['email'] === '+33612345678', 'téléphone : numéro français mis au format international');
foreach (['+33 6 12 34 56 78', '0033612345678', '+33 (0)6.12.34.56.78', "06\u{00A0}12\u{202F}34-56/78"] as $way) check(isset($simple($way)[1]['token']), "téléphone : même compte avec $way");
check($simple('612345678')[0] === 422 && $simple('+33 12')[0] === 422 && $simple('pas une adresse')[1]['error'] === 'email' && $simple('+44 7911 123456', $new['code'])[1]['email'] === '+447911123456', 'téléphone : sans indicatif, refusé ; étranger, accepté');
check($call('POST', '/auth/code', null, ['email' => '+33612345678'], '8.8.2.2')[0] === 422 && $call('PATCH', '/me', $tel['token'], ['mail_news' => true])[0] === 422, 'téléphone : aucun e-mail possible');
check($simple('modo@exemple.fr')[1] === ['need' => 'code'] && $simple('ami@exemple.fr')[1] === ['need' => 'code'], 'compte simple : la modération et les comptes créés avec un code gardent leur code');
$api = $make(['proche@exemple.fr'], ['email' => 'examen@exemple.fr', 'code' => '246802']);
check($simple('examen@exemple.fr', $new['code'])[1] === ['need' => 'code'] && isset($simple('proche@exemple.fr')[1]['created']), 'compte simple : code pour l\'examinateur, pas d\'invitation pour une adresse admise');
$api = $make(['proche@exemple.fr']);
$now += 901;
check($call('PUT', '/me/password', $tel['token'], ['password' => 'mon 06 12 34 56 78'])[0] === 422 && $call('PUT', '/me/password', $tel['token'], ['password' => 'Cap au large, vent 3'])[0] === 200 && count($mails) === $before, 'téléphone : mot de passe facultatif, sans e-mail');
check($simple('0612345678')[1] === ['need' => 'password'] && $call('POST', '/auth/password', null, ['email' => '0612345678', 'password' => 'faux'], '8.8.2.3')[0] === 401
    && $call('POST', '/auth/password', null, ['email' => '06 12 34 56 78', 'password' => 'Cap au large, vent 3'], '8.8.2.3')[0] === 200, 'mot de passe choisi : il est demandé ensuite');
check($call('PUT', '/me/password', $tel['token'], ['password' => 'Un autre cap, vent 4'])[0] === 403, 'mot de passe choisi : l\'actuel est demandé pour le changer');
check($call('POST', '/auth/password', null, ['email' => 'marin@exemple.fr', 'password' => 'simple'], '8.8.2.3')[0] === 401 && $call('GET', '/me', $marin['token'])[1]['password'] === false, 'compte simple : aucun mot de passe caché');
// Un autre appareil entré avec la seule adresse ou le seul numéro ne peut ni supprimer le compte, ni en fermer l'accès.
$intrus = function (string $t) use ($call): bool { return $call('DELETE', '/me', $t)[0] === 403 && $call('PUT', '/me/password', $t, ['password' => 'Pris par un inconnu'])[0] === 403 && $call('DELETE', '/me/sessions', $t)[0] === 403; };
$old2 = $simple('marin@exemple.fr')[1]['token'];
check($intrus($old2) && $call('GET', '/me', $old2)[1]['proof'] === 'code' && $call('GET', '/me', $marin['token'])[1]['proof'] === '', 'compte simple : supprimer ou bloquer est réservé à l\'appareil qui l\'a créé');
$marin = $simple('marin@exemple.fr', '', '8.8.2.1', $marin['token'])[1];
check($call('GET', '/me', $marin['token'])[1]['proof'] === '' && $intrus($simple('marin@exemple.fr', '', '8.8.2.1', 'x' . $marin['token'])[1]['token']), 'compte simple : la confiance suit l\'appareil encore connecté, lui seul');
$sms = $simple('+44 7911 123456')[1]['token'];
check($intrus($sms) && $call('GET', '/me', $sms)[1]['proof'] === 'appareil' && $call('GET', '/me/sessions', $sms)[0] === 200, 'téléphone : même règle, sans code possible');
$call('POST', '/auth/code', null, ['email' => 'marin@exemple.fr'], '8.8.2.4');
$sure = $call('POST', '/auth/verify', null, ['email' => 'marin@exemple.fr', 'code' => $code()], '8.8.2.4')[1]['token'];
check($call('GET', '/me', $sure)[1]['proof'] === '' && $call('GET', '/me', $marin['token'])[1]['proof'] === '' && isset($simple('marin@exemple.fr')[1]['token']), 'compte simple : un code par e-mail donne confiance à un autre appareil, et l\'adresse seule ouvre toujours');
check($call('PUT', '/me/password', $marin['token'], ['password' => 'Grand voile, deux ris'])[0] === 200 && $call('GET', '/me', $old2)[0] === 401 && $call('GET', '/me', $marin['token'])[1]['simple'] === false, 'premier mot de passe : les autres appareils sont déconnectés');
$api = $make();
check($simple('nouveau@exemple.fr')[1] === ['need' => 'code'] && $simple('+33699999999')[0] === 422, 'inscription ouverte : une nouvelle adresse se prouve par un code');
$api = $make(['proche@exemple.fr']);
for ($i = 0; $i < 8; $i++) { $call('POST', '/auth/code', null, ['email' => 'proche@exemple.fr'], '8.8.2.5'); $kept = $call('POST', '/auth/verify', null, ['email' => 'proche@exemple.fr', 'code' => $code()], '8.8.2.5')[1]['token']; $now += 901; }
check($call('DELETE', '/me', $kept)[0] === 200 && isset($simple('proche@exemple.fr')[1]['created']), 'compte simple : cinq appareils de confiance au plus, le dernier supprime le compte');
$store->run("UPDATE users SET blocked = 1 WHERE email = '+447911123456'");
check($simple('+447911123456')[0] === 403, 'compte simple bloqué : fermé');
for ($i = 0; $i < 30; $i++) $simple('marin@exemple.fr', '', '8.8.2.9');
check($simple('marin@exemple.fr', '', '8.8.2.9')[0] === 429, 'compte simple : essais limités par connexion');
$store->run("DELETE FROM users WHERE email IN ('marin@exemple.fr', '+33612345678', '+447911123456', 'proche@exemple.fr')");
$store->run('DELETE FROM sessions WHERE user_id NOT IN (SELECT id FROM users)');
$store->run("UPDATE etat SET v = ? WHERE k = 'invitation'", [str_replace('-', '', $new['code']) . '|2000-01-01T00:00:00Z']);
for ($i = 0; $i < 100; $i++) $store->run("INSERT INTO users (id, email, name, next_num, blocked, created_at) VALUES (?, ?, '', 1, 0, ?)", ["plein-$i", "plein-$i@exemple.fr", $in(0)]);
check($ask('autre@exemple.fr', $new['code'], '8.8.1.3')[0] === 403, 'invitation : un code qui a servi 100 fois s\'arrête');
$store->run("DELETE FROM users WHERE id LIKE 'plein-%'");
$api = $make();
check($call('GET', '/moderation/invitation', $chef)[1] === ['invitation' => null] && $ask('libre@exemple.fr', 'ZZZZ-ZZZZ', '8.8.1.4')[0] === 200, 'invitation : sans effet une fois l\'inscription ouverte');
$call('DELETE', '/me', $chef);
$call('DELETE', '/me', $login('ami@exemple.fr'));
$lea = $login('proche@exemple.fr');

// ---------- Brouillon et jet ----------
$draft = ['title' => 'Terre <en vue>', 'body' => 'Bonjour', 'recipient' => 'Alex', 'lat' => 48.38456, 'lon' => -4.49521];
$put = fn(string $id, array $x = []) => $call('PUT', "/bottles/$id", $auteur, $x + $draft);
[$c, $b] = $put('bouteille-1');
check($c === 200 && $b['status'] === 'brouillon' && $b['num'] === null && $b['visibility'] === 'privee', 'brouillon créé, privé par défaut');
$put('bouteille-1', ['body' => 'Bonjour la mer']);
check(count($call('GET', '/bottles', $auteur)[1]['bottles']) === 1, 'renvoyer le même brouillon ne le double pas');
check($put('bouteille-x', ['lat' => 91])[0] === 422 && $put('bouteille-x', ['lon' => null])[0] === 422, 'position invalide ou incomplète refusée');
check($put('bouteille-x', ['visibility' => 'autre'])[0] === 422 && $put('bouteille-x', ['place' => 'autre'])[0] === 422, 'visibilité et précision contrôlées');
check($call('PUT', '/bottles/bouteille-1', $lea, $draft)[0] === 404, 'un autre compte ne modifie pas ma bouteille');
check($call('POST', '/bottles/bouteille-1/throw', $lea, ['opens_at' => $in(1)])[0] === 404, 'un autre compte ne jette pas ma bouteille');
$put('bouteille-vide', ['body' => '  ']);
check($call('POST', '/bottles/bouteille-vide/throw', $auteur, ['opens_at' => $in(1)])[0] === 422, 'une bouteille vide ne se jette pas');
check($call('POST', '/bottles/bouteille-1/throw', $auteur, ['opens_at' => '2099-01-01T00:00:00Z'])[0] === 422, 'durée limitée');
[$c, $b] = $call('POST', '/bottles/bouteille-1/throw', $auteur, ['opens_at' => $in(3)]);
check($c === 200 && $b['num'] === 1 && $b['status'] === 'en_mer' && preg_match('/^pour-alex-[a-z0-9]{12}$/', $b['secret']) === 1, 'jetée : numéro 1 malgré l\'échec précédent, lien secret');
$again = $call('POST', '/bottles/bouteille-1/throw', $auteur, [])[1];
check($again['secret'] === $b['secret'] && $again['arrives_at'] === $b['arrives_at'], 'jeter deux fois ne change rien');
check($put('bouteille-1', ['body' => 'autre'])[0] === 409, 'message définitif après le jet');

$dates = ['opens_at' => $in(2), 'expires_at' => $in(9)];
check(array_intersect_key($put('bouteille-dates', $dates)[1], $dates) === $dates && $put('bouteille-dates', $dates)[1]['status'] === 'brouillon', 'un brouillon garde ses dates');
check($put('bouteille-dates')[1]['opens_at'] === null, 'dates retirées du brouillon');
check($put('bouteille-dates', ['opens_at' => 'demain'])[0] === 422, 'date illisible refusée');
$call('DELETE', '/bottles/bouteille-dates', $auteur);

// ---------- Destinataire ----------
$url = '/b/' . $b['secret'];
[$c, $r] = $call('GET', $url);
check($c === 200 && $r['status'] === 'en_mer' && !isset($r['body']) && !isset($r['title']), 'avant l\'arrivée : ni titre ni message');
check(!str_contains(json_encode($r), 'exemple.fr"') || $r['contact'] === 'contact@exemple.fr' && !str_contains(json_encode($r), 'auteur@'), 'l\'adresse de l\'auteur n\'est jamais donnée');
check($r['from'] === 'Camille' && $r['lat'] === 48.3846, 'position exacte par défaut');
$now += 3 * 86400;
[, $r] = $call('GET', $url);
check($r['status'] === 'ouverte' && $r['body'] === 'Bonjour la mer', 'après l\'arrivée : message lisible');
check($call('GET', '/bottles', $auteur)[1]['bottles'][1]['status'] === 'ouverte' || $call('GET', '/bottles', $auteur)[1]['bottles'][0]['status'] === 'ouverte', 'l\'auteur voit que la bouteille est ouverte');
check($call('GET', '/b/' . str_repeat('x', 32))[0] === 404, 'lien inconnu');
$code12 = substr($b['secret'], -12);
check($call('GET', "/b/joyeux-noel-mamie-$code12")[0] === 200 && $call('GET', "/b/$code12")[0] === 200 && $call('GET', '/b/JOYEUX-' . strtoupper($code12))[0] === 200, 'les mots du lien se changent, le code suffit');
check($call('GET', '/b/pour-alex-' . strrev($code12))[0] === 404 && $call('GET', '/b/pour-alex-' . substr($code12, 1))[0] === 404, 'les mots seuls n\'ouvrent rien');
$store->run("UPDATE bottles SET secret = 'Ab_-cdefghijklmnopqrst-abcdefghi' WHERE id = 'bouteille-1'");
check($call('GET', '/b/Ab_-cdefghijklmnopqrst-abcdefghi')[0] === 200 && $call('GET', '/bottles', $auteur)[1]['bottles'][0]['id'] !== '' && in_array('Ab_-cdefghijklmnopqrst-abcdefghi', array_column($call('GET', '/bottles', $auteur)[1]['bottles'], 'secret'), true), 'un lien d\'avant ces mots marche et ne change pas');
$store->run("UPDATE bottles SET secret = ? WHERE id = 'bouteille-1'", [$code12]);

// ---------- Réponse à une bouteille privée ----------
$mine1 = fn(): array => array_values(array_filter($call('GET', '/bottles', $auteur)[1]['bottles'], fn(array $q): bool => $q['id'] === 'bouteille-1'))[0];
$rec = str_repeat('r', 32);
check($call('POST', "$url/note", null, ['receipt' => 'court', 'note' => 'Merci'])[0] === 422 && $call('POST', "$url/note", null, ['receipt' => $rec, 'note' => ' '])[0] === 422, 'réponse vide ou sans reçu refusée');
check($mine1()['words'] === 0 && $call('GET', '/bottles/bouteille-1/log', $auteur)[1]['log'] === [], 'un refus ne laisse rien');
check($call('POST', "$url/media", null, ['receipt' => $rec, 'id' => 'photo-reponse', 'kind' => 'photo', 'size' => 1000])[0] === 200 && $call('GET', '/bottles/bouteille-1/log', $auteur)[1]['log'] === [], 'réponse commencée : pas encore montrée');
check($call('POST', "$url/note", null, ['receipt' => $rec, 'note' => 'Merci ! https://exemple.fr', 'name' => 'Alex'])[0] === 200, 'le destinataire répond sans compte');
check($call('POST', "$url/note", null, ['receipt' => $rec, 'note' => 'Encore'])[0] === 409, 'une seule réponse par appareil');
$log = $call('GET', '/bottles/bouteille-1/log', $auteur)[1]['log'];
check(count($log) === 1 && $log[0]['name'] === 'Alex' && $log[0]['account'] === false && $mine1()['words'] === 1 && $mine1()['found'] === 0, 'l\'auteur lit la réponse');
check($call('GET', '/bottles/bouteille-1/log', $lea)[0] === 404 && !str_contains(json_encode($call('GET', $url)[1]), 'Merci !'), 'personne d\'autre ne la lit');
for ($i = 0; $i < 19; $i++) $last = $call('POST', "$url/note", null, ['receipt' => str_pad("autre$i", 32, 'x'), 'note' => 'x'], "3.3.3.$i")[0];
check($last === 200 && $call('POST', "$url/note", null, ['receipt' => str_repeat('z', 32), 'note' => 'x'], '4.4.4.4')[0] === 409, 'vingt réponses au plus');

// ---------- Jeter à nouveau ----------
[$c, $r2] = $call('POST', '/bottles/bouteille-1/again', $auteur, ['id' => 'encore-une-fois']);
check($c === 200 && $r2['status'] === 'brouillon' && $r2['body'] === 'Bonjour la mer' && $r2['num'] === null && $r2['secret'] === null && $r2['opens_at'] === null && $r2['found'] === 0, 'jetée à nouveau : un brouillon neuf, avec le même contenu');
check($call('POST', '/bottles/bouteille-1/again', $auteur, ['id' => 'encore-une-fois'])[1] === $r2, 'refaire la demande ne la double pas');
check($call('POST', '/bottles/bouteille-1/again', $lea, ['id' => 'vole-moi-ca'])[0] === 404 && $call('POST', '/bottles/encore-une-fois/again', $auteur, ['id' => 'depuis-brouillon'])[0] === 409, 'seulement une des miennes, déjà jetée');
check($call('PUT', '/bottles/encore-une-fois', $auteur, ['body' => 'Bonjour la mer. Je suis repassé.'] + $draft)[0] === 200 && $mine1()['body'] === 'Bonjour la mer', 'la compléter ne change pas l\'ancienne');
$call('DELETE', '/bottles/encore-une-fois', $auteur);

// ---------- Numéros stables ----------
$put('bouteille-2'); $call('POST', '/bottles/bouteille-2/throw', $auteur, []);
$call('DELETE', '/bottles/bouteille-1', $auteur);
check($call('GET', $url)[0] === 404, 'bouteille supprimée : lien coupé');
$put('bouteille-3'); $b3 = $call('POST', '/bottles/bouteille-3/throw', $auteur, [])[1];
check($b3['num'] === 3, 'supprimer la n°1 ne renumérote rien');

// ---------- Carte publique ----------
check($call('GET', '/carte')[1]['bottles'] === [], 'les bouteilles privées sont absentes de la carte');
foreach (['exacte' => [48.3846, -4.4952], 'quartier' => [48.38, -4.5], 'region' => [48.4, -4.5]] as $place => $pos) {
    $put("publique-$place", ['visibility' => 'publique', 'place' => $place, 'title' => "Trésor & $place"]);
    if ($place === 'exacte') check($call('GET', '/carte')[1]['bottles'] === [], 'un brouillon public n\'est pas encore sur la carte');
    $sec = $call('POST', "/bottles/publique-$place/throw", $auteur, ['opens_at' => $in(2)])[1]['secret'];
    $x = array_values(array_filter($call('GET', '/carte')[1]['bottles'], fn($q) => $q['place'] === $place))[0];
    check([$x['lat'], $x['lon']] === $pos, "précision « $place » respectée sur la carte");
    check([$call('GET', "/b/$sec")[1]['lat'], $call('GET', "/b/$sec")[1]['lon']] === $pos, "précision « $place » respectée par le lien");
}
$put('chasse-cachee', ['visibility' => 'publique', 'place' => 'quartier', 'shown' => [], 'title' => 'Titre caché', 'preview' => 'Sous le <phare>', 'body' => 'Le secret']);
$call('POST', '/bottles/chasse-cachee/throw', $auteur, ['opens_at' => $in(1)]);
$put('chasse-ouverte', ['visibility' => 'publique', 'shown' => ['body', 'title'], 'body' => 'Tout est lisible']);
$call('POST', '/bottles/chasse-ouverte/throw', $auteur, []);
$card = fn(string $id): array => array_values(array_filter($call('GET', '/carte')[1]['bottles'], fn($q) => $q['id'] === $id))[0];
$x = $card('chasse-cachee');
check($x['preview'] === 'Sous le <phare>' && $x['title'] === '' && $x['from'] === '' && $x['body'] === '', 'seul l\'aperçu choisi est public');
$x = $card('chasse-ouverte');
check($x['body'] === 'Tout est lisible' && $x['title'] !== '' && $x['from'] === '', 'l\'auteur peut tout montrer et cacher son nom');
check($put('bouteille-x', ['shown' => ['autre']])[0] === 422, 'élément d\'aperçu inconnu refusé');
$json = json_encode($call('GET', '/carte')[1]) . $call('GET', '/carte.kml')[1]['__raw'];
check(!str_contains($json, 'Bonjour') && !str_contains($json, 'secret') && !str_contains($json, 'caché') && !str_contains($json, $sec) && !str_contains($json, '@'), 'carte et KML : ni partie cachée, ni lien secret, ni adresse');
$raw = $call('GET', '/carte.kml')[1]['__raw'];
$doc = simplexml_load_string($raw);
check($doc !== false && count($doc->Document->Placemark) === 5, 'KML valide, 5 repères');
check(str_contains($raw, 'Trésor &amp; exacte') && str_contains($raw, '-4.4952,48.3846,0'), 'KML : texte échappé, longitude avant latitude');
$link = simplexml_load_string($call('GET', '/google-earth.kml')[1]['__raw']);
check((string)$link->NetworkLink->Link->href === 'https://bottle-earth.com/api/carte.kml', 'Google Earth : lien vers la carte, relu tout seul');
check(!str_contains($raw, 'TimeStamp') && str_contains($raw, '/images/repere.png') && (string)$doc->Document->Placemark[0]->styleUrl === '#bouteille', 'Google Earth : repère bouteille, aucune date qui masquerait un repère');
$rings = array_map(fn($p) => explode(' ', (string)$p->Polygon->outerBoundaryIs->LinearRing->coordinates), iterator_to_array($doc->Document->Folder->Placemark, false));
check(count($rings) === 3 && array_unique(array_map('count', $rings)) === [37] && $rings[0][0] === $rings[0][36], 'Google Earth : un cercle fermé par zone, aucun pour un point exact');
check(str_contains($raw, 'ouvre à partir du'), 'Google Earth : une bouteille pas encore ouvrable le dit');

// ---------- Ouverture sur place ----------
$open = fn(string $id, float $lat, float $lon, float $acc = 5, string $ip = '9.9.9.9') => $call('POST', "/carte/$id/open", null, ['lat' => $lat, 'lon' => $lon, 'accuracy' => $acc], $ip);
check($open('chasse-cachee', 48.38456, -4.49521)[0] === 409, 'pas avant la date d\'ouverture');
$now += 86400;
[$c, $o] = $open('chasse-cachee', 48.3866, -4.49521);
check($c === 403 && !preg_match('/\d/', $o['message']) && !str_contains(json_encode($o), 'secret'), 'zone approximative : hors du rayon, ni contenu ni distance');
check($open('chasse-cachee', 48.38, -4.5)[0] === 403, 'le point publié approximatif n\'ouvre pas : il faut le vrai lieu');
[$c, $o] = $open('chasse-ouverte', 48.3866, -4.49521);
check($c === 403 && str_contains($o['message'], '227 m'), 'point exact : distance annoncée');
check($open('chasse-cachee', 48.38536, -4.49521, 5)[0] === 403 && $open('chasse-cachee', 48.38536, -4.49521, 50000)[0] === 200, 'à 90 m : refusé avec un bon GPS, imprécision comptée jusqu\'à 50 m');
check($open('chasse-cachee', 48.38586, -4.49521, 50000)[0] === 403, 'une imprécision énorme n\'ouvre pas de loin');
[$c, $o] = $open('chasse-cachee', 48.38480, -4.49521);
check($c === 200 && $o['body'] === 'Le secret' && $o['title'] === 'Titre caché', 'sur place : tout se révèle');
$again = $call('POST', '/carte/chasse-cachee/open', null, ['receipt' => $o['receipt']]);
check($again[0] === 200 && $again[1]['body'] === 'Le secret' && $card('chasse-cachee')['found'] === 2, 'relue de loin avec son reçu, sans compter de nouveau');
check($call('POST', '/carte/chasse-ouverte/open', null, ['receipt' => $o['receipt']])[0] === 422, 'un reçu ne vaut que pour sa bouteille');
$open('chasse-cachee', 48.38456, -4.49521, 5, '9.9.9.8');
check($card('chasse-cachee')['found'] === 3, 'une autre personne compte');
check($call('POST', '/carte/chasse-cachee/open', null, ['lat' => 48.3])[0] === 422, 'position incomplète refusée');
check($open('bouteille-3', 48.38456, -4.49521)[0] === 404, 'une bouteille privée ne s\'ouvre pas sur place');
for ($i = 0; $i < 40; $i++) $open('chasse-cachee', 0, 0, 5, '7.7.7.7');
check($open('chasse-cachee', 48.38456, -4.49521, 5, '7.7.7.7')[0] === 429, 'essais de position limités');
check($store->one("SELECT COUNT(*) AS n FROM hits WHERE k LIKE '%7.7.7.7%'")['n'] == 0, 'aucune adresse IP en clair dans la base');
$call('POST', '/carte/chasse-ouverte/report', null, ['reason' => 'pour voir'], '8.8.8.8');
check(count(array_filter($call('GET', '/carte')[1]['bottles'], fn($q) => $q['id'] === 'chasse-ouverte')) === 1, 'signalée depuis la carte : le contact est prévenu, la bouteille reste');
$call('POST', '/carte/chasse-cachee/report', null, ['receipt' => $o['receipt']], '8.8.8.8');
check(count(array_filter($call('GET', '/carte')[1]['bottles'], fn($q) => $q['id'] === 'chasse-cachee')) === 0, 'signalée par qui l\'a ouverte : retirée aussitôt');

// ---------- Bouteille unique, date de fin, carnet et passeport ----------
$put('chasse-unique', ['visibility' => 'publique', 'once' => true]);
$call('POST', '/bottles/chasse-unique/throw', $auteur, []);
$at = ['lat' => 48.38456, 'lon' => -4.49521, 'accuracy' => 5];
check($call('POST', '/carte/chasse-unique/open', $auteur, $at)[0] === 200 && $card('chasse-unique')['found'] === 0, 'l\'auteur sur place n\'use pas sa bouteille unique');
[$c, $u] = $call('POST', '/carte/chasse-unique/open', null, $at);
check($c === 200 && $card('chasse-unique')['once'] === true, 'unique : le premier l\'ouvre');
[$c, $x] = $call('POST', '/carte/chasse-unique/open', $lea, $at);
check($c === 410 && !str_contains(json_encode($x), 'Bonjour'), 'unique : le suivant arrive trop tard');
check($call('POST', '/carte/chasse-unique/open', null, ['receipt' => $u['receipt']])[0] === 200, 'unique : le premier peut la relire');
$put('chasse-perdue', ['visibility' => 'publique', 'once' => true]);
$call('POST', '/bottles/chasse-perdue/throw', $auteur, []);
$own = str_repeat('a1', 16);
$call('POST', '/carte/chasse-perdue/open', null, $at + ['receipt' => $own]);
check($call('POST', '/carte/chasse-perdue/open', null, $at + ['receipt' => $own])[0] === 200 && $card('chasse-perdue')['found'] === 1, 'unique : réponse perdue, réessayer rouvre la même découverte');
check($call('POST', '/carte/chasse-unique/note', null, ['receipt' => 'faux', 'note' => 'x'])[0] === 403, 'carnet : réservé à qui a trouvé');
check($call('POST', '/carte/chasse-unique/note', null, ['receipt' => $u['receipt'], 'name' => 'Sam', 'note' => 'Quelle vue !'])[0] === 200, 'carnet : un mot laissé');
check($call('POST', '/carte/chasse-unique/note', null, ['receipt' => $u['receipt'], 'note' => 'encore'])[0] === 409, 'carnet : un seul mot par découverte');
$log = $call('GET', '/bottles/chasse-unique/log', $auteur)[1]['log'];
check(count($log) === 1 && $log[0]['name'] === 'Sam' && $log[0]['note'] === 'Quelle vue !', 'carnet lu par l\'auteur');
check($call('GET', '/bottles/chasse-unique/log', $lea)[0] === 404 && !str_contains(json_encode($call('GET', '/carte')[1]), 'Quelle vue'), 'carnet invisible pour les autres');
$call('DELETE', '/bottles/chasse-unique/log/' . $log[0]['id'], $auteur);
check($call('GET', '/bottles/chasse-unique/log', $auteur)[1]['log'][0]['note'] === '', 'carnet : l\'auteur retire un mot');
$call('POST', '/me/finds', $lea, ['receipts' => [$u['receipt'], 'inconnu', 5]]);
$mine = $call('GET', '/me/finds', $lea)[1]['finds'];
check(count($mine) === 1 && $mine[0]['lat'] === 48.38456 && $mine[0]['title'] !== '', 'passeport : découverte rattachée au compte');
$call('POST', '/me/finds', $auteur, ['receipts' => [$u['receipt']]]);
check($call('GET', '/me/finds', $auteur)[1]['finds'] === [], 'une découverte déjà rattachée ne change pas de main');
check($call('POST', '/carte/chasse-unique/open', $lea, ['lat' => 0, 'lon' => 0])[0] === 200, 'passeport : relire depuis son compte');
$put('chasse-breve', ['visibility' => 'publique']);
check($call('POST', '/bottles/chasse-breve/throw', $auteur, ['opens_at' => $in(3), 'expires_at' => $in(2)])[0] === 422, 'fin avant l\'ouverture : refusée');
$call('POST', '/bottles/chasse-breve/throw', $auteur, ['expires_at' => $in(2)]);
check($open('chasse-breve', 48.38456, -4.49521)[0] === 200, 'avant la fin : ouvrable');
$put('lettre-breve'); $lb = $call('POST', '/bottles/lettre-breve/throw', $auteur, ['expires_at' => $in(2)])[1];
$now += 2 * 86400;
check($open('chasse-breve', 48.38456, -4.49521)[0] === 404 && !str_contains(json_encode($call('GET', '/carte')[1]), 'chasse-breve'), 'après la fin : disparue de la carte');
check($call('GET', "/b/{$lb['secret']}")[0] === 404 && count(array_filter($call('GET', '/bottles', $auteur)[1]['bottles'], fn($q) => $q['status'] === 'finie')) === 2, 'après la fin : lien coupé, l\'auteur la garde');
$call('DELETE', '/bottles/chasse-unique', $auteur);
check($call('GET', '/me/finds', $lea)[1]['finds'][0]['title'] === '', 'bouteille supprimée : le passeport garde le lieu, pas le titre');

// ---------- Indices progressifs et parcours ----------
$put('chasse-indices', ['visibility' => 'publique', 'place' => 'region', 'hints' => [['m' => 200, 'text' => 'Regarde en bas'], ['m' => 2000, 'text' => 'Vers le port'], ['m' => 500, 'text' => ' ']]]);
$call('POST', '/bottles/chasse-indices/throw', $auteur, []);
$near = fn(string $id, float $lat, array $more = [], ?string $t = null) => $call('POST', "/carte/$id/hints", $t, ['lat' => $lat, 'lon' => -4.49521] + $more);
check($card('chasse-indices')['hints'] === 2 && !str_contains(json_encode($call('GET', '/carte')[1]), 'Vers le port'), 'indices : seul leur nombre est public');
check($near('chasse-indices', 48.5)[1] === ['hints' => [], 'next' => 2000], 'indices : rien de loin, distance du prochain');
check(array_column($near('chasse-indices', 48.482)[1]['hints'], 'text') === ['Vers le port'], 'indices : le premier en approchant');
check($near('chasse-indices', 48.36)[1] === $near('chasse-indices', 48.44)[1], 'indices : même réponse partout dans la zone montrée');
check($near('chasse-indices', 48.3855)[1]['next'] === null && count($near('chasse-indices', 48.3855)[1]['hints']) === 2, 'indices : tous à proximité');
check($put('bouteille-x', ['hints' => [['m' => 5, 'text' => 'x']]])[0] === 422 && $put('bouteille-x', ['hints' => array_fill(0, 6, ['m' => 100, 'text' => 'x'])])[0] === 422, 'indices : distance et nombre contrôlés');

$put('etape-un', ['visibility' => 'publique', 'title' => 'Départ']); $call('POST', '/bottles/etape-un/throw', $auteur, []);
check($put('etape-deux', ['visibility' => 'publique', 'after_id' => 'chasse-inconnue'])[0] === 422 && $call('PUT', '/bottles/etape-volee', $lea, ['visibility' => 'publique', 'after_id' => 'etape-un'] + $draft)[0] === 422, 'parcours : seulement après une de ses bouteilles publiées');
foreach (['etape-deux' => 'etape-un', 'etape-trois' => 'etape-deux'] as $step => $after) {
    $put($step, ['visibility' => 'publique', 'after_id' => $after, 'title' => $step, 'hints' => [['m' => 1000, 'text' => 'Indice caché']]]);
    $call('POST', "/bottles/$step/throw", $auteur, []);
}
$json = json_encode($call('GET', '/carte')[1]) . $call('GET', '/carte.kml')[1]['__raw'];
check(str_contains($json, 'etape-un') && !str_contains($json, 'etape-deux') && !str_contains($json, 'etape-trois'), 'parcours : seule la première étape est sur la carte');
check(array_column($call('GET', '/carte')[1]['bottles'], 'parcours', 'id')['etape-un'] === true && $card('chasse-indices')['parcours'] === false && $call('GET', '/carte')[1]['partial'] === false, 'parcours : le départ est annoncé sur la carte');
check($open('etape-deux', 48.38456, -4.49521)[0] === 403 && $near('etape-deux', 48.38456)[0] === 403, 'parcours : ni ouverture ni indice avant l\'étape précédente');
[$c, $e1] = $call('POST', '/carte/etape-un/open', null, $at);
check(array_column($e1['next'], 'id') === ['etape-deux'] && !str_contains(json_encode($e1), 'etape-trois') && !isset($e1['next'][0]['hints'][0]), 'parcours : ouvrir une étape montre la suivante seulement');
check($near('etape-deux', 48.38456, ['previous' => $e1['receipt']])[1]['hints'][0]['text'] === 'Indice caché', 'parcours : indices de la suite débloqués');
[$c, $e2] = $call('POST', '/carte/etape-deux/open', null, $at + ['previous' => $e1['receipt']]);
check($c === 200 && $e2['next'][0]['id'] === 'etape-trois', 'parcours : la suite s\'ouvre avec le reçu précédent');
check($call('POST', '/carte/etape-trois/open', null, $at + ['previous' => $e1['receipt']])[0] === 403, 'parcours : on ne saute pas d\'étape');
$call('POST', '/carte/etape-un/open', $lea, $at);
check($call('POST', '/carte/etape-deux/open', $lea, $at)[0] === 200, 'parcours : le compte suffit, même sur un autre appareil');
$call('DELETE', '/bottles/etape-deux', $auteur);
check($call('POST', '/carte/etape-un/open', null, ['receipt' => $e1['receipt']])[1]['next'][0]['id'] === 'etape-trois', 'parcours : une étape supprimée est remplacée par la suivante');
$call('DELETE', '/bottles/etape-un', $auteur); $call('DELETE', '/bottles/etape-trois', $auteur); $call('DELETE', '/bottles/chasse-indices', $auteur);

// ---------- Photos, voix et vidéos ----------
$send = function (string $path, string $kind, string $bytes, array $more = [], ?string $t = null) use ($call, &$api): array {
    $id = 'fichier-' . bin2hex(random_bytes(8));
    [$c, $a] = $call('POST', $path, $t, ['id' => $id, 'kind' => $kind, 'size' => strlen($bytes)] + $more);
    if ($c !== 200) return [$c, $a, $id];
    $key = $a['key'];
    foreach (str_split($bytes, 1000) as $i => $part) [$c, $a] = $api->handle('PUT', "/media/$id/$key/" . $i * 1000, [], $part);
    return [$c, $a, $id];
};
$img = imagecreatetruecolor(300, 200); imagefilledrectangle($img, 0, 0, 150, 200, (int)imagecolorallocate($img, 200, 30, 30));
ob_start(); imagejpeg($img); $jpeg = (string)ob_get_clean();
$exif = "Exif\0\0LIEU-SECRET-48.38456";
$jpeg = "\xFF\xD8\xFF\xE1" . pack('n', strlen($exif) + 2) . $exif . substr($jpeg, 2);
$box = fn(string $type, string $body): string => pack('N', strlen($body) + 8) . $type . $body;
$track = fn(string $handler, string $more = ''): string => $box('trak', $box('mdia', $box('hdlr', str_repeat("\0", 8) . $handler . str_repeat("\0", 13))) . $more);
$mp4 = fn(string $extra): string => $box('ftyp', 'isom0000') . $box('moov', $track('vide') . $extra) . $box('mdat', 'images');

$put('avec-fichiers', ['visibility' => 'publique', 'body' => '']);
check($call('POST', '/bottles/avec-fichiers/throw', $auteur, [])[0] === 422, 'ni texte ni fichier : refusée');
[$c, $a, $photo] = $send('/bottles/avec-fichiers/media', 'photo', $jpeg, [], $auteur);
check($c === 200 && $a['ready'] && !str_contains((string)file_get_contents("$dir/$photo"), 'LIEU-SECRET') && getimagesize("$dir/$photo")[0] === 300, 'photo : reçue en morceaux, métadonnées effacées');
[$c, , $film] = $send('/bottles/avec-fichiers/media', 'video', $mp4($box('udta', '+48.38-004.49/') . $box('meta', 'LIEU') . $track('meta', 'visages')), [], $auteur);
$raw = (string)file_get_contents("$dir/$film");
check($c === 200 && !str_contains($raw, '+48.38') && !str_contains($raw, 'LIEU') && !str_contains($raw, 'visages') && str_ends_with($raw, 'images'), 'vidéo : lieu effacé, images intactes');
check($send('/bottles/avec-fichiers/media', 'video', $mp4($track('meta', 'gpmd')), [], $auteur)[0] === 422, 'vidéo avec trace GPS de caméra : refusée');
check($send('/bottles/avec-fichiers/media', 'photo', str_repeat('<?php ', 50), [], $auteur)[0] === 422 && $send('/bottles/avec-fichiers/media', 'video', str_repeat('x', 500), [], $auteur)[0] === 422, 'faux fichiers refusés');
[$c, , $voix] = $send('/bottles/avec-fichiers/media', 'voix', "\x1A\x45\xDF\xA3" . str_repeat('s', 3000), [], $auteur);
check($c === 200 && count(glob("$dir/*")) === 3, 'voix reçue, fichiers refusés effacés du disque');
$bloc = fn(string $type, string $body): string => $type . pack('V', strlen($body)) . $body . (strlen($body) % 2 ? "\0" : '');
$wav = fn(string $blocs): string => 'RIFF' . pack('V', strlen($blocs) + 4) . 'WAVE' . $blocs;
$fmt = $bloc('fmt ', pack('vvVVvv', 1, 1, 16000, 32000, 2, 16));
[$c, , $son] = $send('/bottles/avec-fichiers/media', 'voix', $wav($bloc('LIST', 'INFO-LIEU-48.38') . $fmt . $bloc('data', str_repeat('s', 3000))), [], $auteur);
$raw = (string)file_get_contents("$dir/$son");
check($c === 200 && !str_contains($raw, 'LIEU') && str_ends_with($raw, 'sss') && $store->one('SELECT mime FROM media WHERE id = ?', [$son])['mime'] === 'audio/wav', 'voix WAV : reçue, métadonnées effacées, son intact');
check($send('/bottles/avec-fichiers/media', 'voix', $wav($fmt), [], $auteur)[0] === 422 && $send('/bottles/avec-fichiers/media', 'voix', substr($wav($fmt . $bloc('data', str_repeat('s', 3000))), 0, -500), [], $auteur)[0] === 422, 'WAV sans son ou coupé : refusé');
$call('DELETE', "/bottles/avec-fichiers/media/$son", $auteur);
check($call('POST', '/bottles/avec-fichiers/media', $lea, ['id' => 'fichier-lea-1', 'kind' => 'photo', 'size' => 100])[0] === 404, 'un autre compte n\'ajoute rien');
check($call('POST', '/bottles/avec-fichiers/media', $auteur, ['id' => 'fichier-geant', 'kind' => 'photo', 'size' => 99_000_000])[0] === 413, 'taille limitée');
$a = $call('POST', '/bottles/avec-fichiers/media', $auteur, ['id' => 'fichier-coupe', 'kind' => 'photo', 'size' => strlen($jpeg)])[1];
$api->handle('PUT', "/media/fichier-coupe/{$a['key']}/0", [], substr($jpeg, 0, 1000));
check($call('POST', '/bottles/avec-fichiers/throw', $auteur, [])[0] === 409, 'fichier incomplet : la bouteille attend');
check($call('POST', '/bottles/avec-fichiers/media', $auteur, ['id' => 'fichier-coupe', 'kind' => 'photo', 'size' => strlen($jpeg)])[1]['received'] === 1000, 'envoi coupé : reprise au bon endroit');
check($api->handle('PUT', '/media/fichier-coupe/' . str_repeat('0', 32) . '/1000', [], 'x')[0] === 403, 'envoi sans clé refusé');
$call('DELETE', '/bottles/avec-fichiers/media/fichier-coupe', $auteur);
$api = $make(['proche@exemple.fr']);
check($call('POST', '/bottles/avec-fichiers/throw', $auteur, [])[0] === 200, 'sans texte mais avec fichiers : jetée');
$api = $make();
$x = $card('avec-fichiers');
check((array)$x['contents'] === ['photo' => 1, 'video' => 1, 'voix' => 1] && !str_contains(json_encode($x), $photo), 'la carte dit ce qu\'elle contient, sans adresse de fichier');
[$c, $o] = $call('POST', '/carte/avec-fichiers/open', null, $at);
check(array_column($o['files'], 'kind') === ['photo', 'video', 'voix'], 'sur place : fichiers donnés, dans l\'ordre');
$url = substr($o['files'][1]['url'], 4);
[$c, $f] = $api->handle('GET', $url, ['range' => 'bytes=4-7'], '');
check($c === 200 && $f['partial'] && $f['from'] === 4 && $f['to'] === 7 && $f['__type'] === 'video/mp4', 'lecture par morceaux');
check($api->handle('GET', substr($url, 0, -4) . '0000', [], '')[0] === 404, 'adresse de fichier non signée refusée');
$now += 13 * 3600;
check($api->handle('GET', $url, [], '')[0] === 404, 'adresse de fichier périmée après quelques heures');
[$c, $r2] = $call('POST', '/bottles/avec-fichiers/again', $auteur, ['id' => 'fichiers-encore']);
$ids = $store->all("SELECT id, bottle_id FROM media WHERE bottle_id IN ('avec-fichiers', 'fichiers-encore') AND find_id IS NULL");
check($c === 200 && count($ids) === 6 && !array_filter($ids, fn(array $m): bool => !is_file("$dir/{$m['id']}")), 'jetée à nouveau : ses fichiers sont recopiés');
$call('DELETE', '/bottles/fichiers-encore', $auteur);
check(!array_filter($ids, fn(array $m): bool => is_file("$dir/{$m['id']}") !== ($m['bottle_id'] === 'avec-fichiers')), 'effacer la nouvelle garde les fichiers de l\'ancienne');
check($call('POST', '/bottles/avec-fichiers/media', $auteur, ['id' => 'fichier-tard', 'kind' => 'photo', 'size' => 100])[0] === 409, 'après le jet, rien ne s\'ajoute');
check($call('POST', '/carte/avec-fichiers/media', null, ['id' => 'fichier-inconnu', 'kind' => 'photo', 'size' => 100])[0] === 403, 'carnet : photo réservée à qui a trouvé');

// ---------- Visible ou caché, élément par élément ----------
$api = $make(['proche@exemple.fr']);
$text = "Été ici. Regarde.\n\nSECRET un\n\nFin 🐚 visible";
$parts = [['text' => "  Été ici.", 'hidden' => false], ['text' => " Regarde.\n\nSECRET un\n\n", 'hidden' => true], ['text' => "Fin 🐚 visible\n", 'hidden' => false]];
$new = ['visibility' => 'publique', 'place' => 'exacte', 'title' => 'Mon titre', 'body' => $text, 'parts' => $parts, 'shown' => ['from', 'city'], 'spot' => 'Cale SECRETE', 'city' => 'Brest', 'files_shown' => ['voile-photo-1'], 'preview' => ''];
[$c, $b] = $put('voilette', $new);
check($c === 200 && $b['parts'][0]['text'] === 'Été ici.' && $b['parts'][2]['text'] === 'Fin 🐚 visible' && implode('', array_column($b['parts'], 'text')) === $text, 'message découpé : morceaux rendus à l\'auteur, accents et blancs compris');
check($put('voile-faux', ['parts' => [['text' => 'Autre', 'hidden' => false]]] + $new)[0] === 422 && $put('voile-faux', ['parts' => [['text' => $text, 'hidden' => 1]]] + $new)[0] === 422 && $put('voile-faux', ['files_shown' => ['../x']] + $new)[0] === 422, 'découpage qui ne suit pas le message, ou illisible : refusé');
foreach (['voile-photo-1', 'voile-photo-2'] as $f) { $r = $call('POST', '/bottles/voilette/media', $auteur, ['id' => $f, 'kind' => 'photo', 'size' => strlen($jpeg)]); $api->handle('PUT', "/media/$f/{$r[1]['key']}/0", [], $jpeg); }
$call('POST', '/bottles/voilette/throw', $auteur, []);
$x = $card('voilette');
check($x['title'] === '' && $x['spot'] === '' && $x['city'] === 'Brest' && $x['body'] === '' && $x['preview'] === 'Été ici. … Fin 🐚 visible', 'avant l\'ouverture : seulement les éléments visibles');
check($x['parts'] === [['text' => 'Été ici.', 'hidden' => false], ['text' => '', 'hidden' => true], ['text' => 'Fin 🐚 visible', 'hidden' => false]], 'passage caché : sa place, jamais son texte');
check(array_column($x['files'], 'id') === ['voile-photo-1'] && $x['contents']->photo === 2 && $api->handle('GET', substr($x['files'][0]['url'], 4), [], '')[0] === 200, 'une photo visible, l\'autre seulement comptée');
$raw = json_encode($call('GET', '/carte')[1]) . $call('GET', '/carte.kml')[1]['__raw'] . $call('GET', '/bouteille/voilette')[1]['__raw'];
check(!str_contains($raw, 'SECRET') && !str_contains($raw, 'Mon titre') && !str_contains($raw, 'voile-photo-2') && str_contains($raw, 'Été ici. … Fin'), 'rien de caché dans la carte, Google Earth ni la page Google');
[$c, $x] = $call('POST', '/carte/voilette/open', null, $at);
check($c === 200 && $x['body'] === $text && count($x['files']) === 2 && $x['spot'] === 'Cale SECRETE', 'sur place : tout se découvre');
// Une app plus ancienne corrige autre chose : elle renvoie l'aperçu et les éléments tels qu'elle les a reçus.
$mine = fn(string $id): array => array_column($call('GET', '/bottles', $auteur)[1]['bottles'], null, 'id')[$id];
$call('PATCH', '/bottles/voilette', $auteur, ['preview' => $mine('voilette')['preview'], 'city' => 'Brest même']);
check($card('voilette')['parts'][1] === ['text' => '', 'hidden' => true] && $card('voilette')['spot'] === '' && $card('voilette')['city'] === 'Brest même', 'ancienne app : corriger la ville ne touche pas à ce qui est caché');
$call('PATCH', '/bottles/voilette', $auteur, ['parts' => [['text' => $text, 'hidden' => false]], 'shown' => ['title', 'spot'], 'files_shown' => []]);
$x = $card('voilette');
check($x['body'] === $text && $x['title'] === 'Mon titre' && $x['from'] === '' && $x['city'] === '' && $x['files'] === [], 'après le jet : l\'auteur montre ou cache chaque élément');
$call('PATCH', '/bottles/voilette', $auteur, ['parts' => [['text' => $text, 'hidden' => true]], 'preview' => 'Une accroche']);
check($card('voilette')['body'] === '' && $card('voilette')['preview'] === 'Une accroche' && $card('voilette')['parts'][0]['text'] === '', 'message entier caché : l\'accroche écrite à part reste');
check($call('PATCH', '/bottles/voilette', $auteur, ['parts' => [['text' => 'Autre message', 'hidden' => false]]])[0] === 422 && $mine('voilette')['body'] === $text, 'après le jet : le message lui-même ne change pas');
[, $b] = $put('voile-long', ['body' => str_repeat('mot ', 200) . 'fin', 'parts' => [['text' => str_repeat('mot ', 200), 'hidden' => false], ['text' => 'fin', 'hidden' => true]], 'files_shown' => []] + $new);
check(mb_strlen($b['preview']) === 280 && $put('voile-long', array_diff_key($b, ['parts' => 1, 'files_shown' => 1]))[1]['parts'] === $b['parts'], 'long passage visible : une ancienne app peut renvoyer le brouillon sans rien perdre');
[, $b] = $put('voile-long', ['body' => 'Réécrit', 'preview' => '', 'shown' => ['title']] + array_diff_key($b, ['parts' => 1, 'files_shown' => 1]));
check($b['parts'] === null && !in_array('spot', $b['shown'], true), 'ancienne app : message réécrit, le découpage s\'efface et rien ne se montre');
$call('DELETE', '/bottles/voile-long', $auteur); $call('DELETE', '/bottles/voilette', $auteur);

// ---------- Bouteille privée à ouvrir sur place ----------
$priv = ['visibility' => 'privee', 'onsite' => true, 'place' => 'quartier', 'reach' => 100, 'once' => true, 'hints' => [['m' => 500, 'text' => 'Sous le phare']], 'parts' => $parts, 'files_shown' => []] + $new;
$put('sur-place', $priv);
$s = $call('POST', '/bottles/sur-place/throw', $auteur, [])[1];
check($s['once'] && count($s['hints']) === 1 && $s['preview'] !== '' && $s['onsite'], 'privée sur place : indices, unique et aperçu gardés');
[$c, $x] = $call('GET', "/b/{$s['secret']}/fiche");
check($c === 200 && $x['status'] === 'a_ouvrir' && !isset($x['body']) && $x['card']['hints'] === 1 && $x['from'] === 'Camille' && !str_contains(json_encode($x), 'SECRET') && !str_contains(json_encode($x), '48.384'), 'privée sur place : le lien donne la fiche fermée, rien de caché');
$call('PATCH', '/bottles/sur-place', $auteur, ['shown' => ['title'], 'parts' => $parts, 'files_shown' => []]);
check(!str_contains(json_encode($call('GET', "/b/{$s['secret']}/fiche")[1]), 'Camille'), 'privée sur place : signature cachée, nulle part dans la fiche');
check($call('GET', "/b/{$s['secret']}")[0] === 409 && $mine('sur-place')['opened_at'] === null, 'privée sur place : une ancienne app reçoit une explication, et la bouteille reste fermée');
check(!str_contains(json_encode($call('GET', '/carte')[1]), 'sur-place') && $call('POST', '/carte/sur-place/open', null, $at)[0] === 404 && $call('POST', '/carte/sur-place/hints', null, $at)[0] === 404, 'privée sur place : introuvable sans le lien');
check($call('POST', "/b/{$s['secret']}/open", null, ['lat' => 48.5, 'lon' => -4.5])[0] === 403 && $call('POST', "/b/{$s['secret']}/hints", null, $at)[1]['hints'][0]['text'] === 'Sous le phare', 'privée sur place : trop loin refusé, indices dévoilés en approchant');
[$c, $x] = $call('POST', "/b/{$s['secret']}/open", $lea, $at);
check($c === 200 && $x['body'] === $text && $x['spot'] === 'Cale SECRETE' && $mine('sur-place')['found'] === 1, 'privée sur place : elle s\'ouvre là-bas');
check($call('POST', "/b/{$s['secret']}/open", null, ['receipt' => $x['receipt']])[0] === 200 && $call('POST', "/b/{$s['secret']}/open", null, $at)[0] === 410, 'privée unique : relue par qui l\'a ouverte, fermée aux autres');
$f = array_column($call('GET', '/me/finds', $lea)[1]['finds'], null, 'bottle_id')['sur-place'];
check($f['secret'] === $s['secret'], 'privée ouverte : le carnet en garde le lien');
$put('part-out', ['onsite' => false, 'files_shown' => []] + $priv);
$s = $call('POST', '/bottles/part-out/throw', $auteur, [])[1];
[$c, $x] = $call('GET', "/b/{$s['secret']}/fiche");
check($x['status'] === 'ouverte' && $x['body'] === $text && $x['card']['preview'] === 'Été ici. … Fin 🐚 visible' && $s['hints'] === [] && !$s['once'] && $call('GET', "/b/{$s['secret']}")[1]['body'] === $text, 'privée lisible partout : le message et ce qui s\'en voit avant de l\'ouvrir');
check($call('POST', "/b/{$s['secret']}/open", null, $at)[0] === 404, 'privée lisible partout : rien à ouvrir sur place');
$put('ancienne', ['visibility' => 'privee']);
$s = $call('POST', '/bottles/ancienne/throw', $auteur, [])[1];
check(!isset($call('GET', "/b/{$s['secret']}/fiche")[1]['card']), 'privée d\'une ancienne app : elle s\'ouvre directement, comme avant');
foreach (['sur-place', 'part-out', 'ancienne'] as $id) $call('DELETE', "/bottles/$id", $auteur);

// ---------- Fiche du lieu ----------
$api = $make(['proche@exemple.fr']);
$sheet = ['visibility' => 'publique', 'spot' => 'Plage <du> Moulin', 'city' => 'Brest', 'shown' => ['title', 'from', 'cover']];
foreach (['exacte', 'quartier', 'region'] as $place) {
    $put("lieu-$place", ['place' => $place, 'body' => 'Secret du lieu'] + $sheet);
    [$c, , $view] = $send("/bottles/lieu-$place/media", 'photo', $jpeg, ['cover' => true], $auteur);
    check($c === 200, "photo du lieu reçue ($place)");
    $call('POST', "/bottles/lieu-$place/throw", $auteur, []);
}
$x = $card('lieu-exacte');
check([$x['spot'], $x['city'], $x['cover'], (array)$x['contents']] === ['Plage <du> Moulin', 'Brest', '/api/carte/lieu-exacte/photo', []], 'fiche du lieu : nom, ville et photo sur la carte, photo non comptée dans la bouteille');
$x = $card('lieu-quartier');
check([$x['spot'], $x['city'], $x['cover']] === ['', 'Brest', null], 'zone de 1 km : la ville seulement');
$x = $card('lieu-region');
check([$x['spot'], $x['city'], $x['cover']] === ['', '', null], 'zone de 10 km : rien du lieu');
check($api->handle('GET', '/carte/lieu-exacte/photo', [], '')[1]['__type'] === 'image/jpeg' && $api->handle('GET', '/carte/lieu-quartier/photo', [], '')[0] === 404 && $api->handle('GET', '/carte/lieu-region/photo', [], '')[0] === 404, 'photo du lieu : à une adresse fixe, sauf pour une zone');
$call('PATCH', '/bottles/lieu-exacte', $auteur, ['shown' => ['title', 'from']]);
$raw = json_encode($card('lieu-exacte')) . $call('GET', '/carte.kml')[1]['__raw'] . $call('GET', '/bouteille/lieu-exacte')[1]['__raw'];
check($card('lieu-exacte')['cover'] === null && $card('lieu-exacte')['spot'] !== '' && !str_contains($raw, 'lieu-exacte/photo') && $api->handle('GET', '/carte/lieu-exacte/photo', [], '')[0] === 404, 'photo du lieu cachée par défaut : ni carte, ni Google Earth, ni page Google, ni adresse directe');
[$c, $x] = $call('POST', '/carte/lieu-exacte/open', null, $at);
check($c === 200 && $api->handle('GET', substr((string)$x['cover'], 4), [], '')[0] === 200, 'photo du lieu cachée : découverte à l\'ouverture');
check($call('PATCH', '/bottles/lieu-exacte', $auteur, ['shown' => ['tout']])[0] === 422 && $call('PATCH', '/bottles/lieu-exacte', $auteur, ['shown' => [['cover']]])[0] === 422, 'élément visible inconnu refusé');
$call('PATCH', '/bottles/lieu-exacte', $auteur, ['shown' => ['title', 'from', 'cover']]);
check($card('lieu-exacte')['cover'] !== null, 'photo du lieu : montrée quand l\'auteur le choisit');
[$c, $region] = $call('POST', '/carte/lieu-region/open', null, $at);
check($c === 200 && $region['spot'] === 'Plage <du> Moulin' && $region['files'] === [] && $api->handle('GET', substr((string)$region['cover'], 4), [], '')[0] === 200, 'zone : fiche complète une fois ouverte');
$bubbles = [];
foreach (simplexml_load_string($call('GET', '/carte.kml')[1]['__raw'])->Document->Placemark as $p) if (preg_match('#/carte/(lieu-\w+)"#', (string)$p->description, $m)) $bubbles[$m[1]] = (string)$p->description;
check(str_contains($bubbles['lieu-exacte'], 'https://bottle-earth.com/api/carte/lieu-exacte/photo') && str_contains($bubbles['lieu-exacte'], 'Plage &lt;du&gt; Moulin, Brest') && str_contains($bubbles['lieu-exacte'], 'destination=48.3846,-4.4952'), 'Google Earth : photo, lieu et itinéraire, texte échappé');
check(!str_contains($bubbles['lieu-quartier'], 'Moulin') && !str_contains($bubbles['lieu-quartier'], '<img') && str_contains($bubbles['lieu-quartier'], 'destination=48.3800,-4.5000') && !str_contains($bubbles['lieu-region'], 'Brest'), 'Google Earth : une zone ne trahit rien');
$page = $call('GET', '/bouteille/lieu-exacte');
$html = $page[1]['__raw'];
check($page[0] === 200 && str_contains($html, 'Plage &lt;du&gt; Moulin, Brest') && !str_contains($html, '<du>') && str_contains($html, '/api/carte/lieu-exacte/photo') && str_contains($html, '"latitude":48.3846'), 'page Google : lieu, photo et position, texte échappé');
check(!str_contains($html, 'Secret du lieu') && !str_contains($html, 'Camille') && !str_contains($html, '48.38456'), 'page Google : ni message caché, ni signature, ni position plus précise que la carte');
$html = $call('GET', '/bouteille/lieu-region')[1]['__raw'];
check(!str_contains($html, 'Moulin') && !str_contains($html, 'Brest') && !str_contains($html, 'latitude') && !str_contains($html, '/photo'), 'page Google : une zone ne trahit rien');
$put('lieu-suite', ['after_id' => 'lieu-exacte'] + $sheet); $call('POST', '/bottles/lieu-suite/throw', $auteur, []);
$map = $call('GET', '/sitemap.xml')[1]['__raw'];
check(simplexml_load_string($map) !== false && str_contains($map, '/bouteille/lieu-exacte<') && !str_contains($map, 'lieu-suite') && $call('GET', '/bouteille/lieu-suite')[0] === 404, 'plan du site valide, sans étape cachée de parcours');
$put('lieu-prive', ['visibility' => 'privee'] + $sheet); $call('POST', '/bottles/lieu-prive/throw', $auteur, []);
$page = $call('GET', '/bouteille/lieu-prive');
check($page[0] === 404 && str_contains($page[1]['__raw'], 'noindex') && !str_contains($call('GET', '/sitemap.xml')[1]['__raw'], 'lieu-prive'), 'page Google : rien pour une bouteille privée');
foreach (['lieu-suite', 'lieu-prive'] as $id) $call('DELETE', "/bottles/$id", $auteur);
$put('lieu-seul', ['body' => ''] + $sheet);
[, , $old] = $send('/bottles/lieu-seul/media', 'photo', $jpeg, ['cover' => true], $auteur);
[, , $new] = $send('/bottles/lieu-seul/media', 'photo', $jpeg, ['cover' => true], $auteur);
$mine = array_column($call('GET', '/bottles', $auteur)[1]['bottles'], null, 'id')['lieu-seul'];
check($mine['cover']['id'] === $new && $mine['files'] === [] && !is_file("$dir/$old"), 'photo du lieu : la nouvelle remplace l\'ancienne');
check($call('POST', '/bottles/lieu-seul/throw', $auteur, [])[0] === 422, 'une photo du lieu ne remplit pas la bouteille');
check($call('POST', '/bottles/lieu-seul/media', $auteur, ['id' => 'lieu-video', 'kind' => 'video', 'size' => 100, 'cover' => true])[0] === 422, 'photo du lieu : une photo seulement');
$put('lieu-lien', ['spot' => 'www.exemple.fr'] + $sheet);
check($call('POST', '/bottles/lieu-lien/throw', $auteur, [])[1]['error'] === 'refuse', 'nom du lieu : filtré comme les textes publics');
$call('DELETE', '/bottles/lieu-exacte', $auteur);
check($api->handle('GET', '/carte/lieu-exacte/photo', [], '')[0] === 404, 'bouteille supprimée : photo du lieu coupée');
foreach (['lieu-quartier', 'lieu-region', 'lieu-seul', 'lieu-lien'] as $id) $call('DELETE', "/bottles/$id", $auteur);
$api = $make();
check($send('/carte/avec-fichiers/media', 'photo', $jpeg, ['receipt' => $o['receipt']])[0] === 200 && $send('/carte/avec-fichiers/media', 'photo', $jpeg, ['receipt' => $o['receipt']])[0] === 422, 'carnet : une photo par découverte');
$log = $call('GET', '/bottles/avec-fichiers/log', $auteur)[1]['log'][0];
check($log['photo'] !== null && count($call('POST', '/carte/avec-fichiers/open', null, ['receipt' => $o['receipt']])[1]['files']) === 3, 'photo du carnet vue par l\'auteur seulement');
$call('DELETE', "/bottles/avec-fichiers/log/{$log['id']}", $auteur);
check(count(glob("$dir/*")) === 3, 'carnet : photo retirée du disque');
$call('DELETE', '/bottles/avec-fichiers', $auteur);
check(glob("$dir/*") === [] && $store->all('SELECT * FROM media') === [], 'bouteille supprimée : fichiers effacés');

// ---------- Bouteille jetée hors ligne ----------
$put('hors-ligne'); $drop = gmdate('Y-m-d\TH:i:s\Z', $now - 5 * 86400);
$h = $call('POST', '/bottles/hors-ligne/throw', $auteur, ['opens_at' => $in(-2), 'dropped_at' => gmdate('Y-m-d\TH:i:s', $now - 5 * 86400) . '.123Z'])[1];
check($h['thrown_at'] === $drop && $h['status'] === 'arrivee', 'envoi tardif : date du dépôt conservée');
check($call('POST', '/bottles/hors-ligne/throw', $auteur, ['opens_at' => $in(-2)])[1]['num'] === $h['num'], 'renvoi : pas de doublon');
$put('hors-futur');
check($call('POST', '/bottles/hors-futur/throw', $auteur, ['dropped_at' => '2099-01-01T00:00:00Z'])[1]['thrown_at'] === gmdate('Y-m-d\TH:i:s\Z', $now), 'date de dépôt future ignorée');

// ---------- Signalement ----------
check($call('POST', "/b/$sec/report", null, ['reason' => 'Contenu choquant'])[0] === 200, 'signalement sans compte');
check($call('GET', "/b/$sec")[0] === 404 && count($call('GET', '/carte')[1]['bottles']) === 4, 'signalée : retirée du lien et de la carte');
check(end($mails)[0] === 'contact@exemple.fr', 'le contact est prévenu');
$call('DELETE', '/bottles/publique-region', $auteur);
check(count(array_filter($call('GET', '/bottles', $auteur)[1]['bottles'], fn($q) => $q['suspended'])) === 2, 'une bouteille signalée ne peut pas être effacée par son auteur');

// ---------- Appareils connectés ----------
$here = $login('appareils@exemple.fr');
$call('POST', '/auth/code', null, ['email' => 'appareils@exemple.fr']);
$there = $call('POST', '/auth/verify', null, ['email' => 'appareils@exemple.fr', 'code' => $code(), 'device' => 'Safari · Mac<script>'])[1]['token'];
$list = fn(string $t): array => $call('GET', '/me/sessions', $t)[1]['sessions'];
check(in_array('Safari · Macscript', array_column($list($here), 'device'), true) && count(array_filter($list($here), fn($s) => $s['current'])) === 1, 'appareils connectés : nom nettoyé, appareil courant reconnu');
check(!str_contains(json_encode($list($here)), $there) && !str_contains(json_encode($call('GET', '/me/export', $here)[1]), 'token'), 'appareils connectés : aucune clé donnée');
$other = array_values(array_filter($list($there), fn($s) => $s['current']))[0]['id'];
$call('DELETE', "/me/sessions/$other", $auteur);
check($call('GET', '/me', $there)[0] === 200, 'appareil d\'un autre compte : intouchable');
$call('DELETE', "/me/sessions/$other", $here);
$gone = $call('GET', '/me', $there);
check($gone[0] === 401 && $gone[1]['error'] === 'session' && $call('GET', '/me', $here)[0] === 200, 'appareil déconnecté à distance, les autres restent');
check($call('GET', '/me')[1]['error'] === 'connexion', 'sans clé reçue : l\'appareil garde la sienne');

$web = fn(string $m, string $p, string $t, array $more = ['x-bo' => '1']): array => $api->handle($m, $p, ['cookie' => "autre=1; bo_session=$t"] + $more, '');
$call('POST', '/auth/cookie', $here, ['device' => 'Safari · Mac']);
check($api->cookie === $here, 'cookie posé à partir de la clé du site');
check($web('GET', '/auth/session', $here)[1]['member'] === true && $web('GET', '/me', $here)[1]['email'] === 'appareils@exemple.fr', 'site connecté par le cookie');
check($web('GET', '/me', $here, [])[0] === 401 && $web('GET', '/auth/session', $here, [])[1]['member'] === false, 'cookie seul, sans l\'en-tête du site : refusé');
check($api->cookie === null, 'cookie inchangé le même jour');

$start = $now;
$late = $login('tardif@exemple.fr');
for ($i = 0; $i < 4; $i++) { $now += 100 * 86400; $web('GET', '/me', $here); }
check($api->cookie === $here && $web('GET', '/me', $here)[0] === 200, 'connexion prolongée par l\'usage, cookie renouvelé');
check($call('GET', '/me', $late)[0] === 401, 'connexion inutilisée pendant 6 mois : finie');
$web('POST', '/logout', $here);
check($api->cookie === '' && $web('GET', '/auth/session', $here)[1]['member'] === false, 'déconnexion : cookie effacé');
$now = $start;
$one = $login('tardif@exemple.fr'); $two = $login('tardif@exemple.fr');
$call('DELETE', '/me/sessions', $two);
check($call('GET', '/me', $one)[0] === 401 && $call('GET', '/me', $two)[0] === 200, 'tous les autres appareils déconnectés d\'un coup');

// ---------- Mot de passe ----------
$pw = $login('passe@exemple.fr');
$try = fn(string $p, string $e = 'passe@exemple.fr', string $ip = '7.7.7.7'): array => $call('POST', '/auth/password', null, ['email' => $e, 'password' => $p, 'device' => 'Essai'], $ip);
check($try('')[0] === 401 && $try('nimporte quoi', 'personne@exemple.fr')[1] === $try('')[1], 'mot de passe : compte sans mot de passe et compte inconnu, même refus');
check($call('PUT', '/me/password', $pw, ['password' => 'court'])[0] === 422 && $call('PUT', '/me/password', $pw, ['password' => 'aaaaaaaaaaaa'])[0] === 422 && $call('PUT', '/me/password', $pw, ['password' => 'mon-passe-2027'])[0] === 422, 'mot de passe trop court, répété ou tiré de l\'adresse : refusé');
check($call('PUT', '/me/password', $pw, ['password' => 'Vent d\'ouest, force 4'])[0] === 200 && end($mails)[1] === 'Ton mot de passe Bottle Earth', 'mot de passe choisi juste après le code, e-mail envoyé');
$in2 = $try('Vent d\'ouest, force 4', ' Passe@Exemple.fr ');
check($in2[0] === 200 && $call('GET', '/me', $in2[1]['token'])[1]['password'] === true && $call('GET', '/me', $pw)[0] === 200, 'connexion par mot de passe, les autres appareils restent');
check($try('vent d\'ouest, force 4')[0] === 401, 'mot de passe presque juste : refusé');
check(!str_contains(json_encode($store->one("SELECT password FROM users WHERE email = 'passe@exemple.fr'")), 'Vent') && !str_contains(json_encode($call('GET', '/me/export', $pw)[1]), '$2y$'), 'mot de passe : empreinte seulement, absente de la copie des données');
$now += 901;
check($call('PUT', '/me/password', $pw, ['password' => 'Un autre, bien long'])[0] === 403 && $call('PUT', '/me/password', $pw, ['password' => 'Un autre, bien long', 'old' => 'faux'])[0] === 403, 'appareil resté connecté : l\'ancien mot de passe est demandé');
check($call('PUT', '/me/password', $pw, ['password' => 'Un autre, bien long', 'old' => 'Vent d\'ouest, force 4'])[0] === 200 && $call('GET', '/me', $in2[1]['token'])[0] === 401 && $call('GET', '/me', $pw)[0] === 200, 'mot de passe changé : les autres appareils sont déconnectés');
$now += 901;
for ($i = 0; $i < 10; $i++) $try('faux', ip: "8.8.8.$i");
check($try('Un autre, bien long', ip: '9.9.9.9')[0] === 429, 'essais limités par adresse e-mail');
$again = $login('passe@exemple.fr');
check($call('GET', '/me', $again)[0] === 200 && $call('PUT', '/me/password', $again, ['password' => 'Troisième mot, long'])[0] === 200, 'oubli : le code par e-mail permet d\'en choisir un autre');
$call('POST', '/auth/code', null, ['email' => 'passe@exemple.fr']);
$before = count($call('GET', '/me/sessions', $again)[1]['sessions']);
$next = $call('POST', '/auth/verify', $again, ['email' => 'passe@exemple.fr', 'code' => $code()])[1]['token'];
check($call('GET', '/me', $again)[0] === 401 && count($call('GET', '/me/sessions', $next)[1]['sessions']) === $before, 'nouvelle connexion du même appareil : elle remplace l\'ancienne');

// ---------- Fin de compte ----------
$tmp = $login('proche@exemple.fr');
$call('POST', '/logout', $tmp);
check($call('GET', '/me', $tmp)[0] === 401 && $call('GET', '/me', $lea)[0] === 200, 'déconnexion d\'un seul appareil');
$call('DELETE', '/me', $auteur);
check($call('GET', '/me', $auteur)[0] === 401 && $call('GET', '/carte')[1]['bottles'] === [], 'compte supprimé : session et bouteilles effacées');
check($store->all("SELECT * FROM finds WHERE user_id IS NULL") === [], 'compte supprimé : carnets anonymes effacés');
check($store->all('SELECT * FROM reports') === [], 'compte supprimé : signalements effacés');

// ---------- Code fixe pour l'examinateur ----------
$api = $make(['proche@exemple.fr'], ['email' => 'examen@exemple.fr', 'code' => '246802']);
$before = count($mails);
$call('POST', '/auth/code', null, ['email' => 'examen@exemple.fr'], '7.7.7.1');
check(count($mails) === $before && $call('POST', '/auth/verify', null, ['email' => 'examen@exemple.fr', 'code' => '246802'])[0] === 200, 'examen : code fixe, sans e-mail, même en bêta');
check($call('POST', '/auth/verify', null, ['email' => 'examen@exemple.fr', 'code' => '246802'])[0] === 401, 'examen : il faut redemander un code à chaque connexion');
$api = $make([], ['email' => 'modo@exemple.fr', 'code' => '246802']);
$call('POST', '/auth/code', null, ['email' => 'modo@exemple.fr'], '7.7.7.2');
check(count($mails) === $before + 1, 'examen : jamais de code fixe pour un compte de modération');
$api = $make(['proche@exemple.fr'], ['email' => '', 'code' => '']);
$call('POST', '/auth/code', null, ['email' => 'examen@exemple.fr'], '7.7.7.3');
check(count($mails) === $before + 2 && $call('POST', '/auth/verify', null, ['email' => 'examen@exemple.fr', 'code' => '246802' === $code() ? '000000' : '246802'])[0] === 401, 'examen : sans réglage, le code fixe ne marche plus');
$api = $make();

// ---------- Filtre, modération et blocage ----------
$ana = $login('ana@exemple.fr'); $bob = $login('bob@exemple.fr'); $modo = $login('modo@exemple.fr');
$call('PATCH', '/me', $ana, ['name' => 'Ana']);
$pub = ['visibility' => 'publique'] + $draft; $spot = ['lat' => 48.38456, 'lon' => -4.49521, 'accuracy' => 5];
$sea = function (string $id, string $who, array $x = []) use ($call, $pub): array { $call('PUT', "/bottles/$id", $who, $x + $pub); return $call('POST', "/bottles/$id/throw", $who, []); };
$ids = fn(?string $who = null): array => array_column($call('GET', '/carte', $who)[1]['bottles'], 'id');
foreach (['voir https://exemple.fr', 'écris à moi@exemple.com', 'exemple.com', 't.me/x', 'Porno', 'p.o.r.n.o', 'p0rn0', 'SALE  JUIFS', "e\u{301}crit : pe\u{301}de\u{301}s", "por\u{200B}no"] as $t) check(Filtre::why($t) !== null, 'refusé : ' . json_encode($t));
foreach (['Arrivé.me voilà !', 'Le phare, à 3.5 km. Au nord-est...', 'La bitte d\'amarrage et le cormoran', 'Rendez-vous à 14h30, quai n°2', 'Un Scunthorpe maritime', 'Vent de N.O., mer agitée', 'C\'est ça.Viens'] as $t) check(Filtre::why($t) === null, "accepté : $t");
foreach (['title', 'body', 'preview'] as $k) check($sea("filtre-$k", $ana, [$k => 'va sur www.exemple'])[0] === 422, "filtre : $k d'une bouteille publique");
check($sea('filtre-indice', $ana, ['hints' => [['m' => 500, 'text' => 'porno']]])[0] === 422 && $call('PATCH', '/me', $ana, ['name' => 'Porno'])[0] === 422, 'filtre : indices et signature');
check($sea('filtre-prive', $ana, ['visibility' => 'privee', 'body' => 'Regarde https://exemple.fr'])[0] === 200, 'une bouteille privée n\'est pas filtrée');

check($sea('modere-a', $ana)[0] === 200 && in_array('modere-a', $ids($bob), true), 'bouteille sur la carte');
$found = $call('POST', '/carte/modere-a/open', $bob, $spot)[1];
check($call('POST', '/carte/modere-a/note', $bob, ['receipt' => $found['receipt'], 'note' => 'www.pub.com'])[0] === 422, 'filtre : mot du carnet');
$send('/carte/modere-a/media', 'photo', $jpeg, ['receipt' => $found['receipt']]);
$call('POST', '/carte/modere-a/note', $bob, ['receipt' => $found['receipt'], 'note' => 'Mot déplaisant', 'name' => 'Bob']);
$entry = $call('GET', '/bottles/modere-a/log', $ana)[1]['log'][0];
check($entry['account'] === true, 'carnet : la personne a un compte, donc peut être bloquée');

check($call('GET', '/moderation', $ana)[0] === 404 && $call('GET', '/moderation')[0] === 401 && $call('POST', '/moderation/bouteilles/modere-a', $bob, ['action' => 'supprimer'])[0] === 404, 'modération fermée aux autres comptes');
check($call('GET', '/me', $modo)[1]['moderator'] === true && $call('GET', '/me', $ana)[1]['moderator'] === false, 'seul le compte de modération se sait modérateur');
check($call('POST', "/bottles/modere-a/log/{$entry['id']}/report", $bob, ['reason' => 'x'])[0] === 404, 'seul l\'auteur signale un mot de son carnet');
$call('POST', "/bottles/modere-a/log/{$entry['id']}/report", $ana, ['reason' => 'Insultant']);
check(str_contains(end($mails)[2], '/moderation') && $call('GET', '/bottles/modere-a/log', $ana)[1]['log'] === [] && in_array('modere-a', $ids(), true), 'mot signalé : retiré du carnet, la bouteille reste');
$q = $call('GET', '/moderation', $modo)[1];
check(count($q['notes']) === 1 && $q['notes'][0]['note'] === 'Mot déplaisant' && $q['notes'][0]['photo'] !== null && $q['notes'][0]['reports'][0]['reason'] === 'Insultant' && $q['bottles'] === [], 'modération : mot, photo et motif');
$call('POST', "/moderation/mots/{$entry['id']}", $modo, ['action' => 'garder']);
check($call('GET', '/bottles/modere-a/log', $ana)[1]['log'][0]['note'] === 'Mot déplaisant' && $call('GET', '/moderation', $modo)[1]['notes'] === [], 'mot rétabli');
$call('POST', "/bottles/modere-a/log/{$entry['id']}/report", $ana, []);
$call('POST', "/moderation/mots/{$entry['id']}", $modo, ['action' => 'supprimer']);
$e = $call('GET', '/bottles/modere-a/log', $ana)[1]['log'][0];
check($e['note'] === '' && $e['photo'] === null && glob("$dir/*") === [], 'mot supprimé avec sa photo, découverte gardée');

$call('POST', '/carte/modere-a/report', $bob, ['receipt' => $found['receipt'], 'reason' => 'Faux']);
check(!in_array('modere-a', $ids(), true) && $call('GET', '/moderation', $modo)[1]['bottles'][0]['suspended'] === true, 'bouteille signalée : dans la file de modération');
check($call('POST', '/moderation/bouteilles/modere-a', $modo, ['action' => 'autre'])[0] === 422, 'décision inconnue refusée');
$call('POST', '/moderation/bouteilles/modere-a', $modo, ['action' => 'garder']);
check(in_array('modere-a', $ids(), true) && $call('GET', '/moderation', $modo)[1]['bottles'] === [], 'bouteille rétablie');

// ---------- Droit de regard sur toutes les bouteilles publiques ----------
$sea('regard-a', $ana, ['title' => 'Mal réglée']); $sea('regard-prive', $ana, ['visibility' => 'privee']); $call('PUT', '/bottles/regard-brouillon', $ana, $pub);
check($call('GET', '/moderation/bouteilles', $ana)[0] === 404 && $call('GET', '/moderation/bouteilles')[0] === 401, 'toutes les bouteilles : réservées à la modération');
$all = array_column($call('GET', '/moderation/bouteilles', $modo)[1]['bottles'], null, 'id');
check(($all['regard-a']['from'] ?? '') === 'Ana' && !isset($all['regard-prive']) && !isset($all['regard-brouillon']), 'toutes les bouteilles : publiques, sans les privées ni les brouillons');
check($call('POST', '/moderation/bouteilles/regard-prive', $modo, ['action' => 'supprimer'])[0] === 404 && $call('POST', '/moderation/bouteilles/regard-brouillon', $modo, ['action' => 'supprimer'])[0] === 404 && $store->one("SELECT COUNT(*) AS n FROM bottles WHERE id IN ('regard-prive', 'regard-brouillon')")['n'] == 2, 'privée non signalée ou brouillon : hors de portée');
check($call('POST', '/moderation/bouteilles/regard-a', $bob, ['action' => 'supprimer'])[0] === 404 && in_array('regard-a', $ids(), true), 'un membre ne supprime pas la bouteille d\'un autre');
check($call('POST', '/moderation/bouteilles/regard-a', $modo, ['action' => 'supprimer', 'motif' => 'config'])[0] === 200 && !in_array('regard-a', $ids(), true) && end($mails)[0] === 'ana@exemple.fr' && str_contains(end($mails)[2], 'mal configurée'), 'supprimée sans signalement : l\'auteur reçoit le motif');
$d = $call('GET', '/moderation', $modo)[1]['decisions'];
$d = array_values(array_filter($d, fn(array $x): bool => $x['label'] === 'Mal réglée'))[0] ?? [];
check($d === ['at' => $d['at'] ?? '', 'action' => 'supprimer', 'item' => 'bouteille', 'label' => 'Mal réglée', 'motif' => 'config', 'moderator' => 'modo@exemple.fr', 'author' => 'Ana'], 'trace : qui a supprimé quoi, et pourquoi');
$call('DELETE', '/bottles/regard-prive', $ana); $call('DELETE', '/bottles/regard-brouillon', $ana);

// ---------- Motifs, avis à l'auteur et retrait ----------
$mail = function (string $to) use (&$mails): array { return array_values(array_filter($mails, fn(array $m): bool => $m[0] === $to)); };
$report = fn(string $ip, array $x, ?string $who = null) => $call('POST', '/carte/motif-ana/report', $who, $x, $ip)[1];
$visit = fn(string $ip) => $call('POST', '/carte/motif-ana/open', null, $spot, $ip)[1]['receipt'];
$sea('motif-ana', $ana, ['title' => 'Phare']);
$got = array_map($visit, ['6.0.0.1', '6.0.0.2', '6.0.0.3', '6.0.0.4']);
check($report('6.0.0.9', ['kind' => 'danger'])['removed'] === false, 'motif grave sans être venu : prévient, ne retire pas');
check($report('6.0.0.1', ['kind' => 'pub', 'receipt' => $got[0]])['removed'] === false && $report('6.0.0.1', ['kind' => 'pub', 'receipt' => $got[1]])['removed'] === false && $report('6.0.0.2', ['kind' => 'pub', 'receipt' => $got[1]])['removed'] === false, 'motif léger : deux personnes ne suffisent pas');
check($report('6.0.0.2', ['kind' => 'pub', 'receipt' => $got[2]])['removed'] === false, 'une même connexion ne compte qu\'une fois');
$before = count($mail('ana@exemple.fr'));
check($report('6.0.0.3', ['kind' => 'pub', 'receipt' => $got[2], 'reason' => 'mots de la personne'], $bob)['removed'] === true && !in_array('motif-ana', $ids(), true), 'motif léger : retirée à la troisième personne venue');
$last = $mail('ana@exemple.fr')[$before];
check(count($mail('ana@exemple.fr')) === $before + 1 && str_contains($last[2], 'Phare') && str_contains($last[2], 'Publicité') && str_contains($last[2], 'contact@exemple.fr') && !str_contains($last[2], 'mots de la personne'), 'auteur prévenu : motif et recours, sans le texte du signalement');
$row = array_column($call('GET', '/bottles', $ana)[1]['bottles'], null, 'id')['motif-ana'];
check($row['suspended'] && $row['motif'] === 'pub', 'motif visible dans « Mes bouteilles »');
$q = $call('GET', '/moderation', $modo)[1];
check(in_array('danger', array_column($q['bottles'][0]['reports'], 'kind'), true) && $q['stats'][0]['label'] === 'Nouveaux comptes' && $q['stats'][0]['total'] >= 3, 'modération : motifs et chiffres de la semaine');
$call('POST', '/moderation/bouteilles/motif-ana', $modo, ['action' => 'garder']);
check(end($mails)[0] === 'bob@exemple.fr' && str_contains(end($mails)[2], 'reste en ligne') && str_contains($mail('ana@exemple.fr')[$before + 1][1], 'de retour'), 'décision : auteur et personne qui a signalé prévenus');
check($report('6.0.0.4', ['kind' => 'illegal', 'receipt' => $got[3]])['removed'] === false && in_array('motif-ana', $ids(), true), 'gardée par la modération : plus retirée sans décision');
$call('POST', '/moderation/bouteilles/motif-ana', $modo, ['action' => 'supprimer', 'motif' => 'illegal']);
check(str_contains(end($mails)[2], 'illégal') && end($mails)[0] === 'ana@exemple.fr' && !in_array('motif-ana', array_column($call('GET', '/bottles', $ana)[1]['bottles'], 'id'), true), 'supprimée : l\'auteur reçoit le motif choisi');
foreach (range(1, 4) as $i) {
    $sea("retrait-$i", $ana);
    $r = $call('POST', "/carte/retrait-$i/open", null, $spot, '6.1.0.1')[1]['receipt'];
    check($call('POST', "/carte/retrait-$i/report", null, ['kind' => 'danger', 'receipt' => $r], '6.1.0.1')[1]['removed'] === ($i < 4), $i < 4 ? "motif grave sur place : retrait n° $i" : 'trois retraits par jour et par connexion, pas plus');
}
$store->run("DELETE FROM reports WHERE bottle_id LIKE 'retrait-%'"); $store->run("DELETE FROM finds WHERE bottle_id LIKE 'retrait-%'"); $store->run("DELETE FROM bottles WHERE id LIKE 'retrait-%'");

// ---------- Conditions ----------
check($call('GET', '/me', $ana)[1]['terms'] === false && $call('POST', '/me/terms', $ana, ['terms' => '2000-01-01'])[0] === 409, 'conditions : à accepter, dans leur version actuelle');
$call('POST', '/me/terms', $ana, ['terms' => Api::TERMS]);
check($call('GET', '/me', $ana)[1]['terms'] === true, 'conditions acceptées');
$shared = (string)file_get_contents(__DIR__ . '/../../core/textes.ts');
check(str_contains($shared, "TERMS = '" . Api::TERMS . "'") && array_filter(array_keys(Api::MOTIFS), fn(string $k): bool => !str_contains($shared, "id: '$k', label: tr('" . str_replace("'", "\\'", Api::MOTIFS[$k]) . "')")) === [], 'même version et mêmes motifs que le site et l\'app');

$call('PUT', '/bottles/mod-photo', $ana, $pub);
$send('/bottles/mod-photo/media', 'photo', $jpeg, [], $ana);
$t = $call('POST', '/bottles/mod-photo/throw', $ana, [])[1];
check($t['held'] === true && !in_array('mod-photo', $ids(), true) && $call('POST', '/carte/mod-photo/open', $bob, $spot)[0] === 404, 'inscription ouverte : une bouteille avec photo attend l\'accord');
$call('POST', '/moderation/bouteilles/mod-photo', $modo, ['action' => 'garder']);
check(in_array('mod-photo', $ids(), true), 'accord donné : elle paraît');
$call('POST', '/moderation/bouteilles/mod-photo', $modo, ['action' => 'supprimer']);
check(!in_array('mod-photo', array_column($call('GET', '/bottles', $ana)[1]['bottles'], 'id'), true) && glob("$dir/*") === [], 'bouteille supprimée par la modération, fichiers compris');

check($call('POST', '/blocks', $bob, ['bottle_id' => 'modere-a'])[1] === ['ok' => true, 'hidden' => ['modere-a']] && !in_array('modere-a', $ids($bob), true) && in_array('modere-a', $ids(), true), 'auteur bloqué : ses bouteilles disparaissent pour qui le bloque');
check($call('POST', '/carte/modere-a/open', $bob, ['receipt' => $found['receipt']])[0] === 404, 'auteur bloqué : bouteille déjà ouverte non plus');
$sea('modere-b', $bob);
check(!in_array('modere-b', $ids($ana), true), 'blocage dans les deux sens');
$list = $call('GET', '/blocks', $bob)[1]['blocks'];
check(count($list) === 1 && $list[0]['label'] === 'Ana' && $call('GET', '/blocks', $ana)[1]['blocks'] === [], 'liste des personnes bloquées, visible de soi seul');
$call('DELETE', "/blocks/{$list[0]['id']}", $ana);
check(count($call('GET', '/blocks', $bob)[1]['blocks']) === 1, 'on ne retire que ses propres blocages');
$call('DELETE', "/blocks/{$list[0]['id']}", $bob);
check(in_array('modere-a', $ids($bob), true), 'blocage retiré');
$e = $call('GET', '/bottles/modere-a/log', $ana)[1]['log'][0]['id'];
check($call('POST', '/blocks', $ana, ['find_id' => $e])[0] === 200 && $call('GET', '/bottles/modere-a/log', $ana)[1]['log'] === [] && !in_array('modere-a', $ids($bob), true), 'bloquer depuis le carnet : ses mots et ses accès disparaissent');
check($call('POST', '/blocks', $ana, ['bottle_id' => 'modere-a'])[0] === 422, 'on ne se bloque pas soi-même');
$anon = $call('POST', '/carte/modere-a/open', null, $spot)[1];
$e = $call('GET', '/bottles/modere-a/log', $ana)[1]['log'][0];
check($e['account'] === false && $call('POST', '/blocks', $ana, ['find_id' => $e['id']])[0] === 409, 'sans compte : pas de blocage, et c\'est dit');

$uid = $store->one("SELECT id FROM users WHERE email = 'bob@exemple.fr'")['id'];
$call('POST', "/moderation/comptes/$uid", $modo, ['blocked' => true]);
check($call('GET', '/me', $bob)[0] === 401 && !in_array('modere-b', $ids(), true) && count($call('GET', '/moderation', $modo)[1]['blocked']) === 1, 'compte bloqué : déconnecté, bouteilles retirées');
$call('POST', "/moderation/comptes/$uid", $modo, ['blocked' => false]);
check(in_array('modere-b', $ids(), true), 'compte débloqué');
$modoId = $store->one("SELECT id FROM users WHERE email = 'modo@exemple.fr'")['id'];
check($call('POST', "/moderation/comptes/$modoId", $modo, ['blocked' => true])[0] === 409, 'la modération ne se bloque pas elle-même');
$call('DELETE', '/me', $ana);
check($store->all('SELECT * FROM blocks') === [], 'compte supprimé : blocages effacés');

// ---------- Surveillance ----------
$works = false;
$sick = new Api($store, str_repeat('k', 32), function () use (&$works): bool { return $works; }, function () use (&$now): int { return $now; }, $media);
$ask = fn(): array => $sick->handle('POST', '/auth/code', [], (string)json_encode(['email' => 'panne' . random_int(1, 99999) . '@exemple.fr']), '6.6.6.6');
check($ask()[0] === 502 && $sick->handle('GET', '/health', [], '')[1]['mail'] === false, 'e-mail en panne : visible par la surveillance');
$works = true; $ask();
check($sick->handle('GET', '/health', [], '')[1] === ['ok' => true, 'service' => 'bouteille-ocean', 'base' => Store::VERSION, 'mail' => true, 'signed' => null], 'e-mail rétabli');

// ---------- Relais Netlify ----------
require_once __DIR__ . '/../lib/Relay.php';
$b64 = fn(string $x): string => rtrim(strtr(base64_encode($x), '+/', '-_'), '=');
$sign = function (string $key, array $claims, string $alg = 'HS256') use ($b64): string {
    $x = $b64(json_encode(['alg' => $alg, 'typ' => 'JWT'])) . '.' . $b64(json_encode($claims));
    return "$x." . $b64(hash_hmac('sha256', $x, $key, true));
};
$ok = ['iss' => 'netlify', 'exp' => $now + 60];
$via = fn(string $sig, array $more = []) => Relay::clientIp('phrase', ['x-nf-sign' => $sig] + $more, '10.0.0.1', $now);
check($via($sign('phrase', $ok), ['x-nf-client-connection-ip' => '5.5.5.5']) === '5.5.5.5', 'relais signé : adresse du visiteur retenue');
check($via($sign('phrase', $ok)) === '10.0.0.1', 'relais signé sans adresse : celle de la connexion');
check($via($sign('autre', $ok)) === null && $via($sign('phrase', ['exp' => $now - 1] + $ok)) === null && $via($sign('phrase', ['iss' => 'x'] + $ok)) === null && $via($sign('phrase', $ok, 'none')) === null && $via('') === null, 'signature fausse, expirée ou absente : refusé');
check(Relay::clientIp('', ['x-nf-client-connection-ip' => '5.5.5.5'], '10.0.0.1', $now) === '10.0.0.1', 'sans relais configuré : adresse annoncée ignorée');

// ---------- Envoi par la boîte e-mail ----------
$fake = <<<'PHP'
$s = stream_socket_server('tcp://127.0.0.1:0'); echo stream_socket_get_name($s, false), "\n";
$c = stream_socket_accept($s, 10); $say = fn(string $l) => fwrite($c, "$l\r\n"); $say('220 pret'); $data = false; $body = '';
while (($l = fgets($c)) !== false) {
    $l = rtrim($l, "\r\n");
    if ($data) { if ($l === '.') { $data = false; $say('250 recu'); } else $body .= "$l\n"; continue; }
    if (str_starts_with($l, 'EHLO')) { fwrite($c, "250-serveur\r\n250 AUTH LOGIN\r\n"); }
    elseif ($l === 'AUTH LOGIN') { $say('334 '); fgets($c); $say('334 '); $say(base64_decode(rtrim((string)fgets($c))) === 'bon' ? '235 ok' : '535 non'); }
    elseif ($l === 'DATA') { $data = true; $say('354 va'); }
    elseif ($l === 'QUIT') break;
    else $say('250 ok');
}
echo $body;
PHP;
$through = function (string $password, ?array $file = null) use ($fake): array {
    $p = proc_open([PHP_BINARY, '-r', $fake], [1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    $ok = (new Smtp('tcp://' . trim((string)fgets($pipes[1])), 'contact@exemple.fr', $password))->send('lea@exemple.fr', 'Été', "Bonjour Léa\n.\nfin", $file);
    $got = (string)stream_get_contents($pipes[1]);
    proc_close($p);
    return [$ok, $got];
};
[$ok, $got] = $through('bon');
check($ok && str_contains($got, 'To: <lea@exemple.fr>') && base64_decode(explode("\n\n", $got, 2)[1]) === "Bonjour Léa\n.\nfin", 'boîte e-mail : message remis en entier');
$bytes = random_bytes(400_000);
[$ok, $got] = $through('bon', ['name' => 'a.pdf', 'type' => 'application/pdf', 'data' => $bytes]);
preg_match('/boundary="([^"]+)"/', $got, $m);
$parts = explode("--$m[1]", $got);
check($ok && count($parts) === 4 && $parts[3] === "--\n" && base64_decode(explode("\n\n", $parts[1], 2)[1]) === "Bonjour Léa\n.\nfin" && str_contains($parts[2], 'filename="a.pdf"') && base64_decode(explode("\n\n", $parts[2], 2)[1]) === $bytes, 'boîte e-mail : fichier joint remis en entier');
$log = ini_set('error_log', '/dev/null');
check($through('faux') === [false, ''] && !(new Smtp('tcp://127.0.0.1:1', 'contact@exemple.fr', 'x'))->send('a@exemple.fr', 's', 't'), 'boîte e-mail : mot de passe refusé ou serveur absent, l\'envoi simple prend le relais');

// L'état de la boîte : le repli marche, mais il doit se voir.
$box = function (?string $password, string $act = 'send') use ($fake, $store, &$now, &$plain): bool {
    $p = $password === null ? null : proc_open([PHP_BINARY, '-r', $fake], [1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    $smtp = $p === null ? null : new Smtp('tcp://' . trim((string)fgets($pipes[1])), 'contact@exemple.fr', $password);
    $b = new Boite($store, $smtp, function () use (&$plain): bool { $plain++; return true; }, function () use (&$now): int { return $now; });
    $r = $act === 'send' ? $b->send('lea@exemple.fr', 's', 't') : ($b->verify($act) ?? true);
    if ($p !== null) { proc_terminate($p); proc_close($p); }
    return $r;
};
$signed = fn(): ?bool => $sick->handle('GET', '/health', [], '')[1]['signed'];
$plain = 0;
check($box('bon') && $plain === 0 && $signed() === true, 'boîte acceptée : e-mail signé, sans repli');
check($box('faux') && $plain === 1 && $signed() === false, 'mot de passe refusé : le repli envoie, et la surveillance le voit');
check($box('bon') && $signed() === true, 'boîte rétablie : l\'alerte s\'arrête');
$box('faux', 'v1');
check($signed() === false && $plain === 1, 'contrôle après une mise en ligne : mot de passe refusé vu sans envoyer d\'e-mail');
$box('bon', 'v1');
check($signed() === false, 'pas de nouvel essai avant 30 minutes');
$now += 1801; $box('bon', 'v1');
check($signed() === true, 'nouvel essai après 30 minutes de panne');
$now += 1801; $box('faux', 'v1');
check($signed() === true, 'boîte en marche : un contrôle par jour');
$box('faux', 'v2');
check($signed() === false, 'nouvelle mise en ligne : contrôlée aussitôt');
check($box(null) && $plain === 2 && $signed() === false, 'sans mot de passe : l\'envoi simple, signalé');
ini_set('error_log', (string)$log);

@rmdir($dir);
// ---------- Nouvelles à l'auteur ----------
$nina = $login('nina@exemple.fr');
$sea('nouvelle-1', $nina, []);
$here = ['lat' => $store->one("SELECT lat FROM bottles WHERE id = 'nouvelle-1'")['lat'], 'lon' => $store->one("SELECT lon FROM bottles WHERE id = 'nouvelle-1'")['lon'], 'accuracy' => 5];
$open = fn(string $ip): array => $call('POST', '/carte/nouvelle-1/open', null, $here, $ip)[1];
$open('9.1.1.1'); $now += 700; $api->news();
$heard = fn(): array => array_values(array_filter($mail('nina@exemple.fr'), fn(array $m): bool => $m[1] === 'Des nouvelles de ta bouteille'));
check($heard() === [] && $call('GET', '/me', $nina)[1]['mail_news'] === false, 'nouvelles : aucun e-mail sans accord');
check($call('PATCH', '/me', $nina, ['mail_news' => true])[1]['mail_news'] === true, 'nouvelles : e-mails demandés');
$now += 700; $api->news();
check($heard() === [], 'nouvelles : rien sur ce qui précède le choix');
$r = $open('9.1.1.2')['receipt']; $api->news();
$call('POST', '/carte/nouvelle-1/note', null, ['receipt' => $r, 'note' => 'Merci pour la vue']);
$now += 700; $api->news(); $api->news();
check(count($heard()) === 1 && str_contains($heard()[0][2], 'trouvée 2 fois') && str_contains($heard()[0][2], 'laissé un mot') && !str_contains($heard()[0][2], 'Merci pour la vue'), 'nouvelles : un seul e-mail, sans le mot');
check($call('GET', '/bottles', $nina)[1]['bottles'][0]['words'] === 1, 'nouvelles : nombre de mots');
$open('9.1.1.3'); $now += 700; $api->news();
check(count($heard()) === 1, 'nouvelles : une fois par jour au plus');
$now += 86400; $api->news();
check(count($heard()) === 2, 'nouvelles : la suite le lendemain');
$call('DELETE', '/me', $nina);
check($call('GET', '/apple-app-site-association')[0] === 404, 'liens de l\'app : absents sans équipe Apple');

// ---------- Bouteille privée à ouvrir sur place : réponse, et nouveau jet ----------
$lou = $login('lou@exemple.fr');
$sea('sur-place-01', $lou, ['visibility' => 'privee', 'onsite' => true, 'recipient' => 'Sam', 'body' => 'Dedans', 'parts' => [['text' => 'Dedans', 'hidden' => true]], 'files_shown' => []]);
$spot = $store->one("SELECT lat, lon FROM bottles WHERE id = 'sur-place-01'"); $spot = ['lat' => (float)$spot['lat'], 'lon' => (float)$spot['lon'], 'accuracy' => 5];
$link = $call('GET', '/bottles', $lou)[1]['bottles'][0]['secret'];
$word = ['receipt' => str_repeat('q', 40), 'name' => 'Sam', 'note' => 'Merci'];
check($call('POST', "/b/$link/note", null, $word)[0] === 403, 'privée sur place : pas de réponse sans l\'avoir ouverte');
check($call('POST', "/b/$link/open", null, $spot + ['receipt' => $word['receipt']])[1]['body'] === 'Dedans' && $call('POST', "/b/$link/note", null, $word)[0] === 200, 'privée sur place : ouverte, puis réponse');
check(array_column($call('GET', '/bottles/sur-place-01/log', $lou)[1]['log'], 'note') === ['Merci'], 'privée sur place : réponse lue par l\'auteur');
$store->run("INSERT INTO media (id, bottle_id, user_id, kind, mime, size, received, ready, rank_no) SELECT 'fichier-a', id, user_id, 'photo', 'image/jpeg', 3, 3, 1, 0 FROM bottles WHERE id = 'sur-place-01'");
$store->run("INSERT INTO media (id, bottle_id, user_id, kind, mime, size, received, ready, rank_no) SELECT 'fichier-b', id, user_id, 'photo', 'image/jpeg', 3, 3, 1, 1 FROM bottles WHERE id = 'sur-place-01'");
is_dir($dir) || mkdir($dir);
foreach (['fichier-a', 'fichier-b'] as $f) file_put_contents("$dir/$f", 'abc');
$store->run("UPDATE bottles SET files_shown = '[\"fichier-b\"]' WHERE id = 'sur-place-01'");
$redo = $call('POST', '/bottles/sur-place-01/again', $lou, ['id' => 'sur-place-02'])[1];
check($redo['onsite'] === true && $redo['files_shown'] === array_column($store->all("SELECT id FROM media WHERE bottle_id = 'sur-place-02' AND rank_no = 1"), 'id') && $redo['files_shown'] !== ['fichier-b'], 'jeter à nouveau : ce qui était visible le reste, sur les copies');
$call('DELETE', '/me', $lou); @rmdir($dir);

// ---------- Notification immédiate ----------
$sent = []; $answer = true; $had = $api;
$api = $make(push: function (string $d, string $t, string $x, array $data, string $g) use (&$sent, &$answer): ?bool { $sent[] = [$d, $t, $x, $data]; return $answer; });
$ines = $login('ines@exemple.fr'); $phone = str_repeat('ab', 32);
$sea('sonne-0001', $ines, ['title' => 'Phare', 'shown' => ['title']]);
$at = $store->one("SELECT lat, lon FROM bottles WHERE id = 'sonne-0001'") + ['accuracy' => 5];
$at = ['lat' => (float)$at['lat'], 'lon' => (float)$at['lon']] + $at;
$ring = function (string $ip) use ($call, &$api, $at, &$sent): array { $sent = []; $r = $call('POST', '/carte/sonne-0001/open', null, $at, $ip); $api->ringAll(); return $r; };
$ring('9.2.0.1');
check($sent === [], 'notification : rien sans téléphone inscrit');
check($call('PUT', '/me/phone', $ines, ['device' => 'x'])[0] === 422 && $call('PUT', '/me/phone', null, ['device' => $phone])[0] === 401 && $call('PUT', '/me/phone', $ines, ['device' => $phone])[1] === ['on' => true], 'notification : téléphone inscrit, avec un compte');
$r = $ring('9.2.0.2')[1]['receipt'];
check(count($sent) === 1 && $sent[0][0] === $phone && str_contains($sent[0][2], 'Phare') && $sent[0][3] === ['page' => 'mienne', 'id' => 'sonne-0001'], 'notification : bouteille trouvée');
$sent = []; $api->ringAll();
check($sent === [], 'notification : une seule fois');
$call('POST', '/carte/sonne-0001/open', null, $at + ['receipt' => $r], '9.2.0.2'); $api->ringAll();
check($sent === [], 'notification : relire ne sonne pas');
$call('POST', '/carte/sonne-0001/open', $ines, $at, '9.2.0.3'); $api->ringAll();
check($sent === [], 'notification : l\'auteur ne se prévient pas lui-même');
$call('POST', '/carte/sonne-0001/note', null, ['receipt' => $r, 'note' => 'Très secret']); $api->ringAll();
check(count($sent) === 1 && $sent[0][1] === 'Tu as une réponse' && !str_contains(json_encode($sent, JSON_UNESCAPED_UNICODE), 'secret'), 'notification : réponse, sans son texte');
$sea('sonne-0002', $ines, ['title' => 'Pour Paul', 'visibility' => 'privee']);
$secret = $store->one("SELECT secret FROM bottles WHERE id = 'sonne-0002'")['secret'];
$sent = []; $call('GET', "/b/$secret"); $call('GET', "/b/$secret"); $api->ringAll();
check(count($sent) === 1 && $sent[0][1] === 'Ta bouteille est ouverte' && !str_contains($sent[0][2], 'Paul'), 'notification : bouteille privée ouverte par son lien, une fois, sans son titre');
$sent = []; $call('POST', "/b/$secret/note", null, ['receipt' => str_repeat('z', 40), 'name' => 'Paul', 'note' => 'Reçue']); $api->ringAll();
check(count($sent) === 1 && $sent[0][1] === 'Tu as une réponse', 'notification : réponse à une bouteille privée');
$sea('sonne-0003', $ines, ['title' => 'Pour Léa', 'visibility' => 'privee', 'onsite' => true]);
$secret = $store->one("SELECT secret FROM bottles WHERE id = 'sonne-0003'")['secret'];
$sent = []; $call('POST', "/b/$secret/open", null, $at + ['receipt' => str_repeat('y', 40)]); $api->ringAll();
check(count($sent) === 1 && $sent[0][1] === 'Ta bouteille est trouvée' && !str_contains($sent[0][2], 'Léa'), 'notification : bouteille privée ouverte sur place, sans son titre');
$answer = null; $ring('9.2.0.4');
check(count($sent) === 2 && $call('PUT', '/me/phone', $ines, ['device' => $phone])[1] === ['on' => false], 'notification en panne : un second essai, puis l\'app cherche elle-même');
$answer = true; $ring('9.2.0.5');
check($call('PUT', '/me/phone', $ines, ['device' => $phone])[1] === ['on' => true], 'notification rétablie');
$other = $login('ivo@exemple.fr'); $call('PUT', '/me/phone', $other, ['device' => $phone]); $ring('9.2.0.6');
check($sent === [], 'notification : un téléphone, un seul compte');
$call('PUT', '/me/phone', $ines, ['device' => $phone]); $answer = false; $ring('9.2.0.7'); $answer = true; $ring('9.2.0.8');
check($sent === [], 'notification : téléphone disparu, oublié');
$call('PUT', '/me/phone', $ines, ['device' => $phone]); $call('POST', '/logout', $ines); $ring('9.2.0.9');
check($sent === [] && $store->one('SELECT session FROM phones') === null, 'notification : plus rien après la déconnexion');
$api = $had;
check($call('PUT', '/me/phone', $other, ['device' => $phone])[1] === ['on' => false], 'sans clé Apple : l\'app cherche elle-même');
$ec = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']); openssl_pkey_export($ec, $pem);
$apns = new Push($store, $pem, 'ABC123DEFG', 'DEF123GHIJ', 'app', function () use (&$now): int { return $now; });
$un = fn(string $v): string => (string)base64_decode(strtr($v, '-_', '+/'));
$int = function (string $n): string { $n = ltrim($n, "\0"); if (ord($n[0]) > 127) $n = "\0$n"; return "\x02" . chr(strlen($n)) . $n; };
$good = true;
// Plusieurs signatures : leur longueur varie, et les zéros de tête doivent revenir.
for ($k = 0; $k < 300; $k++) {
    $store->remember('apns', ''); [$h, $p, $s] = explode('.', $jwt = $apns->token());
    $rs = $int(substr($un($s), 0, 32)) . $int(substr($un($s), 32));
    $good = $good && strlen($un($s)) === 64 && openssl_verify("$h.$p", "\x30" . chr(strlen($rs)) . $rs, openssl_pkey_get_details($ec)['key'], OPENSSL_ALGO_SHA256) === 1 && json_decode($un($p), true) === ['iss' => 'DEF123GHIJ', 'iat' => $now];
}
check($good, 'jeton Apple : signature valable');
$now += 600; $same = $apns->token(); $now += 2000;
check($same === $jwt && $apns->token() !== $jwt, 'jeton Apple : gardé, puis renouvelé avant une heure');
check(Push::verdict(200, '') === true && Push::verdict(410, 'Unregistered') === false && Push::verdict(400, 'BadDeviceToken') === false && Push::verdict(403, 'InvalidProviderToken') === null && Push::verdict(0, '') === null, 'réponses d\'Apple');

// ---------- Correction, limites, copie des données et vitesse ----------
$rex = $login('rex@exemple.fr');
$sea('a-corriger', $rex, []);
$fix = fn(array $x, ?string $who = null) => $call('PATCH', '/bottles/a-corriger', $who ?? $rex, $x);
$was = $call('GET', '/bottles', $rex)[1]['bottles'][0];
[$c, $x] = $fix(['preview' => 'Nouvel aperçu', 'expires_at' => $in(10), 'body' => 'Autre message', 'title' => 'Autre titre']);
check($c === 200 && $x['preview'] === 'Nouvel aperçu' && $x['expires_at'] === $in(10) && $x['body'] === $was['body'] && $x['title'] === $was['title'], 'correction : aperçu et fin changent, jamais le message');
check($fix(['expires_at' => null])[1]['expires_at'] === null && $fix([])[1]['preview'] === 'Nouvel aperçu', 'correction : fin retirée, le reste gardé');
check($fix(['expires_at' => $in(-1)])[0] === 422 && $fix(['preview' => 'voir https://exemple.fr'])[0] === 422, 'correction : date passée et lien refusés');
check($fix(['preview' => 'x'], $login('autre-rex@exemple.fr'))[0] === 404, 'correction : réservée à l\'auteur');
$store->run("UPDATE bottles SET reviewed_at = 'x' WHERE id = 'a-corriger'");
$fix(['expires_at' => $in(5)]); $kept = $store->one("SELECT reviewed_at FROM bottles WHERE id = 'a-corriger'")['reviewed_at'];
$fix(['preview' => 'Encore un']);
check($kept === 'x' && $store->one("SELECT reviewed_at FROM bottles WHERE id = 'a-corriger'")['reviewed_at'] === null, 'correction : un aperçu nouveau peut de nouveau être retiré');
$store->run("UPDATE bottles SET suspended = 1 WHERE id = 'a-corriger'");
check($fix(['preview' => 'x'])[0] === 409, 'correction : pas pendant une vérification');
$store->run("UPDATE bottles SET suspended = 0 WHERE id = 'a-corriger'");
$call('PUT', '/bottles/un-brouillon', $rex, $draft);
check($call('PATCH', '/bottles/un-brouillon', $rex, ['preview' => 'x'])[0] === 409, 'correction : un brouillon s\'enregistre autrement');

// Après le jet : précision, fiche du lieu, indices et présence sur Google.
$now += 90_000;
@mkdir($dir);
$open_at = fn(string $id, float $lat): array => $call('POST', "/carte/$id/open", $ana, ['lat' => $lat, 'lon' => -4.49521, 'accuracy' => 5]);
$sea('a-reprendre', $rex, ['place' => 'exacte', 'spot' => 'Chez moi', 'city' => 'Brest', 'hints' => [['m' => 500, 'text' => 'Faute']]]);
$redo = fn(array $x) => $call('PATCH', '/bottles/a-reprendre', $rex, $x);
$store->run("UPDATE bottles SET reviewed_at = 'x' WHERE id = 'a-reprendre'");
[$c, $x] = $redo(['place' => 'region', 'spot' => 'Le port', 'city' => 'Le Conquet', 'hints' => [['m' => 1000, 'text' => 'Juste']], 'google' => false, 'lat' => 1, 'lon' => 2, 'body' => 'x', 'reach' => 10000]);
check($c === 200 && [$x['place'], $x['spot'], $x['city'], $x['google'], $x['hints']] === ['region', 'Le port', 'Le Conquet', false, [['m' => 1000, 'text' => 'Juste']]], 'correction : précision, fiche du lieu, indices et Google');
check([$x['lat'], $x['lon'], $x['body'], $x['reach']] === [48.38456, -4.49521, 'Bonjour', 50], 'correction : jamais le vrai point, le message ni la distance');
check($store->one("SELECT reviewed_at FROM bottles WHERE id = 'a-reprendre'")['reviewed_at'] === null, 'correction : un indice nouveau peut de nouveau être signalé');
$x = $card('a-reprendre');
check([$x['lat'], $x['spot'], $x['city']] === [48.4, '', ''], 'correction : la carte suit la nouvelle précision');
check($redo(['hints' => [['m' => 500, 'text' => 'porno']]])[0] === 422 && $redo(['spot' => 'www.exemple.fr'])[0] === 422 && $redo(['place' => 'autre'])[0] === 422 && $redo(['place' => null])[1]['place'] === 'region', 'correction : mêmes refus qu\'au jet');
[$c, $a] = $send('/bottles/a-reprendre/media', 'photo', $jpeg, ['cover' => true], $rex);
$held = $store->one("SELECT held FROM bottles WHERE id = 'a-reprendre'")['held'];
check($c === 200 && (int)$held === 1 && str_contains(end($mails)[2], 'photo du lieu'), 'correction : photo du lieu acceptée, vue avant de paraître quand l\'inscription est ouverte');
check($call('POST', '/bottles/a-reprendre/media', $rex, ['id' => 'fichier-cache', 'kind' => 'photo', 'size' => 100])[0] === 409, 'correction : aucun autre fichier après le jet');
$cover = $store->one("SELECT id FROM media WHERE bottle_id = 'a-reprendre'")['id'];
$call('POST', '/bottles/a-reprendre/media', $rex, ['id' => 'photo-en-route', 'kind' => 'photo', 'size' => 100, 'cover' => true]);
check($store->one('SELECT ready FROM media WHERE id = ?', [$cover]) !== null, 'correction : l\'ancienne photo reste tant que la nouvelle n\'est pas arrivée');
check($call('DELETE', "/bottles/a-reprendre/media/$cover", $rex)[0] === 200 && $store->one('SELECT id FROM media WHERE id = ?', [$cover]) === null, 'correction : photo du lieu retirée');
$call('DELETE', '/bottles/a-reprendre', $rex);

// Distance d'ouverture et présence sur Google.
$sea('ouvre-de-loin', $rex, ['reach' => 1000]);
check($open_at('ouvre-de-loin', 48.3926)[0] === 200 && $open_at('ouvre-de-loin', 48.3946)[0] === 403 && $card('ouvre-de-loin')['reach'] === 1000, 'distance d\'ouverture : 1 km choisi par l\'auteur');
check(str_contains($call('GET', '/bouteille/ouvre-de-loin')[1]['__raw'], 'à moins de 1 km'), 'distance d\'ouverture : annoncée sur la page publique');
check($call('PUT', '/bottles/un-brouillon', $rex, ['reach' => 200] + $draft)[0] === 422 && $call('PUT', '/bottles/un-brouillon', $rex, ['google' => 'non'] + $draft)[0] === 422, 'distance et Google : valeurs contrôlées');
// De partout : au choix de l'auteur, pour une publique que chacun peut ouvrir.
$mia = $login('mia@exemple.fr');
$call('POST', '/carte/ouvre-de-loin/open', $mia, ['lat' => 48.38456, 'lon' => -4.49521, 'accuracy' => 5]);
$sea('de-partout', $rex, ['reach' => 0]);
$loin = $call('POST', '/carte/de-partout/open', $mia, []);
check($loin[0] === 200 && $loin[1]['far'] === true && $loin[1]['body'] === 'Bonjour' && $card('de-partout')['reach'] === 0, 'de partout : ouverte sans position');
$mine = array_column($call('GET', '/me/finds', $mia)[1]['finds'], 'far', 'bottle_id');
check($mine['de-partout'] === true && $mine['ouvre-de-loin'] === false, 'de partout : le carnet de bord sait que personne ne s\'est déplacé');
check($call('POST', '/carte/de-partout/open', $mia, ['receipt' => $loin[1]['receipt']])[1]['far'] === true && (int)$card('de-partout')['found'] === 1, 'de partout : relire ne compte pas deux fois');
check($call('POST', '/carte/de-partout/open', null, ['lat' => 48.38456, 'lon' => -4.49521, 'accuracy' => 5])[1]['far'] === false, 'de partout : quelqu\'un sur place compte comme un passage');
check(str_contains($call('GET', '/bouteille/de-partout')[1]['__raw'], 'se lit de partout') && str_contains($call('GET', '/carte.kml')[1]['__raw'], 'se lit de partout'), 'de partout : annoncé sur la page publique et dans Google Earth');
$sea('ailleurs-loin', $rex, ['lat' => -30.0, 'lon' => 150.0]);
check($call('POST', '/carte/ailleurs-loin/open', $mia, ['lat' => -30.0, 'lon' => 150.0, 'accuracy' => 5])[0] === 409, 'vitesse impossible toujours refusée entre deux passages sur place');
$sea('lointaine', $rex, ['lat' => -30.0, 'lon' => 150.0, 'reach' => 0]);
check($call('POST', '/carte/lointaine/open', $mia, [])[0] === 200, 'de partout : la vitesse entre deux bouteilles ne compte pas');
$sea('unique-partout', $rex, ['reach' => 0, 'once' => true]);
check($card('unique-partout')['reach'] === 100 && $call('POST', '/carte/unique-partout/open', $mia, [])[0] === 422, 'unique : jamais de partout');
foreach (['de-partout', 'ailleurs-loin', 'lointaine', 'unique-partout'] as $id) $call('DELETE', "/bottles/$id", $rex);
$sea('hors-google', $rex, ['google' => false]);
$public = $call('GET', '/sitemap.xml')[1]['__raw'] . $call('GET', '/carte.kml')[1]['__raw'];
check(!str_contains($public, 'hors-google') && str_contains($public, 'ouvre-de-loin') && $call('GET', '/bouteille/hors-google')[0] === 404 && $card('hors-google')['num'] > 0, 'hors de Google : ni recherche ni Google Earth, mais sur la carte');
$sea('unique-prise', $rex, ['once' => true]); $open_at('unique-prise', 48.38456);
check(str_contains($call('GET', '/carte.kml')[1]['__raw'], 'Bouteille unique, déjà ouverte'), 'Google Earth : une bouteille unique déjà prise le dit');

// Itinéraire : calculé par Google, jusqu'à la position montrée seulement.
$sea('avec-chemin', $rex, ['place' => 'region']);
$here = ['lat' => 48.4, 'lon' => -4.6];
check($call('POST', '/carte/avec-chemin/route', null, $here)[0] === 404 && $call('GET', '/config')[1]['route'] === false, 'itinéraire : absent sans clé');
$asked = []; $answer = ['line' => 'abc', 'm' => 1200, 's' => 900];
$plain = $api;
$api = $make([], [], function (array $from, array $to, bool $walk) use (&$asked, &$answer): ?array { $asked[] = [$from, $to, $walk]; if ($answer === false) throw new RuntimeException('clé refusée'); return $answer; });
check($call('POST', '/carte/avec-chemin/route', null, $here + ['walk' => true]) === [200, $answer] && $call('GET', '/config')[1]['route'] === true, 'itinéraire : donné à qui le demande');
check([$asked[0][0], $asked[0][1]['lat'], $asked[0][2]] === [$here, 48.4, true], 'itinéraire : une zone ne livre jamais le vrai point');
check($call('POST', '/carte/avec-chemin/route', null, ['lat' => 'x'])[0] === 422 && $call('POST', '/carte/inconnue-ici/route', null, $here)[0] === 404, 'itinéraire : position et bouteille contrôlées');
$answer = null; $none = $call('POST', '/carte/avec-chemin/route', null, $here);
$answer = false; $log = ini_set('error_log', '/dev/null'); $down = $call('POST', '/carte/avec-chemin/route', null, $here); ini_set('error_log', (string)$log);
check([$none[0], $none[1]['error'], $down[0]] === [404, 'sans_chemin', 503] && !str_contains($down[1]['message'], 'clé'), 'itinéraire : aucun chemin et refus de Google distingués');
$answer = ['line' => 'abc', 'm' => 1, 's' => 1];
for ($i = 0; $i < 28; $i++) $last = $call('POST', '/carte/avec-chemin/route', null, $here)[0];
check($last === 429 && $call('POST', '/carte/avec-chemin/route', null, $here, '9.9.9.1')[0] === 200, 'itinéraire : 30 par heure et par connexion');
for ($i = 0; $i < 270; $i++) $last = $call('POST', '/carte/avec-chemin/route', null, $here, '9.8.' . intdiv($i, 20) . '.1')[0];
check($last === 429 && str_contains($call('POST', '/carte/avec-chemin/route', null, $here, '9.7.7.7')[1]['message'], 'aujourd\'hui'), 'itinéraire : 300 par jour en tout, sous le quota gratuit de Google');
check(Trajet::parse('{"routes":[{"distanceMeters":1200,"duration":"900s","polyline":{"encodedPolyline":"abc"}}]}') === ['line' => 'abc', 'm' => 1200, 's' => 900] && Trajet::parse('{}') === null, 'itinéraire : réponse de Google lue');
try { Trajet::parse('{"error":{"message":"API key not valid"}}'); $threw = false; } catch (RuntimeException) { $threw = true; }
check($threw, 'itinéraire : clé refusée reconnue');
$api = $plain;
$call('DELETE', '/bottles/avec-chemin', $rex);

// Recherche d'adresse : Photon et les liens courts de Google sont imités, rien ne sort de la machine.
$feature = fn(array $p, array $at = [-99.1332, 19.4326]): array => ['geometry' => ['coordinates' => $at], 'properties' => $p];
$mx = $feature(['type' => 'house', 'street' => 'Avenida Madero', 'housenumber' => '17', 'postcode' => '06000', 'city' => 'México', 'country' => 'Mexique', 'countrycode' => 'MX']);
$fetched = []; $reply = [json_encode(['features' => [$mx, $mx, $feature(['name' => 'Brest', 'type' => 'city', 'country' => 'France', 'countrycode' => 'FR', 'extent' => [-4.57, 48.46, -4.42, 48.35]], [-4.49, 48.39]), $feature(['name' => 'Faux'], [0, 95]), $feature([])]]), []];
$plain = $api;
$api = new Api($store, str_repeat('k', 32), fn() => true, function () use (&$now): int { return $now; }, $media, places: new Lieux(function (string $url) use (&$fetched, &$reply): array { $fetched[] = $url; return is_array($reply[$url] ?? null) ? $reply[$url] : $reply; }));
$r = $call('POST', '/lieux', null, ['q' => 'madero 17 & méxico', 'lang' => 'fr']);
check($r[0] === 200 && $r[1]['places'] === [['lat' => 19.4326, 'lon' => -99.1332, 'label' => 'Avenida Madero 17', 'detail' => '06000 México, Mexique', 'km' => 0.6], ['lat' => 48.39, 'lon' => -4.49, 'label' => 'Brest', 'detail' => 'France', 'km' => 12.2]], 'adresse : réponses lisibles, sans doublon ni position impossible');
check(str_contains($fetched[0], 'q=madero+17+%26+m%C3%A9xico') && str_starts_with($fetched[0], 'https://photon.komoot.io/api/?'), 'adresse : mots envoyés tels quels, sans autre donnée');
check(Lieux::parse(json_encode(['features' => [$feature(['street' => 'Rue de Siam', 'housenumber' => '12', 'countrycode' => 'FR'])]]))[0]['label'] === '12 Rue de Siam', 'adresse : numéro avant la rue en France');
check($call('POST', '/lieux', null, ['q' => 'ab'])[0] === 422 && $call('POST', '/lieux', null, ['q' => ['x']])[0] === 422 && $call('POST', '/lieux', null, ['q' => str_repeat('a', 201)])[0] === 422, 'adresse : texte contrôlé');
$long = 'https://www.google.com/maps/place/Z%C3%B3calo/@19.4,-99.1,17z/data=!3d19.4326!4d-99.1332';
$reply['https://maps.app.goo.gl/AbCd1234'] = ['', ['HTTP/1.1 302 Found', "Location: $long"]];
$reply['https://goo.gl/maps/Vieux99'] = ['', ['location: https://consent.google.com/m?continue=' . urlencode($long) . '&gl=FR']];
$reply['https://maps.app.goo.gl/Ailleurs1'] = ['', ['Location: http://127.0.0.1/secret']];
check($call('POST', '/lieux', null, ['link' => 'https://maps.app.goo.gl/AbCd1234'])[1] === ['url' => $long] && $call('POST', '/lieux', null, ['link' => 'https://goo.gl/maps/Vieux99'])[1] === ['url' => $long], 'lien court : adresse complète, même derrière la page de cookies');
$opened = count($fetched);
check($call('POST', '/lieux', null, ['link' => 'https://maps.app.goo.gl/Ailleurs1'])[0] === 404 && count($fetched) === $opened + 1, 'lien court : une autre adresse n\'est jamais ouverte');
check($call('POST', '/lieux', null, ['link' => 'http://127.0.0.1/x'])[0] === 422 && $call('POST', '/lieux', null, ['link' => 'https://maps.app.goo.gl.exemple.fr/AbCd'])[0] === 422 && count($fetched) === $opened + 1, 'lien court : seuls ceux de Google Maps sont acceptés');
$reply = [false, []]; $log = ini_set('error_log', '/dev/null'); $down = $call('POST', '/lieux', null, ['q' => 'Brest']); ini_set('error_log', (string)$log);
check($down[0] === 503 && str_contains($down[1]['message'], 'Touche la carte'), 'adresse : service en panne, la carte reste proposée');
$reply = ['{"features":[]}', []];
check($call('POST', '/lieux', null, ['q' => 'introuvable'])[1] === ['places' => []], 'adresse : rien trouvé');
for ($i = 0; $i < 200; $i++) $last = $call('POST', '/lieux', null, ['q' => 'Brest'], '7.7.7.7')[0];
check($last === 200 && $call('POST', '/lieux', null, ['q' => 'Brest'], '7.7.7.7')[0] === 429 && $call('POST', '/lieux', null, ['q' => 'Brest'], '7.7.7.8')[0] === 200, 'adresse : 200 par heure et par connexion');
$api = $plain;

// Brouillon sans choix, et réglages sans effet.
$x = $call('PUT', '/bottles/sans-choix', $rex, ['visibility' => null, 'place' => null, 'google' => false, 'reach' => 10000] + $draft)[1];
check($x['visibility'] === null && $x['place'] === null, 'brouillon : un choix pas encore fait le reste');
$x = $call('PUT', '/bottles/sans-choix', $rex, ['visibility' => null, 'place' => null] + $draft)[1];
check($x['google'] === false && $x['reach'] === 10000, 'brouillon : une app plus ancienne n\'efface pas les nouveaux réglages');
check($call('POST', '/bottles/sans-choix/throw', $rex, [])[0] === 422, 'jet refusé sans savoir pour qui');
$call('PUT', '/bottles/sans-choix', $rex, ['visibility' => 'publique', 'place' => null] + $draft);
check($call('POST', '/bottles/sans-choix/throw', $rex, [])[0] === 422, 'jet refusé sans position montrée choisie');
$x = $sea('devenue-privee', $rex, ['visibility' => 'privee', 'once' => true, 'preview' => 'x', 'hints' => [['m' => 500, 'text' => 'Rien']]])[1];
check([$x['once'], $x['preview'], $x['hints']] === [false, '', []], 'privée : ni indice, ni aperçu, ni unique gardés sans effet');
check($sea('tout-visible', $rex, ['shown' => ['body'], 'preview' => 'oublié'])[1]['preview'] === '', 'tout le message visible : l\'aperçu masqué ne part pas');
foreach (['ouvre-de-loin', 'hors-google', 'unique-prise', 'sans-choix', 'devenue-privee', 'tout-visible'] as $id) $call('DELETE', "/bottles/$id", $rex);
@rmdir($dir);
$now += 90_000;

[$c, $all] = $call('GET', '/me/export', $rex);
check($c === 200 && $all['account']['email'] === 'rex@exemple.fr' && count($all['bottles']) === 2 && !str_contains(json_encode($all), 'token'), 'copie des données : compte et bouteilles');
check($call('GET', '/me/export')[0] === 401 && !str_contains(json_encode($all), 'auteur@exemple.fr'), 'copie des données : seulement les siennes');

for ($i = 1; $i <= 30; $i++) { $call('PUT', "/bottles/en-nombre-$i", $rex, $draft); $last = $call('POST', "/bottles/en-nombre-$i/throw", $rex, [])[0]; }
$call('PUT', '/bottles/en-nombre-31', $rex, $draft);
check($last === 200 && $call('POST', '/bottles/en-nombre-31/throw', $rex, [])[0] === 429 && $call('POST', '/bottles/en-nombre-1/throw', $rex, [])[0] === 200, 'limite : 30 bouteilles par jour, une demande répétée ne compte pas');
$now += 86401;
check($call('POST', '/bottles/en-nombre-31/throw', $rex, [])[0] === 200, 'limite : elle part le lendemain');
for ($i = 1; $i < 100; $i++) $call('PUT', "/bottles/brouillon-$i", $rex, $draft);
check($call('PUT', '/bottles/brouillon-100', $rex, $draft)[0] === 422 && $call('PUT', '/bottles/brouillon-1', $rex, $draft)[0] === 200, 'limite : 100 brouillons, ceux d\'avant se modifient');
$store->run("INSERT INTO media (id, bottle_id, find_id, user_id, kind, mime, size, received, ready, rank_no) SELECT 'gros-fichier', 'brouillon-1', NULL, id, 'video', '', 199999000, 0, 0, 0 FROM users WHERE email = 'rex@exemple.fr'");
check($call('POST', '/bottles/brouillon-2/media', $rex, ['id' => 'petit-fichier', 'kind' => 'photo', 'size' => 2000])[0] === 413, 'limite : 200 Mo par compte');

$loin = $login('loin@exemple.fr');
$sea('au-loin-un', $loin, ['lat' => 48.0, 'lon' => -4.0]); $sea('au-loin-deux', $loin, ['lat' => 16.0, 'lon' => -61.0]); $sea('au-loin-trois', $loin, ['lat' => 48.01, 'lon' => -4.0]);
$fast = $login('fast@exemple.fr');
$go = fn(string $id, float $lat, float $lon, array $x = []) => $call('POST', "/carte/$id/open", $fast, ['lat' => $lat, 'lon' => $lon, 'accuracy' => 5] + $x, '6.6.6.6');
check($go('au-loin-un', 48.0, -4.0)[0] === 200 && $go('au-loin-trois', 48.01, -4.0)[0] === 200, 'vitesse : deux bouteilles proches s\'ouvrent à la suite');
$now += 3600;
check($go('au-loin-deux', 16.0, -61.0)[0] === 409 && $call('GET', '/me/finds', $fast)[1]['finds'][1]['bottle_id'] !== 'au-loin-deux', 'vitesse : 6 000 km en une heure, refusé');
$now += 8 * 3600;
check($go('au-loin-deux', 16.0, -61.0)[0] === 200, 'vitesse : après un vol, acceptée');
$slow = $login('slow@exemple.fr'); $now += 3 * 86400;
$late = fn(string $id, float $lat, float $lon, int $ago) => $call('POST', "/carte/$id/open", $slow, ['lat' => $lat, 'lon' => $lon, 'accuracy' => 5, 'at' => gmdate('Y-m-d\TH:i:s\Z', $now - $ago)], '6.6.6.7')[0];
check($late('au-loin-un', 48.0, -4.0, 2 * 86400) === 200 && $late('au-loin-deux', 16.0, -61.0, 3600) === 200, 'vitesse : passages sans réseau comparés à leur heure réelle');

// ---------- Durées de conservation et bilan ----------
$cyd = $login('cyd@exemple.fr');
$sea('ancienne', $cyd, []);
$store->run("UPDATE bottles SET expires_at = ? WHERE id = 'ancienne'", [gmdate('Y-m-d\TH:i:s\Z', $now)]);
$before = count($mails);
$api->daily(); $api->daily();
check(count($mails) === $before + 1 && end($mails)[0] === 'contact@exemple.fr' && str_contains(end($mails)[2], 'Nouveaux comptes : '), 'bilan de la semaine : un seul e-mail');
$now += 364 * 86400; $api->daily();
check($store->one("SELECT id FROM bottles WHERE id = 'ancienne'") !== null, 'bouteille finie : gardée un an');
$now += 2 * 86400; $api->daily();
check($store->one("SELECT id FROM bottles WHERE id = 'ancienne'") === null, 'bouteille finie : effacée après un an');
$now += 700 * 86400; $api->daily();
check(count($mail('cyd@exemple.fr')) === 2 && str_contains($mail('cyd@exemple.fr')[1][2], 'effacés dans un mois'), 'compte inutilisé : prévenu un mois avant');
$now += 29 * 86400; $api->daily();
$ana2 = $login('ana@exemple.fr'); $call('GET', '/me', $ana2);
$now += 2 * 86400; $api->daily();
check($store->one("SELECT id FROM users WHERE email = 'cyd@exemple.fr'") === null && $store->one("SELECT id FROM users WHERE email = 'ana@exemple.fr'") !== null, 'compte inutilisé : effacé après trois ans, gardé si la personne est revenue');

// ---------- Trace d'un bateau (positions inventées) ----------
$marin = $login('marin@exemple.fr'); $voisin = $login('voisin@exemple.fr');
$call('PATCH', '/me', $marin, ['name' => 'Dominique']);
$leg = fn(array $pts, array $times, mixed $guess = false): array => ['type' => 'Feature', 'properties' => ['estime' => $guess, 'temps' => $times], 'geometry' => ['type' => 'LineString', 'coordinates' => $pts]];
$geo = fn(array ...$legs): array => ['trace' => ['type' => 'FeatureCollection', 'features' => $legs]];
$old = $now - 10 * 86400;
$trip = $geo($leg([[-30.1, 40.5], [-31.123456, 41]], [$old, $old + 3600]), $leg([[-31.12346, 41], [-32, 42], [-33, 43]], [$old + 3600, $old + 7200, $now - 86400], true));
check($call('GET', '/trace')[0] === 401 && $call('PUT', '/trace', null, $trip)[0] === 401, 'trace : rien sans connexion');
check($call('GET', '/trace', $marin)[1]['trace'] === null && $call('PUT', '/trace', $marin, $trip)[0] === 404, 'trace : jamais créée sans le demander');
check($call('PUT', '/trace', $marin, $trip + ['start' => true])[0] === 200 && $call('PUT', '/trace', $marin, $trip)[0] === 200, 'trace : créée, puis mise à jour');
$seen = $call('GET', '/trace', $marin)[1]['trace'];
check(array_column($seen['lines'], 'estimated') === [false, true] && json_encode($seen['lines'][0]['points']) === json_encode([[40.5, -30.1], [41.0, -31.12346]]) && $seen['secret'] === null, 'trace : relue par son propriétaire, sans lien au départ');
check($call('GET', '/trace', $voisin)[1]['trace'] === null && !str_contains(json_encode($call('GET', '/carte', $voisin)), '31.12346'), 'trace : invisible des autres comptes et de la carte');
foreach (['sans tronçon' => $geo(), 'un seul point' => $geo($leg([[1, 1]], [1])), 'heures manquantes' => $geo($leg([[1, 1], [2, 2]], [1])), 'latitude impossible' => $geo($leg([[1, 91], [2, 2]], [1, 2])), 'texte' => $geo($leg([['1', 1], [2, 2]], [1, 2])), 'autre forme' => ['trace' => 'x'], 'tronçon illisible' => ['trace' => ['features' => ['x']]]] as $what => $wrong) check($call('PUT', '/trace', $marin, $wrong + ['start' => true])[0] === 422, "trace refusée : $what");
$long = $geo($leg(array_fill(0, 10_001, [1, 1]), array_fill(0, 10_001, 1)));
check($call('PUT', '/trace', $marin, $long)[0] === 413 && $call('PUT', '/bottles/bouteille-longue', $marin, ['body' => str_repeat('x', 100_001)])[0] === 413, 'trace trop longue refusée, limite inchangée ailleurs');
check($call('POST', '/trace/partage', $voisin)[0] === 404 && $call('POST', '/trace/partage', $marin, ['delay' => 1])[0] === 422, 'partage : refusé sans trace ou avec un retard inconnu');
$link = $call('POST', '/trace/partage', $marin)[1]['secret'];
$public = $call('GET', "/trace/$link")[1];
check($public['name'] === 'Dominique' && $public['delay'] === 3 && count($public['lines'][1]['points']) === 2 && $public['to'] === gmdate('Y-m-d\TH:i:s\Z', $old + 7200) && !str_contains(json_encode($public), 'marin@'), 'partage : trois jours cachés, ni adresse ni compte');
$now += 3 * 86400;
check(count($call('GET', "/trace/$link")[1]['lines'][1]['points']) === 3, 'partage : les jours cachés paraissent ensuite');
$now -= 3 * 86400;
$link2 = $call('POST', '/trace/partage', $marin, ['delay' => 0])[1]['secret'];
check($call('GET', "/trace/$link")[0] === 404 && count($call('GET', "/trace/$link2")[1]['lines'][1]['points']) === 3, 'partage : un nouveau lien remplace l\'ancien');
$call('PUT', '/trace', $marin, $trip);
check($call('GET', '/trace', $marin)[1]['trace']['secret'] === $link2 && isset($call('GET', '/me/export', $marin)[1]['trace']['lines'][0]), 'partage gardé après une mise à jour, trace dans la copie des données');
$call('DELETE', '/trace/partage', $marin);
check($call('GET', "/trace/$link2")[0] === 404 && $call('GET', '/trace', $marin)[1]['trace']['secret'] === null, 'partage arrêté : la trace redevient privée');
$link3 = $call('POST', '/trace/partage', $marin)[1]['secret'];
$call('DELETE', '/trace', $voisin);
check($call('GET', "/trace/$link3")[0] === 200, 'trace : un autre compte ne peut pas la retirer');
$call('DELETE', '/trace', $marin);
check($call('GET', "/trace/$link3")[0] === 404 && $call('PUT', '/trace', $marin, $trip)[0] === 404, 'trace retirée : le lien aussi, et elle ne revient pas seule');

// Points notés par l'app.
$pas = fn(array ...$p): array => ['points' => $p];
check($call('POST', '/trace/points', null, $pas([1, 1, $now]))[0] === 401 && $call('POST', '/trace/points', $marin, $pas([1, 1, $now]))[0] === 404, 'trajet : ni sans connexion, ni sans l\'avoir commencé');
$call('POST', '/trace/points', $marin, $pas() + ['start' => true]);
$mine = $call('GET', '/trace', $marin)[1]['trace'];
check($mine['lines'] === [] && $mine['last'] === null && $mine['from'] === null, 'trajet : commencé, encore vide');
$t0 = $now - 5 * 86400;
$call('POST', '/trace/points', $marin, $pas([10.5, -20.5, $t0]));
check($call('GET', '/trace', $marin)[1]['trace']['last'] == ['lat' => 10.5, 'lon' => -20.5, 'at' => $t0] && $call('GET', '/trace', $marin)[1]['trace']['lines'] === [], 'trajet : un seul point, sans tronçon');
$call('POST', '/trace/points', $marin, $pas([13, -23, $now - 3600], [11, -21, $t0 + 3600], [12, -22, $t0 + 30000], [10.5, -20.5, $t0]));
$mine = $call('GET', '/trace', $marin)[1]['trace'];
check(array_column($mine['lines'], 'estimated') === [false, true] && json_encode(array_column($mine['lines'], 'times')) === json_encode([[$t0, $t0 + 3600], [$t0 + 3600, $t0 + 30000, $now - 3600]]), 'trajet : remis dans l\'ordre, sans doublon, estimé quand deux points sont loin l\'un de l\'autre');
$pub = $call('GET', '/trace/' . $call('POST', '/trace/partage', $marin)[1]['secret'])[1];
check($pub['last']['at'] === $t0 + 30000 && !str_contains(json_encode($pub), (string)($now - 3600)), 'trajet partagé : le retard vaut aussi pour la dernière position');
foreach (['futur' => [1, 1, $now + 3600], 'latitude' => [91, 1, $now], 'texte' => ['1', 1, $now], 'sans heure' => [1, 1]] as $what => $p) check($call('POST', '/trace/points', $marin, $pas($p))[0] === 422, "trajet refusé : $what");
check($call('POST', '/trace/points', $marin, ['points' => array_fill(0, 501, [1, 1, $now])])[0] === 422, 'trajet : envoi trop gros refusé');
$call('PUT', '/trace', $marin, $geo($leg([[-20.5, 10.5], [-21, 11]], [$t0 - 10, $t0 + 3700])));
check(array_column($call('GET', '/trace', $marin)[1]['trace']['lines'], 'times') === [[$t0 - 10, $t0 + 3700], [$t0 + 30000, $now - 3600]], 'trajet : rien en double quand une autre app a mesuré la même période');
$call('DELETE', '/trace', $marin);
check($call('POST', '/trace/points', $marin, $pas([1, 1, $now]))[0] === 404 && (int)$store->one('SELECT COUNT(*) AS n FROM trace_points')['n'] === 0, 'trajet retiré : tout est effacé, et il ne revient pas seul');
$call('POST', '/trace/points', $marin, $pas([1, 1, $now]) + ['start' => true]); $call('DELETE', '/me', $marin);
check((int)$store->one('SELECT COUNT(*) AS n FROM trace_points')['n'] === 0, 'compte supprimé : son trajet aussi');
$marin = $login('marin@exemple.fr'); $call('PUT', '/trace', $marin, $trip + ['start' => true]); $call('DELETE', '/me', $marin);
check((int)$store->one('SELECT COUNT(*) AS n FROM traces')['n'] === 0, 'compte supprimé : sa trace aussi');

// ---------- Voyage public (positions inventées) ----------
$asked = []; $keep = $api;
$api = $make(also: ['places' => new Lieux(function (string $u) use (&$asked): array { $asked[] = $u; return ['{"features":[{"properties":{"name":"Port Essai","type":"city"},"geometry":{"coordinates":[-20.5,10.5]}}]}', []]; }),
    'trip' => new Voyage(fn(string $u): string => str_ends_with($u, '/13/9999/1.png') ? 'non' : "\x89PNG$u")]);
$modo = $login('modo@exemple.fr'); $passant = $login('passant@exemple.fr');
$call('PATCH', '/me', $modo, ['name' => 'Camille']);
check($call('GET', '/voyage')[1] === ['voyage' => null] && $call('GET', '/config')[1]['voyage'] === false, 'voyage : rien de public au départ');
$d = $now - $now % 86400 - 20 * 86400; $iso = fn(int $t): string => gmdate('Y-m-d', $t);
check($call('PUT', '/moderation/voyage', $passant, ['start' => $iso($d)])[0] === 404 && $call('PUT', '/moderation/voyage', null, ['start' => $iso($d)])[0] === 401, 'voyage : seul un compte de modération publie');
foreach (['sans départ' => [], 'date illisible' => ['start' => '2027-02-31'], 'fin avant le départ' => ['start' => $iso($d), 'end' => $iso($d - 86400)]] as $what => $wrong) check($call('PUT', '/moderation/voyage', $modo, $wrong)[0] === 422, "voyage refusé : $what");
$call('POST', '/trace/points', $modo, ['start' => true, 'points' => [[1.5, 1.5, $d - 3600], [10.5, -20.5, $d + 3600], [10.501, -20.5, $d + 30000], [11, -21, $d + 90000], [12, -22, $d + 200000], [12.001, -22.001, $d + 300000], [13.77, -23, $now - 86400]]]);
check($call('GET', '/voyage')[1]['voyage'] === null, 'voyage : un trajet enregistré ne suffit pas à le rendre public');
check($call('PUT', '/moderation/voyage', $modo, ['start' => $iso($d)])[1] === ['start' => $iso($d), 'end' => null] && $call('GET', '/moderation/voyage', $modo)[1]['start'] === $iso($d), 'voyage : publié, dates relues');
$throw = function (string $id, array $more) use ($call, $modo): void { $call('PUT', "/bottles/$id", $modo, $more + ['title' => 'Essai', 'body' => 'Un mot', 'lat' => 11.2, 'lon' => -21.2, 'visibility' => 'publique', 'shown' => ['title']]); $call('POST', "/bottles/$id/throw", $modo); };
$real = $now; $now = $d + 100000; $throw('voyage-ancienne', []); $throw('voyage-privee1', ['visibility' => 'privee', 'recipient' => 'Lou']); $now = $real; $throw('voyage-recente', []);
$trip = $call('GET', '/voyage')[1]['voyage'];
check($trip['name'] === 'Camille' && $trip['delay'] === 3 && $trip['last']['at'] === $d + 300000 && !str_contains(json_encode($trip), '13.77') && !str_contains(json_encode($trip), 'modo@'), 'voyage : trois jours cachés pour tout le monde');
check(!str_contains(json_encode($trip), (string)($d - 3600)) && strtotime($trip['from']) === $d + 3600, 'voyage : rien d\'avant le départ');
check(array_column($trip['stops'], 'from') === [$d + 3600, $d + 200000] && $trip['stops'][0]['name'] === 'Port Essai' && $trip['stops'][1]['name'] === '' && count($asked) === 1, 'voyage : escales trouvées, un seul nom demandé par visite');
check($call('GET', '/voyage')[1]['voyage']['stops'][1]['name'] === 'Port Essai' && $call('GET', '/voyage')[0] === 200 && count($asked) === 2, 'voyage : noms gardés, jamais redemandés');
check(array_column($trip['bottles'], 'id') === ['voyage-ancienne'], 'voyage : bouteilles publiques seulement, avec le même retard');
$tx = (int)floor((-22.001 + 180) / 360 * 8192); $ty = (int)floor((1 - asinh(tan(deg2rad(12.001))) / M_PI) / 2 * 8192);
$tile = $call('GET', "/voyage/relief/13/$tx/" . ($ty + 1));
check($tile[0] === 200 && $tile[1]['__type'] === 'image/png' && $call('GET', "/voyage/relief/13/$tx/" . ($ty + 2))[0] === 404 && $call('GET', "/voyage/relief/12/$tx/$ty")[0] === 404, 'voyage : relief donné autour de la position montrée, nulle part ailleurs');
$call('PUT', '/moderation/voyage', $modo, ['start' => $iso($d), 'end' => $iso($d)]);
$trip = $call('GET', '/voyage')[1]['voyage'];
check($trip['over'] === true && $trip['last']['at'] === $d + 30000 && $trip['bottles'] === [], 'voyage : rien d\'après l\'arrivée');
$call('DELETE', '/moderation/voyage', $modo);
check($call('GET', '/voyage')[1]['voyage'] === null && $call('GET', "/voyage/relief/13/$tx/$ty")[0] === 404 && $call('GET', '/trace', $modo)[1]['trace'] !== null, 'voyage retiré : plus rien de public, le trajet reste à son auteur');
$call('PUT', '/moderation/voyage', $modo, ['start' => $iso($d)]); $call('DELETE', '/me', $modo);
check($call('GET', '/config')[1]['voyage'] === false && $store->recall('voyage') === '', 'compte supprimé : son voyage aussi');
$api = $keep;

// ---------- Langue des e-mails ----------
$call('POST', '/auth/code', null, ['email' => 'kim@exemple.fr', 'lang' => 'en']);
check(str_contains($mail('kim@exemple.fr')[0][2], 'Your sign-in code: '), 'code envoyé en anglais');
$kim = $call('POST', '/auth/verify', null, ['email' => 'kim@exemple.fr', 'code' => $code(), 'lang' => 'en'])[1]['token'];
$call('POST', '/me/terms', $kim, ['terms' => Api::TERMS]);
$call('PUT', '/bottles/bouteille-kim', $kim, ['title' => 'Hello', 'body' => 'Hi', 'visibility' => 'privee', 'place' => 'exacte', 'lat' => 1, 'lon' => 1, 'shown' => [], 'hints' => []]);
$call('POST', '/bottles/bouteille-kim/throw', $kim);
$store->run("UPDATE bottles SET suspended = 1, motif = 'pub' WHERE id = 'bouteille-kim'");
$call('POST', '/moderation/bouteilles/bouteille-kim', $login('modo@exemple.fr'), ['action' => 'supprimer', 'motif' => 'pub']);
$last = $mail('kim@exemple.fr')[1] ?? ['', '', ''];
check($last[1] === 'Your bottle has been deleted' && str_contains($last[2], 'Your bottle “Hello” was reviewed') && str_contains($last[2], 'Reason: Advertising or scam') && str_contains($last[2], "Don't agree?"), 'décision écrite dans la langue du compte');

// ---------- Copie d'une bouteille à garder ----------
@mkdir($dir);
$jo = $login('copie-auteur@exemple.fr');
$tom = $login('copie-tom@exemple.fr');
$call('PATCH', '/me', $jo, ['name' => 'Jo']);
$text = "Le trésor est sous la pierre plate & l'œil <veille>.";
ob_start(); imagejpeg(imagecreatetruecolor(1600, 900)); $big = (string)ob_get_clean();
$cast = function (string $id, array $x = [], bool $photo = false) use ($call, $jo, $send, $big): array {
    $call('PUT', "/bottles/$id", $jo, $x + ['title' => 'Le vieux phare', 'body' => 'x', 'lat' => 48.38456, 'lon' => -4.49521, 'visibility' => 'publique', 'place' => 'quartier', 'spot' => 'Crique cachée', 'city' => 'Brest']);
    if ($photo) $send("/bottles/$id/media", 'photo', $big, [], $jo);
    return $call('POST', "/bottles/$id/throw", $jo, [])[1];
};
$cast('copie-pub', ['body' => $text], true);
$store->run("UPDATE bottles SET held = 0 WHERE id = 'copie-pub'");
/** Fichiers d'un ePub, relus par leur sommaire comme le fait un lecteur. */
$unzip = function (string $z): array {
    $e = unpack('vcount/Vsize/Vat', substr($z, -12, 10));
    for ($i = 0, $p = $e['at'], $out = []; $i < $e['count']; $i++) {
        $h = unpack('vmethod/vt/vd/Vcrc/Vpacked/Vsize/vname', substr($z, $p + 10, 20));
        $at = unpack('V', substr($z, $p + 42, 4))[1];
        $raw = substr($z, $at + 30 + $h['name'], $h['packed']);
        $data = $h['method'] === 8 ? gzinflate($raw) : $raw;
        if (crc32($data) !== $h['crc']) return [];
        $out[substr($z, $p + 46, $h['name'])] = $data;
        $p += 46 + $h['name'];
    }
    return $out;
};
$copy = function (array $in, ?string $token = null, string $ip = '7.7.7.7') use ($call): int { return $call('POST', '/copie', $token, $in + ['email' => 'ami@ailleurs.fr', 'format' => 'epub'], $ip)[0]; };
$sent = count($mails);
check($copy(['id' => 'copie-pub']) === 403 && $copy(['id' => 'copie-pub'], $tom) === 403 && $copy(['id' => 'copie-pub', 'receipt' => str_repeat('f', 32)]) === 403 && $copy(['id' => 'absente'], $jo) === 403 && count($mails) === $sent, 'copie : refusée à qui n\'a pas ouvert la bouteille');
check($copy(['id' => 'copie-pub', 'email' => 'non'], $jo) === 422 && $copy(['id' => 'copie-pub', 'email' => "a@b.fr\r\nBcc: c@d.fr"], $jo) === 422 && $copy(['id' => 'copie-pub', 'format' => 'exe'], $jo) === 422, 'copie : adresse et format contrôlés');
check($copy(['id' => 'copie-pub'], $jo) === 200, 'copie : envoyée à son auteur');
[$to, $subject, $body, $file] = end($mails);
$book = $unzip($file['data']);
check($to === 'ami@ailleurs.fr' && $file['name'] === 'bouteille-1.epub' && array_key_first($book) === 'mimetype' && str_starts_with(substr($file['data'], 30), 'mimetypeapplication/epub+zip'), 'copie : ePub reconnu par les lecteurs');
$page = $book['OEBPS/page.xhtml'];
check((new DOMDocument())->loadXML($page) && (new DOMDocument())->loadXML($book['OEBPS/livre.opf']) && str_contains($page, htmlspecialchars($text, ENT_QUOTES | ENT_XML1)) && str_contains($page, 'Crique cachée, Brest') && str_contains($page, '48,3846° N, 4,4952° O'), 'copie : pour l\'auteur, tout y est, position exacte comprise');
check(getimagesizefromstring($book['OEBPS/photo-0.jpg'])[0] === 1400 && str_contains($page, 'photo-0.jpg'), 'copie : photo jointe, allégée');
check(!str_contains($subject . $body, 'phare') && !str_contains($body, 'trésor') && !str_contains($body, 'copie-auteur'), 'copie : l\'e-mail ne reprend ni le texte de la bouteille, ni l\'adresse de qui la demande');
$receipt = str_repeat('c', 32);
check($call('POST', '/carte/copie-pub/open', null, ['lat' => 48.38456, 'lon' => -4.49521, 'accuracy' => 5, 'receipt' => $receipt])[0] === 200 && $copy(['id' => 'copie-pub', 'receipt' => $receipt]) === 200, 'copie : sans compte, avec le reçu de la découverte');
$page = $unzip(end($mails)[3]['data'])['OEBPS/page.xhtml'];
check(str_contains($page, 'sous la pierre plate') && str_contains($page, 'Trouvée le ') && str_contains($page, 'Quelque part vers 48,38° N') && !str_contains($page, '48,3846') && !str_contains($page, 'Crique'), 'copie : le lieu exact caché par l\'auteur le reste');
check($copy(['id' => 'copie-pub', 'format' => 'pdf', 'lang' => 'en'], $jo) === 200, 'copie : PDF en anglais');
[, $subject, , $file] = end($mails);
preg_match('/startxref\n(\d+)\n%%EOF\n$/', $file['data'], $m);
check($subject === 'A copy of your bottle' && $file['name'] === 'bottle-1.pdf' && str_starts_with($file['data'], '%PDF-1.5') && substr($file['data'], (int)$m[1], 4) === 'xref' && str_contains($file['data'], '/DCTDecode'), 'copie : PDF complet, photo comprise');
$ref = ['id' => 'copie-pub', 'ref' => 'demande-1'];
$sent = count($mails);
check($copy($ref, $jo) === 200 && $copy($ref, $jo) === 200 && count($mails) === $sent + 1, 'copie : une demande répétée ne part qu\'une fois');
$mailUp = false;
$first = $copy(['ref' => 'demande-2'] + $ref, $jo);
$mailUp = true;
check($first === 502 && $copy(['ref' => 'demande-2'] + $ref, $jo) === 200 && count($mails) === $sent + 3, 'copie : un envoi manqué se refait');
$private = $cast('copie-priv', ['visibility' => 'privee', 'place' => 'exacte']);
check($copy(['secret' => $private['secret'], 'email' => 'b@ailleurs.fr']) === 200 && $store->one("SELECT opened_at FROM bottles WHERE id = 'copie-priv'")['opened_at'] === null, 'copie : bouteille privée, avec son lien');
$call('PUT', '/bottles/copie-tard', $jo, ['body' => 'x', 'lat' => 1.0, 'lon' => 1.0, 'visibility' => 'privee', 'place' => 'exacte']);
check($copy(['id' => 'copie-tard', 'email' => 'b@ailleurs.fr'], $jo) === 409, 'copie : un brouillon ne se copie pas');
$late = $call('POST', '/bottles/copie-tard/throw', $jo, ['opens_at' => $in(3)])[1]['secret'];
check($copy(['secret' => $late, 'email' => 'b@ailleurs.fr']) === 403 && $copy(['id' => 'copie-tard', 'email' => 'b@ailleurs.fr'], $jo) === 200, 'copie : une bouteille encore en mer reste fermée pour qui a le lien');
$atlas = fn(?string $t, array $x = []): int => $copy(['book' => true, 'email' => 'c@ailleurs.fr'] + $x, $t);
check($atlas(null) === 401 && $atlas($jo) === 403, 'atlas : réservé aux comptes avec un mot de passe');
$call('PUT', '/me/password', $jo, ['password' => 'une-longue-phrase-marine']);
$call('PUT', '/me/password', $tom, ['password' => 'une-autre-phrase-marine']);
check($atlas($tom) === 200, 'recueil vide : envoyé');
$all = implode('', $unzip(end($mails)[3]['data']));
check(str_contains($all, 'Ta première bouteille') && str_contains($all, 'Bouteille n° …') && str_contains($all, '0 bouteille') && !str_contains($all, 'Jetée le'), 'recueil vide : une page neutre');
[$c, $r] = $call('POST', '/recueil/couvertures', $tom, ['name' => 'Tom', 'title' => 'Mes Ithaque']);
$seen = array_map(static fn(string $u): array|false => getimagesizefromstring((string)base64_decode(substr($u, 23))), $r['covers'] ?? []);
check($c === 200 && array_keys($seen) === Carnet::NAMES && array_unique(array_column($seen, 0)) === [360], 'recueil : les trois couvertures à choisir');
check($call('POST', '/recueil/couvertures', null, [])[0] === 401 && $call('POST', '/recueil/couvertures', $tom, ['title' => str_repeat('a', 61)])[0] === 422, 'couvertures : compte et longueur contrôlés');
check($atlas($tom, ['name' => 'Tom & Léa', 'title' => 'Mes  Ithaque & co']) === 200 && str_contains($opf = $unzip(end($mails)[3]['data'])['OEBPS/livre.opf'], '<dc:title>Mes Ithaque &amp; co</dc:title>') && str_contains($opf, '<dc:creator>Tom &amp; Léa</dc:creator>'), 'recueil : titre et prénom choisis par la personne');
$store->run("UPDATE bottles SET body = ? WHERE id = 'copie-priv'", [str_repeat("Une ligne & sa suite.\n", 60)]);
check($atlas($jo) === 200, 'atlas : envoyé');
[, $subject, $body, $file] = end($mails);
$book = $unzip($file['data']);
$pages = array_filter($book, static fn(string $k): bool => (bool)preg_match('#/(page-|couverture|nav).*xhtml$#', $k), ARRAY_FILTER_USE_KEY);
$all = implode('', $pages);
check($subject === 'Ton recueil de bouteilles' && $file['name'] === 'mes-bouteilles.epub' && array_filter($pages, static fn(string $p): bool => !(new DOMDocument())->loadXML($p)) === [] && (new DOMDocument())->loadXML($book['OEBPS/livre.opf']), 'atlas : pages bien formées');
check(str_contains($all, '3 bouteilles, jetées et trouvées') && substr_count($all, 'class="carte"') === 3 && isset($book['OEBPS/photo-0-0.jpg']) && substr_count($all, 'Une ligne &amp; sa suite.') === 60, 'atlas : une carte par bouteille, message entier sur plusieurs pages');
$looks = [];
foreach (Carnet::NAMES as $style) {
    $sent = $atlas($jo, ['style' => $style]);
    $b = $unzip(end($mails)[3]['data']);
    $xhtml = array_filter($b, static fn(string $k): bool => str_ends_with($k, 'html') || str_ends_with($k, '.opf'), ARRAY_FILTER_USE_KEY);
    preg_match_all('/href="([^"#]+)"/', $b['OEBPS/livre.opf'], $m);
    $looks[$style] = $sent === 200 && array_filter($xhtml, static fn(string $p): bool => !(new DOMDocument())->loadXML($p)) === [] && array_filter($m[1], static fn(string $f): bool => ($b["OEBPS/$f"] ?? '') === '') === []
        && substr_count(implode('', $xhtml), 'class="carte"') === 3 && substr_count(implode('', $xhtml), 'Une ligne &amp; sa suite.') === 60 && getimagesizefromstring($b['OEBPS/couverture.jpg'])[0] === 1350 ? md5($b['OEBPS/couverture.jpg']) : null;
}
check(count(array_unique(array_filter($looks))) === 3 && $atlas($jo, ['style' => 'autre']) === 422, 'recueil : trois styles au choix, complets, chacun avec sa couverture');
$store->run("INSERT INTO finds (id, bottle_id, user_id, token_hash, name, note, lat, lon, found_at) SELECT 'atlas-tom', 'copie-pub', id, 'x', '', '', 0, 0, '2026-12-30T10:00:00Z' FROM users WHERE email = 'copie-tom@exemple.fr'");
check($atlas($tom) === 200, 'atlas : bouteille trouvée');
$all = implode('', $unzip(end($mails)[3]['data']));
check(str_contains($all, 'Trouvée le 30 décembre 2026') && str_contains($all, 'stroke-dasharray') && !str_contains($all, '48,3846') && !str_contains($all, 'Crique'), 'atlas : le lieu exact caché par l\'auteur le reste');
for ($i = 0, $codes = []; $i < 12; $i++) $codes[] = $copy(['id' => 'copie-pub', 'receipt' => $receipt], null, "7.7.8.$i");
check($codes[0] === 200 && end($codes) === 429, 'copie : dix par jour au plus pour une même adresse, d\'où que vienne la demande');
for ($i = 0, $codes = []; $i < 16; $i++) $codes[] = $copy(['id' => 'copie-pub', 'receipt' => $receipt, 'email' => "x$i@ailleurs.fr"], null, '7.7.9.9');
check($codes[14] === 200 && $codes[15] === 429, 'copie : quinze par jour au plus par personne');
foreach (['copie-pub', 'copie-priv', 'copie-tard'] as $id) $call('DELETE', "/bottles/$id", $jo);
rmdir($dir);

// ---------- Une bouteille qui voyage ----------
$now += 86400;
[$va, $vb, $vc] = array_map($login, ['voyage-a@exemple.fr', 'voyage-b@exemple.fr', 'voyage-c@exemple.fr']);
foreach ([[$va, 'Ada'], [$vb, 'Bea'], [$vc, 'Cid']] as [$t, $nom]) { $call('POST', '/me/terms', $t, ['terms' => Api::TERMS]); $call('PATCH', '/me', $t, ['name' => $nom]); }
$pub = ['visibility' => 'publique', 'place' => 'region', 'shown' => [], 'hints' => []];
$sea = fn(float $lat): array => ['lat' => $lat, 'lon' => -20.0, 'accuracy' => 5];
$call('PUT', '/bottles/voyage-1', $va, $pub + ['title' => 'Partie', 'body' => 'Mot de Ada', 'lat' => 40.12345, 'lon' => -20.0]);
$call('POST', '/bottles/voyage-1/throw', $va);
[, $o] = $call('POST', '/carte/voyage-1/open', $vb, $sea(40.12345));
check($o['relay'] === false && $o['legs'] === [] && $call('POST', '/carte/voyage-1/relay', $vb, ['id' => 'voyage-2'])[0] === 403, 'sans accord de l\'auteur, elle ne voyage pas');
check($call('PATCH', '/bottles/voyage-1', $va, ['relay' => true])[1]['relay'] === true && $call('PATCH', '/bottles/voyage-1', $va, ['city' => ''])[1]['relay'] === true, 'l\'accord se donne après le jet, et une app d\'avant ne le retire pas');
check($call('POST', '/carte/voyage-1/relay', $vc, ['id' => 'voyage-x'])[0] === 403 && $call('POST', '/carte/voyage-1/relay', null, ['id' => 'voyage-x'])[0] === 401, 'il faut l\'avoir trouvée, et un compte');
[$c, $r2] = $call('POST', '/carte/voyage-1/relay', $vb, ['id' => 'voyage-2']);
check($c === 200 && $r2['follows'] && $r2['relay'] && $r2['body'] === '' && $r2['status'] === 'brouillon' && $call('POST', '/carte/voyage-1/relay', $vb, ['id' => 'voyage-2'])[1] === $r2, 'un brouillon à son nom, une seule fois');
$next = ['title' => '', 'body' => 'Mot de Bea', 'lat' => 10.5, 'lon' => -20.0, 'relay' => true];
$call('PUT', '/bottles/voyage-2', $vb, ['visibility' => 'privee'] + $next + $pub);
check($call('POST', '/bottles/voyage-2/throw', $vb)[0] === 422, 'une bouteille qui voyage reste publique');
$call('PUT', '/bottles/voyage-2', $vb, $next + $pub);
check($call('POST', '/bottles/voyage-2/throw', $vb)[0] === 200, 'rejetée ailleurs');
$trips = fn(): array => array_column($call('GET', '/bottles', $va)[1]['bottles'], 'trips', 'id')['voyage-1'];
check($trips() === ['voyage-2'], 'l\'auteur voit qu\'elle voyage');
check(!str_contains(json_encode($call('GET', '/carte')[1]), 'Mot de Ada'), 'la carte ne dit rien des messages d\'avant');
$now += 86400;
[, $o] = $call('POST', '/carte/voyage-2/open', $vc, $sea(10.5));
check(array_column($o['legs'], 'body') === ['Mot de Ada'] && $o['legs'][0]['from'] === 'Ada' && !str_contains(json_encode($o['legs']), '40.1') && !isset($o['legs'][0]['lat']), 'sur place : le message d\'avant, sans son endroit');
$call('POST', '/carte/voyage-2/relay', $vc, ['id' => 'voyage-3']);
$call('PUT', '/bottles/voyage-3', $vc, ['body' => 'Mot de Cid', 'lat' => -5.0, 'lon' => -20.0] + $pub);
$call('POST', '/bottles/voyage-3/throw', $vc);
$legs = fn(string $t): array => array_column($call('POST', '/carte/voyage-3/open', $t, $sea(-5.0))[1]['legs'], 'body');
check($legs($vc) === ['Mot de Ada', 'Mot de Bea'], 'deux voyages : du premier message au dernier');
$call('PATCH', '/bottles/voyage-1', $va, ['relay' => false]);
check($legs($vc) === ['Mot de Bea'], 'accord retiré : son message quitte les bouteilles déjà rejetées');
$call('PATCH', '/bottles/voyage-1', $va, ['relay' => true]);
$store->run("UPDATE bottles SET suspended = 1 WHERE id = 'voyage-2'");
check($legs($vc) === ['Mot de Ada'], 'message retiré par la modération : il disparaît aussi du voyage');
$store->run("UPDATE bottles SET suspended = 0 WHERE id = 'voyage-2'");
$call('POST', '/blocks', $vc, ['bottle_id' => 'voyage-1']);
check($legs($vc) === ['Mot de Bea'], 'une personne bloquée ne se lit pas non plus en voyage');
$store->run('DELETE FROM blocks');
$call('DELETE', '/bottles/voyage-2', $vb);
check($legs($vc) === ['Mot de Ada'] && $trips() === ['voyage-3'], 'une étape effacée : la suite rejoint celle d\'avant');
$call('DELETE', '/me', $va);
check($legs($vc) === [] && $store->one("SELECT origin_id FROM bottles WHERE id = 'voyage-3'")['origin_id'] === null, 'compte supprimé : plus rien de lui ne voyage');

// ---------- Phrase à découvrir, papier et mouvement ----------
$plume = $login('plume@exemple.fr');
$call('POST', '/me/terms', $plume, ['terms' => Api::TERMS]);
$phrase = ['text' => 'Cherche le banc bleu', 'm' => 1000, 'by' => 'lettres'];
$look = ['title' => 'Le banc', 'body' => 'Assieds-toi.', 'visibility' => 'publique', 'place' => 'exacte', 'lat' => 47.5, 'lon' => -3.1, 'hints' => [], 'shown' => [], 'phrase' => $phrase, 'paper' => 'nuit', 'motion' => 'maree', 'reach' => 100];
$r = $call('PUT', '/bottles/plume-publique', $plume, $look);
check($r[0] === 200 && $r[1]['phrase'] === $phrase && $r[1]['paper'] === 'nuit' && $r[1]['motion'] === 'maree', 'phrase, papier et mouvement gardés');
$r = $call('PUT', '/bottles/plume-publique', $plume, array_diff_key($look, ['phrase' => 1, 'paper' => 1, 'motion' => 1]));
check($r[1]['phrase'] === $phrase && $r[1]['paper'] === 'nuit', 'une app plus ancienne ne les efface pas');
foreach ([['paper' => 'or'], ['motion' => 'x'], ['phrase' => 'x'], ['phrase' => ['m' => 10] + $phrase], ['phrase' => ['by' => 'x'] + $phrase], ['phrase' => ['text' => str_repeat('a', 81)] + $phrase]] as $bad) check($call('PUT', '/bottles/plume-publique', $plume, $bad + $look)[0] === 422, 'refusé : ' . json_encode($bad));
$call('POST', '/bottles/plume-publique/throw', $plume);
$card = array_column($call('GET', '/carte')[1]['bottles'], null, 'id')['plume-publique'];
check($card['phrase'] === $phrase && $card['body'] === '', 'la phrase part avec la carte, pas le message');
check(!str_contains(json_encode([$call('GET', '/carte.kml'), $page = $call('GET', '/bouteille/plume-publique')], JSON_UNESCAPED_UNICODE), 'banc bleu') && $page[0] === 200, 'la phrase ne va jamais chez Google');
$r = $call('POST', '/carte/plume-publique/open', null, ['lat' => 47.5, 'lon' => -3.1, 'accuracy' => 5, 'receipt' => str_repeat('a', 32)]);
check($r[0] === 200 && $r[1]['phrase'] === $phrase && $r[1]['paper'] === 'nuit' && $r[1]['motion'] === 'maree', 'bouteille ouverte : phrase, papier et mouvement');
check($call('POST', '/copie', $plume, ['id' => 'plume-publique', 'email' => 'plume@ailleurs.fr', 'format' => 'epub'])[0] === 200 && preg_match('#Cherche le banc bleu.*Assieds-toi#s', $unzip(end($mails)[3]['data'])['OEBPS/page.xhtml']) === 1, 'copie : la phrase à découvrir y est, avant le message');
check($call('PATCH', '/bottles/plume-publique', $plume, ['phrase' => ['text' => 'Plus loin'] + $phrase])[1]['phrase']['text'] === 'Plus loin' && $call('PATCH', '/bottles/plume-publique', $plume, ['spot' => 'Port'])[1]['phrase']['text'] === 'Plus loin' && $call('PATCH', '/bottles/plume-publique', $plume, ['phrase' => null])[1]['phrase'] === null, 'la phrase se corrige et se retire après le jet');
$call('PUT', '/bottles/plume-partout', $plume, ['visibility' => 'privee', 'onsite' => false] + $look);
$r = $call('POST', '/bottles/plume-partout/throw', $plume)[1];
$l = $call('GET', "/b/{$r['secret']}")[1];
check($r['phrase'] === null && $l['paper'] === 'nuit' && $l['motion'] === 'maree', 'lisible de partout : le papier reste, la phrase tombe');
$call('PUT', '/bottles/plume-surplace', $plume, ['visibility' => 'privee', 'onsite' => true] + $look);
$r = $call('POST', '/bottles/plume-surplace/throw', $plume)[1];
check($call('GET', "/b/{$r['secret']}/fiche")[1]['card']['phrase'] === $phrase, 'privée sur place : sa fiche donne la phrase');
$r = $call('POST', '/bottles/plume-surplace/again', $plume, ['id' => 'plume-encore'])[1];
check($r['phrase'] === $phrase && $r['paper'] === 'nuit' && $r['motion'] === 'maree', 'jetée à nouveau : phrase, papier et mouvement suivent');

// ---------- « Guidez-moi » : carte des environs, tracé et accusé de réception ----------
// Tuiles inventées, écrites par une autre bibliothèque (vt-pbf) : une côte, une rue, un sentier, des maisons.
$tiles = json_decode((string)file_get_contents(__DIR__ . '/tuiles.json'), true);
$asked = [];
$net = function (string $url) use (&$asked, $tiles): string {
    $asked[] = $url;
    if (!str_ends_with($url, '.pbf')) return '{"tiles":["https://tiles.openfreemap.org/planet/essai/{z}/{x}/{y}.pbf"]}';
    return base64_decode($tiles[substr($url, strlen('https://tiles.openfreemap.org/planet/essai/'), -4)] ?? '');
};
$plan = (new Plan($net))->draw(47.4735, -3.0967, 1000, ['chemins', 'batiments', 'noms']);
$names = array_column($plan['names'], null, 't');
check(abs($names['Port-Navalo']['x'] - 60) <= 2 && abs($names['Port-Navalo']['y'] + 330) <= 2, 'un point tombe au bon endroit, au mètre près');
check(count(array_filter($plan['names'], fn(array $q): bool => $q['t'] === 'Rue du Phare')) === 1 && $plan['water'] && $plan['sand'] && $plan['green'] && $plan['streams'], 'eau, sable, verdure, ruisseau, et une rue nommée une seule fois');
check(count($plan['buildings']) >= 150 && array_unique(array_column($plan['roads'], 'c')) !== [1] && strlen(json_encode($plan)) < 60_000, 'maisons et chemins, en moins de 60 Ko');
$bare = (new Plan($net))->draw(47.4735, -3.0967, 1000, []);
check($bare['roads'] === [] && $bare['buildings'] === [] && $bare['names'] === [] && $bare['water'] !== [], 'seul ce que l\'auteur a choisi est gardé, avec l\'eau');
$asked = [];
(new Plan($net))->draw(47.4735, -3.0967, 10_000, []);
check(count($asked) <= 17, 'une grande zone se lit en seize tuiles au plus');
foreach (['pas du json', '{"tiles":["https://ailleurs.exemple/{z}/{x}/{y}.pbf"]}'] as $bad) {
    try { (new Plan(fn(string $u): string => $bad))->draw(47.4, -3.0, 500, []); $ok = false; } catch (RuntimeException) { $ok = true; }
    check($ok, 'sommaire refusé : ' . $bad);
}
$drawn = [];
$works = true;
$api = $make([], [], null, function (float $lat, float $lon, float $r, array $show) use (&$drawn, &$works, $net): array { $drawn[] = [$lat, $lon, $r, $show]; return $works ? (new Plan($net))->draw($lat, $lon, $r, $show) : throw new RuntimeException('coupée'); });
$secret = ['visibility' => 'privee', 'onsite' => true, 'lat' => 47.47352, 'lon' => -3.09668] + $look;
check($call('PUT', '/bottles/guide-un', $plume, $secret)[1]['guide'] === ['r' => 1000, 'show' => ['chemins', 'batiments', 'noms']], 'carte des environs : 1 km avec tout au départ');
foreach ([['r' => 3, 'show' => []], ['r' => 500, 'show' => ['x']], ['r' => 500], 'x'] as $bad) check($call('PUT', '/bottles/guide-un', $plume, ['guide' => $bad] + $secret)[0] === 422, 'carte refusée : ' . json_encode($bad));
$call('PUT', '/bottles/guide-un', $plume, ['guide' => ['r' => 500, 'show' => ['noms', 'chemins']]] + $secret);
check($call('PUT', '/bottles/guide-un', $plume, $secret)[1]['guide'] === ['r' => 500, 'show' => ['chemins', 'noms']], 'réglage gardé si une app plus ancienne ne l\'envoie pas');
$r = $call('POST', '/bottles/guide-un/throw', $plume)[1];
$s = $r['secret'];
$call('GET', "/b/$s/fiche", $plume);
$mine = fn(): array => array_column($call('GET', '/bottles', $plume)[1]['bottles'], null, 'id')['guide-un'];
check($mine()['received_at'] === null, 'l\'auteur qui regarde son lien ne compte pas comme réception');
$call('GET', "/b/$s/fiche");
$first = $mine()['received_at'];
$now += 60;
$call('GET', "/b/$s/fiche");
check($first !== null && $mine()['received_at'] === $first, 'accusé de réception : première ouverture du lien');
$works = false;
check($call('GET', "/b/$s/plan")[0] === 503, 'fournisseur en panne : réponse claire');
$works = true;
$r = $call('GET', "/b/$s/plan");
check($r[0] === 200 && $r[1]['plan']['r'] === 500 && $r[1]['plan']['buildings'] === [] && end($drawn) === [47.4735, -3.0967, 500.0, ['chemins', 'noms']], 'carte dessinée autour du point montré');
$call('GET', "/b/$s/plan");
check(count($drawn) === 2, 'dessinée une seule fois, puis gardée');
$call('PATCH', '/bottles/guide-un', $plume, ['place' => 'quartier']);
$r = $call('GET', "/b/$s/plan");
check($r[1]['plan']['r'] === 1300 && end($drawn)[0] === 47.47, 'zone choisie ensuite : la carte se refait autour d\'elle, sans le vrai point');
$call('PATCH', '/bottles/guide-un', $plume, ['place' => 'exacte']);
$walk = [[47.6, -3.09], [47.476, -3.0967], [47.4745, -3.0966], [47.4736, -3.0967]];
$seal = str_repeat('g', 32);
check($call('POST', "/b/$s/trail", null, ['receipt' => $seal, 'points' => $walk])[0] === 403, 'pas de tracé avant l\'ouverture');
$call('POST', "/b/$s/open", null, ['lat' => 47.4735, 'lon' => -3.0967, 'accuracy' => 5, 'receipt' => $seal]);
check($call('GET', '/bottles/guide-un/trails', $plume)[1]['trails'] === [], 'rien n\'est montré à l\'auteur sans le choix de la personne');
foreach (['x', [[1]], [['a', 2]], [[91, 2]], array_fill(0, 2001, [47.4735, -3.0967])] as $bad) check($call('POST', "/b/$s/trail", null, ['receipt' => $seal, 'points' => $bad])[0] === 422, 'tracé refusé : ' . substr(json_encode($bad), 0, 30));
check($call('POST', "/b/$s/trail", null, ['receipt' => $seal, 'points' => $walk])[1] === ['points' => 3], 'le tracé loin des environs n\'est pas gardé');
check($call('GET', '/bottles/guide-un/trails', $plume)[1]['trails'][0]['points'] == array_slice($walk, 1) && $call('GET', '/bottles/guide-un/trails', $login('curieux@exemple.fr'))[0] === 404, 'l\'auteur voit le tracé, personne d\'autre');
$call('POST', "/b/$s/trail", null, ['receipt' => $seal, 'points' => []]);
check($call('GET', '/bottles/guide-un/trails', $plume)[1]['trails'] === [], 'la personne peut le retirer');
$call('POST', "/b/$s/trail", null, ['receipt' => $seal, 'points' => $walk]);
$redo = $call('POST', '/bottles/guide-un/again', $plume, ['id' => 'guide-deux'])[1];
check($redo['received_at'] === null && $redo['guide'] === ['r' => 500, 'show' => ['chemins', 'noms']] && $call('GET', '/bottles/guide-deux/trails', $plume)[1]['trails'] === [], 'jetée à nouveau : la carte suit, pas l\'accusé de réception ni les tracés');
$call('DELETE', '/bottles/guide-un', $plume);
check($store->one('SELECT COUNT(*) AS n FROM plans')['n'] == 0 && $store->one("SELECT COUNT(*) AS n FROM finds WHERE trail IS NOT NULL")['n'] == 0, 'bouteille supprimée : carte et tracés effacés');

// ---------- Toutes les bouteilles depuis le début ----------
$ages = $login('ages@exemple.fr'); $call('PATCH', '/me', $ages, ['name' => 'Secret']);
$was = $call('GET', '/carte/depuis')[1];
$sum = fn(array $r, int $i): int => array_sum(array_column($r['days'], $i));
$jete = function (string $id, array $more, ?string $end = null) use ($call, $ages, $draft): array { $call('PUT', "/bottles/$id", $ages, $more + $draft); return $call('POST', "/bottles/$id/throw", $ages, ['expires_at' => $end])[1]; };
$jete('depuis-privee', ['lat' => 7.12345, 'lon' => 8.12345]);
$jete('depuis-zone', ['visibility' => 'publique', 'place' => 'quartier', 'lat' => 9.12345, 'lon' => 8.12345]);
$jete('depuis-finie', ['visibility' => 'publique', 'place' => 'exacte', 'lat' => 11.12345, 'lon' => 8.12345], gmdate('Y-m-d\TH:i:s\Z', $now + 2 * 86400));
$is = $call('GET', '/carte/depuis')[1];
$has = fn(array $r, float $lat, float $lon): bool => (bool)array_filter($r['points'], fn(array $p): bool => $p[0] == $lat && $p[1] == $lon);
check($sum($is, 1) === $sum($was, 1) + 3 && count($is['points']) === count($was['points']) + 2, 'depuis le début : les privées sont comptées, jamais placées');
check($has($is, 9.12, 8.12) && $has($is, 11.1235, 8.1235) && !str_contains(json_encode($is), 'Secret') && !str_contains(json_encode($is), 'depuis-') && !str_contains(json_encode($is), '7.12'), 'depuis le début : position choisie par l\'auteur, ni nom ni identifiant');
$now += 3 * 86400;
$is = $call('GET', '/carte/depuis')[1];
check($has($is, 11.1, 8.1) && !$has($is, 11.1235, 8.1235), 'depuis le début : une bouteille terminée garde un point, sans son lieu exact');
$ages = $login('ages@exemple.fr');
$call('DELETE', '/bottles/depuis-finie', $ages);
check($sum($call('GET', '/carte/depuis')[1], 1) === $sum($is, 1) - 1, 'depuis le début : une bouteille supprimée ne compte plus');

echo "\n$n tests, $fails échec(s)\n";
exit($fails ? 1 : 0);
