<?php
declare(strict_types=1);

/** Stockage de Bouteille Ocean. SQL compatible MySQL (production) et SQLite (tests, développement). */
final class Store
{
    public function __construct(private PDO $db)
    {
        $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        // OVH laisse MySQL en mode tolérant : un texte trop long y serait coupé en silence. Ici, il est refusé.
        if ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') $this->db->exec("SET SESSION sql_mode = CONCAT_WS(',', @@sql_mode, 'STRICT_ALL_TABLES')");
    }

    public function migrate(): void
    {
        $this->db->exec('CREATE TABLE IF NOT EXISTS users (
            id VARCHAR(32) PRIMARY KEY,
            email VARCHAR(190) NOT NULL UNIQUE,
            name VARCHAR(60) NOT NULL,
            next_num INT NOT NULL,
            blocked INT NOT NULL,
            created_at VARCHAR(20) NOT NULL
        )');
        $this->db->exec('CREATE TABLE IF NOT EXISTS login_codes (
            email VARCHAR(190) PRIMARY KEY,
            code_hash VARCHAR(64) NOT NULL,
            expires_at VARCHAR(20) NOT NULL,
            attempts INT NOT NULL
        )');
        $this->db->exec('CREATE TABLE IF NOT EXISTS sessions (
            token_hash VARCHAR(64) PRIMARY KEY,
            user_id VARCHAR(32) NOT NULL,
            expires_at VARCHAR(20) NOT NULL
        )');
        // num : numéro attribué au moment du jet et jamais réutilisé, même après une suppression.
        $this->db->exec('CREATE TABLE IF NOT EXISTS bottles (
            id VARCHAR(64) PRIMARY KEY,
            user_id VARCHAR(32) NOT NULL,
            num INT NULL,
            title VARCHAR(120) NOT NULL,
            body TEXT NOT NULL,
            preview VARCHAR(280) NOT NULL,
            shown VARCHAR(40) NOT NULL,
            recipient VARCHAR(60) NOT NULL,
            lat DOUBLE PRECISION NULL,
            lon DOUBLE PRECISION NULL,
            secret VARCHAR(64) NULL UNIQUE,
            created_at VARCHAR(20) NOT NULL,
            updated_at VARCHAR(20) NOT NULL,
            thrown_at VARCHAR(20) NULL,
            arrives_at VARCHAR(20) NULL,
            opened_at VARCHAR(20) NULL,
            expires_at VARCHAR(20) NULL,
            once INT NOT NULL,
            hints TEXT NOT NULL,
            after_id VARCHAR(64) NULL,
            contents VARCHAR(80) NOT NULL,
            visibility VARCHAR(10) NOT NULL,
            place VARCHAR(10) NOT NULL,
            found INT NOT NULL,
            suspended INT NOT NULL,
            UNIQUE (user_id, num)
        )');
        // Une découverte : token_hash la rattache à l'appareil, user_id au compte. Le lieu reste si la bouteille est supprimée ensuite.
        $this->db->exec('CREATE TABLE IF NOT EXISTS finds (
            id VARCHAR(32) PRIMARY KEY,
            token_hash VARCHAR(64) NOT NULL UNIQUE,
            bottle_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(32) NULL,
            name VARCHAR(60) NOT NULL,
            note VARCHAR(280) NOT NULL,
            lat DOUBLE PRECISION NOT NULL,
            lon DOUBLE PRECISION NOT NULL,
            found_at VARCHAR(20) NOT NULL
        )');
        // Photo, voix ou vidéo : dans la bouteille, ou jointe à un mot du carnet (find_id). Lisible une fois reçue en entier et contrôlée.
        $this->db->exec('CREATE TABLE IF NOT EXISTS media (
            id VARCHAR(64) PRIMARY KEY,
            bottle_id VARCHAR(64) NOT NULL,
            find_id VARCHAR(32) NULL,
            user_id VARCHAR(32) NOT NULL,
            kind VARCHAR(5) NOT NULL,
            mime VARCHAR(20) NOT NULL,
            size INT NOT NULL,
            received INT NOT NULL,
            ready INT NOT NULL,
            rank_no INT NOT NULL
        )');
        $this->db->exec('CREATE TABLE IF NOT EXISTS reports (
            id VARCHAR(32) PRIMARY KEY,
            bottle_id VARCHAR(64) NOT NULL,
            reason VARCHAR(500) NOT NULL,
            created_at VARCHAR(20) NOT NULL
        )');
        $this->db->exec('CREATE TABLE IF NOT EXISTS hits (
            k VARCHAR(80) NOT NULL,
            at_ts INT NOT NULL
        )');
    }

    public function one(string $sql, array $args = []): ?array
    {
        $s = $this->db->prepare($sql);
        $s->execute($args);
        $r = $s->fetch();
        return $r === false ? null : $r;
    }

    public function all(string $sql, array $args = []): array
    {
        $s = $this->db->prepare($sql);
        $s->execute($args);
        return $s->fetchAll();
    }

    /** Renvoie le nombre de lignes touchées. */
    public function run(string $sql, array $args = []): int
    {
        $s = $this->db->prepare($sql);
        $s->execute($args);
        return $s->rowCount();
    }

    public function transaction(callable $fn): mixed
    {
        $this->db->beginTransaction();
        try {
            $r = $fn();
            $this->db->commit();
            return $r;
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    /** Limite d'usage : vrai si $key a été utilisée moins de $max fois pendant les $window dernières secondes. */
    public function allow(string $key, int $max, int $window, int $now): bool
    {
        $this->run('DELETE FROM hits WHERE at_ts < ?', [$now - 86400]);
        $n = (int)$this->one('SELECT COUNT(*) AS n FROM hits WHERE k = ? AND at_ts > ?', [$key, $now - $window])['n'];
        if ($n >= $max) return false;
        $this->run('INSERT INTO hits (k, at_ts) VALUES (?, ?)', [$key, $now]);
        return true;
    }
}
