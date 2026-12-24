<?php
declare(strict_types=1);

/**
 * Remet une sauvegarde dans une base vide : php server/outils/restaurer.php <dossier avec base.jsonl et fichiers.tar déjà extrait>
 * BO_PRIVATE désigne le dossier du serveur à remplir, avec son config.php et son code (lib/).
 * Refuse une base qui contient déjà un compte. N'affiche que des nombres.
 */
$from = rtrim($argv[1] ?? '', '/');
$priv = getenv('BO_PRIVATE') ?: getenv('HOME') . '/bouteille-private';
$config = require $priv . '/config.php';
require_once $priv . '/lib/Store.php';
$stop = function (string $why): never { fwrite(STDERR, "$why\n"); exit(1); };

$lines = @fopen("$from/base.jsonl", 'rb') ?: $stop('Sauvegarde introuvable.');
// Lecture complète avant d'écrire : une sauvegarde coupée est refusée.
$n = 0; $end = null;
while (($l = fgets($lines)) !== false) { $r = json_decode($l, true); if (($r[0] ?? '') === 'fin') $end = $r[1]; else $n++; }
if ($end !== $n) $stop('Sauvegarde incomplète : rien n\'est restauré.');

$db = new PDO($config['dsn'], $config['db_user'] ?? null, $config['db_password'] ?? null, str_starts_with($config['dsn'], 'mysql:') ? [PDO::MYSQL_ATTR_INIT_COMMAND => 'SET NAMES utf8mb4'] : []);
$store = new Store($db);
$store->migrate();
if ((int)$store->one('SELECT COUNT(*) AS n FROM users')['n'] !== 0) $stop('Cette base contient déjà des comptes : rien n\'est restauré.');
rewind($lines);
$store->transaction(function () use ($store, $lines): void {
    while (($l = fgets($lines)) !== false) {
        [$t, $row] = json_decode($l, true, 512, JSON_THROW_ON_ERROR);
        // La base neuve connaît déjà sa version. Une sauvegarde plus ancienne se remet : ses colonnes manquantes ont une valeur par défaut.
        if ($t === 'fin' || $t === 'etat') continue;
        $cols = array_keys($row);
        if (preg_grep('/^[a-z_]+$/', [$t, ...$cols], PREG_GREP_INVERT)) throw new RuntimeException('Sauvegarde illisible');
        $store->run("INSERT INTO $t (" . implode(', ', $cols) . ') VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ')', array_values($row));
    }
});

// La clé rend valables les connexions et les reçus de découverte.
if (is_file("$from/cle")) { copy("$from/cle", "$priv/cle"); chmod("$priv/cle", 0600); }
$to = $config['media'] ?? "$priv/fichiers";
if (!is_dir($to)) mkdir($to, 0700, true);
foreach (glob("$from/fichiers/*") ?: [] as $f) copy($f, "$to/" . basename($f));
$lost = count(array_filter($store->all('SELECT id FROM media WHERE ready = 1'), fn(array $m): bool => !is_file("$to/{$m['id']}")));
echo "$n lignes restaurées, $lost fichier(s) manquant(s)\n";
exit($lost ? 1 : 0);
