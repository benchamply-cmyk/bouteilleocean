<?php
// Réglages du serveur local seulement. La clé n'a aucune valeur ailleurs.
return [
    'dsn' => 'sqlite:' . (getenv('BO_LOCAL_DB') ?: sys_get_temp_dir() . '/bouteille-ocean.sqlite'),
    'key' => 'cle-locale-sans-valeur-0123456789abcdef',
    'site' => 'http://localhost:8080',
    'mail_from' => 'local@localhost',
    'contact' => 'contact@localhost',
    'admin_emails' => ['moderation@essai.test'],
    // BO_LOCAL_BETA=1 : inscription fermée, comme en ligne.
    'beta_emails' => getenv('BO_LOCAL_BETA') ? ['proche@essai.test'] : [],
    'media' => sys_get_temp_dir() . '/bouteille-ocean-fichiers',
    'google_maps_key' => getenv('BO_LOCAL_GOOGLE') ?: '',
    'google_routes_key' => getenv('BO_LOCAL_ROUTES') ?: '',
    'mail' => static function (string $to, string $subject, string $body): bool { error_log("E-mail pour $to : $body"); return true; },
];
