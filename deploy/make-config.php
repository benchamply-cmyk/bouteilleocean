<?php
// Écrit la configuration du serveur à partir des secrets GitHub : php deploy/make-config.php > config.php
declare(strict_types=1);
$need = function (string $k): string {
    $v = trim((string)getenv($k));
    if ($v === '') { fwrite(STDERR, "Secret manquant : $k\n"); exit(1); }
    return $v;
};
$emails = array_values(array_filter(array_map(fn($e) => strtolower(trim($e)), preg_split('/[\s,;]+/', $need('BO_BETA_EMAILS')))));
echo "<?php\nreturn " . var_export([
    'dsn' => "mysql:host={$need('BO_DB_HOST')};dbname={$need('BO_DB_NAME')};charset=utf8mb4",
    'db_user' => trim((string)getenv('BO_DB_USER')) ?: $need('BO_DB_NAME'),
    'db_password' => $need('BO_DB_PASSWORD'),
    'mail_from' => 'contact@bouteilleocean.com',
    'contact' => 'contact@bouteilleocean.com',
    'site' => 'https://bouteilleocean.com',
    // Bêta fermée. Pour ouvrir au public, remplacer par une liste vide, une fois la modération prête.
    'beta_emails' => $emails,
    'proxy_key' => $need('BO_PROXY_KEY'),
    'google_maps_key' => trim((string)getenv('BO_GOOGLE_MAPS_KEY')),
], true) . ";\n";
