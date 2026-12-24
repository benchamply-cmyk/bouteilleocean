<?php
declare(strict_types=1);

/**
 * Copie toute la base sur la sortie, une ligne JSON par enregistrement. Lancé chez OVH par la sauvegarde (deploy/sauvegarde.yml).
 * La sortie contient des données personnelles : elle part directement dans une archive chiffrée, jamais dans un journal.
 */
$priv = getenv('BO_PRIVATE') ?: getenv('HOME') . '/bouteille-private';
$config = require $priv . '/config.php';

$mysql = str_starts_with($config['dsn'], 'mysql:');
$db = new PDO($config['dsn'], $config['db_user'] ?? null, $config['db_password'] ?? null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    + ($mysql ? [PDO::MYSQL_ATTR_INIT_COMMAND => 'SET NAMES utf8mb4', PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => false] : []));
// Les codes de connexion et les compteurs d'usage ne durent que quelques minutes : inutile de les garder.
$skip = ['login_codes', 'hits', 'sqlite_sequence'];
$tables = array_diff($db->query($mysql ? 'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME' : "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")->fetchAll(PDO::FETCH_COLUMN), $skip);
// Une seule photo de la base, même si quelqu'un écrit pendant la copie.
if ($mysql) { $db->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ'); $db->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY'); }
$n = 0;
foreach ($tables as $t) {
    foreach ($db->query("SELECT * FROM $t") as $row) {
        echo json_encode([$t, $row], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION), "\n";
        $n++;
    }
}
// Dernière ligne : sans elle, la copie a été coupée.
echo json_encode(['fin', $n]), "\n";
