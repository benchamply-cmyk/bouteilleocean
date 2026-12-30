<?php
// Écrit la configuration du serveur à partir des secrets GitHub : php deploy/make-config.php > config.php
declare(strict_types=1);
$need = function (string $k): string {
    $v = trim((string)getenv($k));
    if ($v === '') { fwrite(STDERR, "Secret manquant : $k\n"); exit(1); }
    return $v;
};
$list = fn(string $v): array => array_values(array_filter(array_map(fn($e) => strtolower(trim($e)), preg_split('/[\s,;]+/', $v))));
// Inscription ouverte à tous : sans compte de modération, une bouteille avec fichier attendrait un accord que personne ne peut donner.
$admins = $list($need('BO_ADMIN_EMAILS'));
echo "<?php\nreturn " . var_export([
    'dsn' => "mysql:host={$need('BO_DB_HOST')};dbname={$need('BO_DB_NAME')};charset=utf8mb4",
    'db_user' => trim((string)getenv('BO_DB_USER')) ?: $need('BO_DB_NAME'),
    'db_password' => $need('BO_DB_PASSWORD'),
    'mail_from' => 'contact@bouteilleocean.com',
    // Mot de passe de la boîte ci-dessus, facultatif : les e-mails partent alors par elle, signés.
    'smtp_password' => trim((string)getenv('BO_SMTP_PASSWORD')),
    'contact' => 'contact@bouteilleocean.com',
    'site' => 'https://bouteilleocean.com',
    // Liste vide : inscription ouverte à tous, et les bouteilles publiques avec fichier attendent l'accord de la modération. Pour refermer, voir « Mettre en ligne » dans le README.
    'beta_emails' => [],
    'admin_emails' => $admins,
    // Compte de l'examinateur d'Apple : code fixe à 6 chiffres. Sans ces deux secrets, il n'existe pas.
    'review' => ['email' => trim((string)getenv('BO_REVIEW_EMAIL')), 'code' => trim((string)getenv('BO_REVIEW_CODE'))],
    // Pour que les liens du site s'ouvrent dans l'app iPhone.
    'apple_team' => trim((string)getenv('BO_APPLE_TEAM')),
    'proxy_key' => $need('BO_PROXY_KEY'),
    'google_maps_key' => trim((string)getenv('BO_GOOGLE_MAPS_KEY')),
    // Clé à part, jamais montrée : limitée à « Routes API ». Sans elle, l'app ouvre Google Maps.
    'google_routes_key' => trim((string)getenv('BO_GOOGLE_ROUTES_KEY')),
], true) . ";\n";
