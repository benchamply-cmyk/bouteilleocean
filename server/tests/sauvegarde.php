<?php
declare(strict_types=1);
// Sauvegarde puis restauration dans une base neuve, avec les vrais outils. SQLite par défaut, MySQL avec BO_TEST_DSN comme dans run.php.
require_once __DIR__ . '/../lib/Store.php';

$fails = 0; $n = 0;
function check(bool $ok, string $label): void { global $fails, $n; $n++; if (!$ok) $fails++; echo ($ok ? 'ok : ' : 'ÉCHEC : ') . $label . "\n"; }

$dir = sys_get_temp_dir() . '/bo-sauvegarde-' . bin2hex(random_bytes(4));
$mysql = getenv('BO_TEST_DSN') ?: '';
$user = getenv('BO_TEST_USER') ?: null; $password = getenv('BO_TEST_PASSWORD') ?: null;
$place = function (string $name) use ($dir, $mysql, $user, $password): array {
    mkdir("$dir/$name/fichiers", 0700, true);
    symlink(realpath(__DIR__ . '/../lib'), "$dir/$name/lib");
    $dsn = "sqlite:$dir/$name/base.sqlite";
    if ($mysql !== '') {
        $db = "bo_essai_$name";
        $root = new PDO($mysql, $user, $password);
        $root->exec("DROP DATABASE IF EXISTS $db"); $root->exec("CREATE DATABASE $db CHARACTER SET utf8mb4");
        $dsn = (string)preg_replace('/dbname=\w+/', "dbname=$db", $mysql);
    }
    file_put_contents("$dir/$name/config.php", '<?php return ' . var_export(['dsn' => $dsn, 'db_user' => $user, 'db_password' => $password], true) . ';');
    $store = new Store(new PDO($dsn, $user, $password));
    return [$store, "$dir/$name"];
};
$run = function (string $priv, string $tool, string $args = ''): array {
    exec('BO_PRIVATE=' . escapeshellarg($priv) . ' ' . escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__DIR__ . "/../outils/$tool.php") . " $args 2>/dev/null", $out, $code);
    return [$code, implode("\n", $out)];
};

[$a, $from] = $place('source');
$a->migrate();
$body = "À l'Île-d'Ouessant 🌊\nœuf \"cité\" \\ fin";
$a->run('INSERT INTO users (id, email, name, next_num, blocked, created_at) VALUES (?, ?, ?, 2, 0, ?)', ['u1', 'essai@exemple.fr', 'Zoë', '2026-12-23T00:00:00Z']);
$a->run("INSERT INTO bottles (id, user_id, num, title, body, preview, shown, recipient, lat, lon, secret, created_at, updated_at, once, hints, contents, visibility, place, found, suspended) VALUES ('b1', 'u1', 1, 'T', ?, '', 'title', '', 48.384561, -4.0, NULL, 'x', 'x', 0, '[]', '{}', 'publique', 'exacte', 0, 0)", [$body]);
$a->run("INSERT INTO media (id, bottle_id, find_id, user_id, kind, mime, size, received, ready, rank_no) VALUES ('photo-1', 'b1', NULL, 'u1', 'photo', 'image/jpeg', 5, 5, 1, 0)");
$a->run("INSERT INTO hits (k, at_ts) VALUES ('passager', 1)");
file_put_contents("$from/fichiers/photo-1", "\xFF\xD8\0ab");
file_put_contents("$from/cle", str_repeat('k', 64));

[$code, $dump] = $run($from, 'sauvegarde');
$copy = "$dir/copie";
mkdir("$copy/fichiers", 0700, true);
copy("$from/fichiers/photo-1", "$copy/fichiers/photo-1"); copy("$from/cle", "$copy/cle");
check($code === 0 && str_contains($dump, '["fin",') && !str_contains($dump, 'passager'), 'copie complète, sans les compteurs passagers');

[$b, $to] = $place('cible');
file_put_contents("$copy/base.jsonl", substr($dump, 0, (int)strrpos(trim($dump), "\n")) . "\n");
check($run($to, 'restaurer', $copy)[0] === 1, 'copie coupée : refusée');
file_put_contents("$copy/base.jsonl", "$dump\n");
check($run($to, 'restaurer', $copy)[0] === 0, 'restauration dans une base neuve');
foreach (['users', 'bottles', 'media'] as $t) check($a->all("SELECT * FROM $t") == $b->all("SELECT * FROM $t") && $b->all("SELECT * FROM $t") !== [], "$t : identique après restauration");
$x = $b->one('SELECT * FROM bottles');
check($x['body'] === $body && (float)$x['lat'] === 48.384561, 'accents, emoji et position sans perte');
check(file_get_contents("$to/fichiers/photo-1") === "\xFF\xD8\0ab" && file_get_contents("$to/cle") === str_repeat('k', 64), 'fichiers et clé du serveur remis');
check($run($to, 'restaurer', $copy)[0] === 1, 'une base déjà remplie n\'est jamais écrasée');

foreach (['source', 'cible'] as $p) { unlink("$dir/$p/lib"); }
exec('rm -rf ' . escapeshellarg($dir));
if ($mysql !== '') { $root = new PDO($mysql, $user, $password); $root->exec('DROP DATABASE bo_essai_source'); $root->exec('DROP DATABASE bo_essai_cible'); }
echo "\n$n tests, $fails échec(s)\n";
exit($fails ? 1 : 0);
