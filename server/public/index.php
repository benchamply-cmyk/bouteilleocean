<?php
declare(strict_types=1);

// Point d'entrée de l'API (api.bouteilleocean.com, relayé par bottle-earth.com/api et bouteilleocean.com/api). Le code et la configuration sont hors du dossier public.
$priv = getenv('BO_PRIVATE') ?: dirname(__DIR__) . '/bouteille-private';
$config = require $priv . '/config.php';
require_once $priv . '/lib/Api.php';
require_once $priv . '/lib/Relay.php';
require_once $priv . '/lib/Smtp.php';
require_once $priv . '/lib/Trajet.php';
require_once $priv . '/lib/Push.php';
require_once $priv . '/lib/Plan.php';

/** Clé secrète du serveur, tirée au premier démarrage puis conservée hors du dossier public. */
function server_key(string $file): string
{
    if (!is_file($file)) {
        $tmp = $file . '.' . bin2hex(random_bytes(6));
        umask(0077);
        // link() échoue si la clé vient d'être créée par une autre requête : la première gagne.
        if (file_put_contents($tmp, bin2hex(random_bytes(32))) !== 64) throw new RuntimeException('Clé du serveur impossible à écrire');
        @link($tmp, $file);
        unlink($tmp);
    }
    return (string)file_get_contents($file);
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

try {
    $mysql = str_starts_with($config['dsn'], 'mysql:');
    $pdo = new PDO($config['dsn'], $config['db_user'] ?? null, $config['db_password'] ?? null, $mysql ? [PDO::MYSQL_ATTR_INIT_COMMAND => 'SET NAMES utf8mb4', PDO::MYSQL_ATTR_FOUND_ROWS => true] : []);
    $store = new Store($pdo);
    $store->migrate();
    $from = $config['mail_from'];
    // Avec le mot de passe de la boîte, l'e-mail part par elle et porte la signature du domaine. Sans lui, ou si elle ne répond pas, l'envoi simple de l'hébergement prend le relais.
    $smtp = ($config['smtp_password'] ?? '') === '' ? null : new Smtp($config['smtp_host'] ?? 'ssl://ssl0.ovh.net:465', $from, $config['smtp_password']);
    $box = isset($config['mail']) ? null : new Boite($store, $smtp, static function (string $to, string $subject, string $body, ?array $file) use ($from): bool {
        [$head, $content] = Smtp::content($body, $file);
        return mail($to, mb_encode_mimeheader($subject, 'UTF-8'), $content, implode("\r\n", ["From: Bottle Earth <$from>", ...$head]), "-f$from");
    }, time(...));
    $mail = $config['mail'] ?? $box->send(...);
    $api = new Api($store, $config['key'] ?? server_key($priv . '/cle'), $mail, time(...), new Media($config['media'] ?? $priv . '/fichiers'), $config['beta_emails'] ?? [], $config['contact'] ?? '', $config['site'] ?? 'https://bottle-earth.com', $config['google_maps_key'] ?? '', $config['admin_emails'] ?? [], $config['review'] ?? [], $config['apple_team'] ?? '',
        ($config['google_routes_key'] ?? '') === '' ? null : (new Trajet($config['google_routes_key']))->find(...),
        push: ($config['apns_key'] ?? '') === '' || ($config['apns_key_id'] ?? '') === '' || ($config['apple_team'] ?? '') === '' || !Push::possible() ? null : (new Push($store, $config['apns_key'], $config['apns_key_id'], $config['apple_team'], 'com.bouteilleocean.app', time(...)))->send(...),
        plan: (($config['plan'] ?? null) ? $config['plan']() : new Plan())->draw(...));
    $headers = array_change_key_case(getallheaders(), CASE_LOWER);
    $uri = (string)preg_replace('#^/api(?=/|$)#', '', $_SERVER['REQUEST_URI'] ?? '/');
    $ip = Relay::clientIp($config['proxy_key'] ?? '', $headers, $_SERVER['REMOTE_ADDR'] ?? '', time());
    // L'état du serveur reste lisible sans passer par le site : la mise en ligne s'en sert pour vérifier la base.
    [$code, $out] = $ip === null && $uri !== '/health'
        ? [403, ['error' => 'relais', 'message' => 'Passe par bottle-earth.com.']]
        : $api->handle($_SERVER['REQUEST_METHOD'], $uri, $headers, (string)file_get_contents('php://input'), (string)$ip);
} catch (Throwable $e) {
    error_log('bouteille-ocean: ' . $e->getMessage());
    [$code, $out] = [500, ['error' => 'serveur', 'message' => 'Le serveur a un problème. Réessaie plus tard.']];
}
http_response_code($code);
// Connexion du site : illisible par les scripts, envoyée à ce site seulement. Un an : c'est le serveur qui décide de la vraie fin.
if (isset($api) && $api->cookie !== null) setcookie(Api::COOKIE, $api->cookie, ['expires' => $api->cookie === '' ? 1 : time() + 365 * 86400, 'path' => '/api', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
if (isset($out['__file'])) {
    if ($out['partial']) {
        http_response_code(206);
        header("Content-Range: bytes {$out['from']}-{$out['to']}/{$out['size']}");
    }
    header('Accept-Ranges: bytes');
    header('Content-Type: ' . $out['__type']);
    header('Content-Length: ' . ($out['to'] - $out['from'] + 1));
    // Gardé par le navigateur de la personne, jamais par le relais.
    header('Cache-Control: private, max-age=3600');
    header('Netlify-CDN-Cache-Control: no-store');
    $f = fopen($out['__file'], 'rb');
    fseek($f, $out['from']);
    for ($left = $out['to'] - $out['from'] + 1; $left > 0 && !feof($f) && !connection_aborted(); $left -= 262144) echo fread($f, min($left, 262144));
    exit;
}
if (isset($out['__raw'])) {
    header('Content-Type: ' . $out['__type']);
    header('Cache-Control: public, max-age=' . ($out['__age'] ?? 300));
    // Le site n'ajoute pas ses en-têtes aux réponses relayées. Ces pages n'exécutent aucun script.
    header("Content-Security-Policy: default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'");
    echo $out['__raw'];
    exit;
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
// Une fois la réponse partie : notifications, contrôle de la boîte e-mail, e-mails de nouvelles, effacements prévus et bilan de la semaine, une fois par jour.
if (isset($api)) {
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    try { $api->ringAll(); } catch (Throwable $e) { error_log('bouteille-ocean, notification : ' . $e->getMessage()); }
    try { $box?->verify((string)filemtime($priv . '/config.php')); $api->news(); $api->daily(); } catch (Throwable $e) { error_log('bouteille-ocean, tâche du jour : ' . $e->getMessage()); }
}
