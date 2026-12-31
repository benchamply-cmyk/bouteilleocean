<?php
// Écrit la configuration du serveur à partir des secrets GitHub : php deploy/make-config.php > config.php
declare(strict_types=1);
$need = function (string $k): string {
    $v = trim((string)getenv($k));
    if ($v === '') { fwrite(STDERR, "Secret manquant : $k\n"); exit(1); }
    return $v;
};
$list = fn(string $v): array => array_values(array_filter(array_map(fn($e) => strtolower(trim($e)), preg_split('/[\s,;]+/', $v))));
// Nouvelle boîte dès que son mot de passe est posé, l'ancienne sinon : les e-mails ne s'arrêtent pas entre les deux.
$new = trim((string)getenv('BO_SMTP_PASSWORD_BOTTLE_EARTH'));
$box = $new !== '' ? 'contact@bottle-earth.com' : 'contact@bouteilleocean.com';
$emails = $list($need('BO_BETA_EMAILS'));
// Le journal de mise en ligne dit ce qui manque aux notifications, jamais la clé.
$push = array_filter(['BO_APNS_KEY_P8', 'BO_APNS_KEY_ID', 'BO_APPLE_TEAM'], fn(string $k): bool => trim((string)getenv($k)) === '');
fwrite(STDERR, match (true) {
    $push !== [] => '::warning::Notifications immédiates éteintes, secret absent : ' . implode(', ', $push),
    openssl_pkey_get_private(trim((string)getenv('BO_APNS_KEY_P8'))) === false => '::warning::Notifications immédiates éteintes : BO_APNS_KEY_P8 doit contenir tout le fichier .p8, avec ses lignes BEGIN et END',
    default => '::notice::Notifications immédiates : clé Apple en place',
} . "\n");
echo "<?php\nreturn " . var_export([
    'dsn' => "mysql:host={$need('BO_DB_HOST')};dbname={$need('BO_DB_NAME')};charset=utf8mb4",
    'db_user' => trim((string)getenv('BO_DB_USER')) ?: $need('BO_DB_NAME'),
    'db_password' => $need('BO_DB_PASSWORD'),
    'mail_from' => $box,
    // Mot de passe de la boîte ci-dessus, facultatif : les e-mails partent alors par elle, signés.
    'smtp_password' => $new !== '' ? $new : trim((string)getenv('BO_SMTP_PASSWORD')),
    'contact' => $box,
    'site' => 'https://bottle-earth.com',
    // Bêta fermée. Pour ouvrir au public, remplacer par une liste vide, une fois BO_ADMIN_EMAILS rempli : les bouteilles avec fichier attendent alors l'accord de la modération.
    'beta_emails' => $emails,
    'admin_emails' => $list((string)getenv('BO_ADMIN_EMAILS')),
    // Compte de l'examinateur d'Apple : code fixe à 6 chiffres. Sans ces deux secrets, il n'existe pas.
    'review' => ['email' => trim((string)getenv('BO_REVIEW_EMAIL')), 'code' => trim((string)getenv('BO_REVIEW_CODE'))],
    // Pour que les liens du site s'ouvrent dans l'app iPhone.
    'apple_team' => trim((string)getenv('BO_APPLE_TEAM')),
    // Notifications immédiates sur iPhone, facultatives : clé APNs (contenu du fichier .p8) et son identifiant.
    'apns_key' => trim((string)getenv('BO_APNS_KEY_P8')),
    'apns_key_id' => trim((string)getenv('BO_APNS_KEY_ID')),
    'proxy_key' => $need('BO_PROXY_KEY'),
    'google_maps_key' => trim((string)getenv('BO_GOOGLE_MAPS_KEY')),
    // Clé à part, jamais montrée : limitée à « Routes API ». Sans elle, l'app ouvre Google Maps.
    'google_routes_key' => trim((string)getenv('BO_GOOGLE_ROUTES_KEY')),
], true) . ";\n";
