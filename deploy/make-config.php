<?php
// Écrit la configuration du serveur à partir des secrets GitHub : php deploy/make-config.php > config.php
declare(strict_types=1);
$need = function (string $k): string {
    $v = trim((string)getenv($k));
    if ($v === '') { fwrite(STDERR, "Secret manquant : $k\n"); exit(1); }
    return $v;
};
$opt = fn(string $k): string => trim((string)getenv($k));
$list = fn(string $v): array => array_values(array_filter(array_map(fn($e) => strtolower(trim($e)), preg_split('/[\s,;]+/', $v))));
$emails = $list($need('BO_BETA_EMAILS'));
echo "<?php\nreturn " . var_export([
    'dsn' => "mysql:host={$need('BO_DB_HOST')};dbname={$need('BO_DB_NAME')};charset=utf8mb4",
    'db_user' => trim((string)getenv('BO_DB_USER')) ?: $need('BO_DB_NAME'),
    'db_password' => $need('BO_DB_PASSWORD'),
    'mail_from' => 'contact@bouteilleocean.com',
    // Mot de passe de la boîte ci-dessus, facultatif : les e-mails partent alors par elle, signés.
    'smtp_password' => trim((string)getenv('BO_SMTP_PASSWORD')),
    'contact' => 'contact@bouteilleocean.com',
    'site' => 'https://bouteilleocean.com',
    // Bêta fermée. Pour ouvrir au public, remplacer par une liste vide, une fois BO_ADMIN_EMAILS rempli : les bouteilles avec fichier attendent alors l'accord de la modération.
    'beta_emails' => $emails,
    'admin_emails' => $list((string)getenv('BO_ADMIN_EMAILS')),
    // Compte de l'examinateur d'Apple : code fixe à 6 chiffres. Sans ces deux secrets, il n'existe pas.
    'review' => ['email' => trim((string)getenv('BO_REVIEW_EMAIL')), 'code' => trim((string)getenv('BO_REVIEW_CODE'))],
    // Pour que les liens du site s'ouvrent dans l'app iPhone.
    'apple_team' => trim((string)getenv('BO_APPLE_TEAM')),
    // Autres façons de se connecter. Un réglage qui manque : ce mode n'est pas proposé.
    'login' => [
        'google' => ['id' => $opt('BO_GOOGLE_LOGIN_ID'), 'secret' => $opt('BO_GOOGLE_LOGIN_SECRET')],
        'apple' => ['id' => $opt('BO_APPLE_LOGIN_ID'), 'team' => $opt('BO_APPLE_TEAM'), 'key_id' => $opt('BO_APPLE_LOGIN_KEY_ID'), 'key' => $opt('BO_APPLE_LOGIN_KEY')],
        'sms' => ['key' => $opt('BO_SMS_KEY'), 'secret' => $opt('BO_SMS_SECRET'), 'consumer' => $opt('BO_SMS_CONSUMER'), 'service' => $opt('BO_SMS_SERVICE'), 'sender' => $opt('BO_SMS_SENDER')],
        // Pays où un code part par SMS, et nombre de SMS par jour pour tout le service.
        'sms_prefixes' => ['+33'],
        'sms_a_day' => 100,
    ],
    'proxy_key' => $need('BO_PROXY_KEY'),
    'google_maps_key' => trim((string)getenv('BO_GOOGLE_MAPS_KEY')),
    // Clé à part, jamais montrée : limitée à « Routes API ». Sans elle, l'app ouvre Google Maps.
    'google_routes_key' => trim((string)getenv('BO_GOOGLE_ROUTES_KEY')),
], true) . ";\n";
