<?php
declare(strict_types=1);

/**
 * Contrôle de la vraie base, sans y laisser de trace : tout se passe dans une transaction annulée à la fin.
 * Le journal est public : il ne dit que « ok » ou « ÉCHEC », jamais une adresse, un nombre de personnes ou un contenu.
 */
$priv = getenv('BO_PRIVATE') ?: getenv('HOME') . '/bouteille-private';
$config = require $priv . '/config.php';
require_once $priv . '/lib/Api.php';

/** L'API ouvre ses propres transactions : ici, elles deviennent des points de reprise dans la nôtre, jamais validée. */
final class BaseSansTrace extends PDO
{
    public function beginTransaction(): bool { return $this->exec('SAVEPOINT controle') !== false; }
    public function commit(): bool { return $this->exec('RELEASE SAVEPOINT controle') !== false; }
    public function rollBack(): bool { return $this->exec('ROLLBACK TO SAVEPOINT controle') !== false; }
}

$fails = 0;
$n = 0;
function check(bool $ok, string $label): void
{
    global $fails, $n;
    $n++;
    if (!$ok) $fails++;
    echo ($ok ? 'ok : ' : 'ÉCHEC : ') . $label . "\n";
}

$connect = function (string $class) use ($config): PDO {
    $db = new $class($config['dsn'], $config['db_user'], $config['db_password'], [PDO::MYSQL_ATTR_INIT_COMMAND => 'SET NAMES utf8mb4', PDO::MYSQL_ATTR_FOUND_ROWS => true]);
    // Attente courte et verrous limités aux lignes du contrôle : les vrais visiteurs passent d'abord.
    $db->exec('SET SESSION innodb_lock_wait_timeout = 5');
    $db->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
    return $db;
};
$dir = sys_get_temp_dir() . '/bo-controle-' . bin2hex(random_bytes(6));
$db = null;
$tag = bin2hex(random_bytes(6));

try {
    $db = $connect(BaseSansTrace::class);
    $store = new Store($db);
    $other = new Store($connect(PDO::class));

    // ---------- Structure : la base en ligne comparée à celle que crée le code ----------
    $model = new PDO('sqlite::memory:');
    (new Store($model))->migrate();
    $tables = $model->query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")->fetchAll(PDO::FETCH_COLUMN);
    $real = [];
    foreach ($other->all('SELECT TABLE_NAME AS t, ENGINE AS e, TABLE_COLLATION AS c FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()') as $r) $real[$r['t']] = $r;
    foreach ($tables as $t) {
        if (!isset($real[$t])) { check(false, "table $t présente"); continue; }
        $want = [];
        $keys = [];
        foreach ($model->query("PRAGMA table_info($t)")->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $type = strtolower($c['type']);
            $want[$c['name']] = ($type === 'double precision' ? 'double' : $type) . ($c['notnull'] || $c['pk'] ? ' obligatoire' : '');
        }
        foreach ($model->query("PRAGMA index_list($t)")->fetchAll(PDO::FETCH_ASSOC) as $i) {
            if ($i['unique']) $keys[] = implode(',', array_column($model->query("PRAGMA index_info({$i['name']})")->fetchAll(PDO::FETCH_ASSOC), 'name'));
        }
        $have = [];
        foreach ($other->all('SELECT COLUMN_NAME AS n, COLUMN_TYPE AS t, IS_NULLABLE AS v FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [$t]) as $c) {
            $have[$c['n']] = (string)preg_replace('/^int\(\d+\)$/', 'int', strtolower($c['t'])) . ($c['v'] === 'NO' ? ' obligatoire' : '');
        }
        $got = array_column($other->all('SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS k FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND NON_UNIQUE = 0 GROUP BY INDEX_NAME', [$t]), 'k');
        ksort($want); ksort($have); sort($keys); sort($got);
        check($want === $have, "$t : colonnes, types et champs obligatoires conformes au code");
        check($keys === $got, "$t : clés et unicités conformes au code");
        check($real[$t]['e'] === 'InnoDB' && str_starts_with((string)$real[$t]['c'], 'utf8mb4'), "$t : annulation possible (InnoDB) et tous les caractères acceptés (utf8mb4)");
    }
    check(array_diff(array_keys($real), $tables) === [], 'aucune table étrangère à Bouteille Ocean');
    $grants = implode(' ', array_map(fn(array $r): string => (string)current($r), $other->all('SHOW GRANTS')));
    check(str_contains($grants, 'ALL PRIVILEGES') || preg_match('/CREATE\b.*ALTER\b|ALTER\b.*CREATE\b/', $grants) === 1, 'droit de faire évoluer les tables');
    // Sans InnoDB, une annulation ne rend rien : on n'écrit pas.
    if (array_filter($tables, fn(string $t): bool => ($real[$t]['e'] ?? '') !== 'InnoDB') !== []) throw new RuntimeException('structure');

    // ---------- Parcours complet par le vrai code, dans une transaction jamais validée ----------
    $db->exec('START TRANSACTION');
    $mails = [];
    $now = time();
    $api = new Api($store, bin2hex(random_bytes(32)), function (string $to, string $s, string $b) use (&$mails): bool { $mails[] = [$to, $s, $b]; return true; },
        function () use (&$now): int { return $now; }, new Media($dir), [], 'contact@exemple.invalid', adminEmails: ["auteur-$tag@exemple.fr"]);
    $call = fn(string $m, string $p, ?string $t = null, ?array $in = null): array => $api->handle($m, $p, $t ? ['authorization' => "Bearer $t"] : [], $in === null ? '' : (string)json_encode($in), "controle-$tag");
    $login = function (string $who) use ($call, &$mails, $tag): ?string {
        $call('POST', '/auth/code', null, ['email' => "$who-$tag@exemple.fr"]);
        preg_match('/\d{6}/', (string)(end($mails)[2] ?? ''), $m);
        return $call('POST', '/auth/verify', null, ['email' => "$who-$tag@exemple.fr", 'code' => $m[0] ?? ''])[1]['token'] ?? null;
    };
    $author = $login('auteur');
    $finder = $login('chercheur');
    check($author !== null && $finder !== null, 'compte créé et connexion par code');
    $name = 'Zoë Lœuf 🧭';
    $call('PATCH', '/me', $author, ['name' => $name]);
    check($call('GET', '/me', $author)[1]['name'] === $name, 'nom relu à l\'identique, accents et emoji compris');

    $id = "controle-$tag";
    $body = "À l'Île-d'Ouessant, où « ça » souffle : œuf, naïve, ÿ, €\n🌊🍾 👨‍👩‍👧 日本 عربي";
    $spot = ['lat' => 48.384561, 'lon' => -4.495213];
    $draft = ['title' => 'Trésor d\'été 🏴‍☠️', 'body' => $body, 'recipient' => '', 'visibility' => 'publique', 'preview' => 'Près du phare ⚓', 'shown' => []] + $spot;
    $c = $call('PUT', "/bottles/$id", $author, $draft)[0];
    $call('PUT', "/bottles/$id", $author, $draft);
    check($c === 200 && count($call('GET', '/bottles', $author)[1]['bottles']) === 1, 'brouillon enregistré, sans doublon au renvoi');
    $row = $store->one('SELECT * FROM bottles WHERE id = ?', [$id]);
    check($row !== null && $row['body'] === $body && $row['title'] === $draft['title'], 'message long, accents, emojis et autres alphabets relus à l\'identique');
    check($row !== null && (float)$row['lat'] === $spot['lat'] && (float)$row['lon'] === $spot['lon'], 'position GPS relue sans arrondi');

    $img = imagecreatetruecolor(60, 40);
    ob_start(); imagejpeg($img); $jpeg = (string)ob_get_clean();
    $key = $call('POST', "/bottles/$id/media", $author, ['id' => "photo-$tag", 'kind' => 'photo', 'size' => strlen($jpeg)])[1]['key'] ?? '';
    check(($api->handle('PUT', "/media/photo-$tag/$key/0", [], $jpeg)[1]['ready'] ?? false) === true, 'photo reçue, contrôlée et rattachée');

    $sea = $call('POST', "/bottles/$id/throw", $author, []);
    check($sea[0] === 200 && $sea[1]['num'] === 1, 'bouteille jetée, numéro attribué');
    $here = $spot + ['accuracy' => 5];
    $open = $call('POST', "/carte/$id/open", $finder, $here);
    check($open[0] === 200 && $open[1]['body'] === $body, 'ouverte sur place, contenu exact');
    check($call('POST', "/carte/$id/open", null, ['lat' => 0, 'lon' => 0, 'accuracy' => 5])[0] === 403, 'refusée loin du lieu');
    check($call('POST', "/carte/$id/note", null, ['receipt' => $open[1]['receipt'] ?? '', 'name' => 'Léa', 'note' => 'Trouvée ! 🎉'])[0] === 200 && $call('GET', "/bottles/$id/log", $author)[1]['log'][0]['note'] === 'Trouvée ! 🎉', 'mot du carnet écrit et relu');

    $refused = function (string $sql, array $args) use ($store): bool {
        try { $store->run($sql, $args); return false; } catch (PDOException) { return true; }
    };
    $insert = 'INSERT INTO bottles (' . implode(', ', array_keys((array)$row)) . ') VALUES (' . implode(', ', array_fill(0, count((array)$row), '?')) . ')';
    $fresh = (array)$store->one('SELECT * FROM bottles WHERE id = ?', [$id]);
    $variant = fn(array $x): array => array_values(array_replace($fresh, $x));
    check($refused($insert, $variant(['num' => 90001, 'secret' => "s-$tag"])), 'deux bouteilles avec le même identifiant : refusé');
    check($refused($insert, $variant(['id' => "$id-b", 'num' => 90001])), 'deux bouteilles avec le même lien secret : refusé');
    check($refused($insert, $variant(['id' => "$id-c", 'secret' => "s-$tag"])), 'deux bouteilles avec le même numéro : refusé');
    check($refused($insert, $variant(['id' => "$id-d", 'num' => 90002, 'secret' => "t-$tag", 'title' => str_repeat('x', 121)])), 'texte trop long : refusé, jamais coupé en silence');
    check($refused($insert, $variant(['id' => "$id-e", 'num' => 90003, 'secret' => "u-$tag", 'title' => null])), 'champ obligatoire vide : refusé');
    check($store->one('SELECT COUNT(*) AS n FROM bottles WHERE id LIKE ?', ["$id%"])['n'] == 1, 'aucun refus ne laisse de ligne à moitié écrite');

    try {
        $store->transaction(function () use ($store, $id): void {
            $store->run('DELETE FROM bottles WHERE id = ?', [$id]);
            throw new RuntimeException('essai');
        });
    } catch (RuntimeException) {
    }
    check($store->one('SELECT id FROM bottles WHERE id = ?', [$id]) !== null, 'opération interrompue : tout revient en arrière');

    $uid = $fresh['user_id'];
    $call('POST', "/carte/$id/report", null, ['reason' => 'essai']);
    check($call('DELETE', '/me', $author)[0] === 200, 'compte supprimé');
    $left = 0;
    foreach (['users' => 'id', 'sessions' => 'user_id', 'bottles' => 'user_id', 'media' => 'user_id'] as $t => $col) $left += (int)$store->one("SELECT COUNT(*) AS n FROM $t WHERE $col = ?", [$uid])['n'];
    $left += (int)$store->one('SELECT COUNT(*) AS n FROM reports WHERE bottle_id = ?', [$id])['n'];
    check($left === 0 && !is_file("$dir/photo-$tag"), 'suppression en cascade : sessions, bouteilles, fichiers et signalements effacés');
    check(count($call('GET', '/me/finds', $finder)[1]['finds'] ?? []) === 1, 'le passeport de celui qui a trouvé reste');
    $other_sees = (int)$other->one('SELECT COUNT(*) AS n FROM users WHERE email LIKE ?', ["%-$tag@exemple.fr"])['n'];
    check($other_sees === 0, 'pendant l\'essai, rien n\'est visible des visiteurs');
    $db->exec('ROLLBACK');

    $rest = 0;
    foreach (['users' => 'email', 'login_codes' => 'email', 'bottles' => 'id', 'finds' => 'bottle_id', 'media' => 'bottle_id', 'reports' => 'bottle_id'] as $t => $col) $rest += (int)$other->one("SELECT COUNT(*) AS n FROM $t WHERE $col LIKE ?", ["%$tag%"])['n'];
    check($rest === 0, 'après l\'essai : aucune donnée laissée');

    // ---------- Données déjà en place : lecture seule ----------
    $orphans = fn(string $sql): bool => (int)$other->one("SELECT COUNT(*) AS n FROM $sql")['n'] === 0;
    check($orphans('sessions s LEFT JOIN users u ON u.id = s.user_id WHERE u.id IS NULL'), 'aucune session sans compte');
    check($orphans('bottles b LEFT JOIN users u ON u.id = b.user_id WHERE u.id IS NULL'), 'aucune bouteille sans auteur');
    check($orphans('media m LEFT JOIN bottles b ON b.id = m.bottle_id WHERE b.id IS NULL'), 'aucun fichier sans bouteille');
    check($orphans('reports r LEFT JOIN bottles b ON b.id = r.bottle_id WHERE b.id IS NULL'), 'aucun signalement sans bouteille');
    $files = $config['media'] ?? $priv . '/fichiers';
    check(array_filter($other->all('SELECT id FROM media WHERE ready = 1'), fn(array $r): bool => !is_file("$files/{$r['id']}")) === [], 'chaque photo, voix ou vidéo annoncée existe sur le disque');
} catch (Throwable $e) {
    // Le message peut contenir une adresse ou un identifiant de connexion : seuls le type et la ligne sont affichés.
    check(false, 'contrôle interrompu (' . $e::class . ', ligne ' . $e->getLine() . ' de ' . basename($e->getFile()) . ')');
} finally {
    try { $db?->exec('ROLLBACK'); } catch (Throwable) { }
    foreach (glob("$dir/*") ?: [] as $f) unlink($f);
    if (is_dir($dir)) rmdir($dir);
}

echo "\n$n contrôles, $fails échec(s)\n";
exit($fails ? 1 : 0);
