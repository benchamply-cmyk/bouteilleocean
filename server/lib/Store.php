<?php
declare(strict_types=1);

/** Stockage de Bottle Earth. SQL compatible MySQL (production) et SQLite (tests, développement). */
final class Store
{
    public function __construct(private PDO $db)
    {
        $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        // OVH laisse MySQL en mode tolérant : un texte trop long y serait coupé en silence. Ici, il est refusé.
        if ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') $this->db->exec("SET SESSION sql_mode = CONCAT_WS(',', @@sql_mode, 'STRICT_ALL_TABLES')");
    }

    /** Version de la base attendue par ce code. Chaque évolution ajoute une étape à la fin de migrate(), sans toucher aux précédentes. */
    public const VERSION = 18;

    /**
     * Amène la base à la version du code, sans perdre de ligne. Appelé à chaque demande : une seule lecture quand il n'y a rien à faire.
     * MySQL valide chaque changement de table aussitôt : une étape interrompue doit donc pouvoir être rejouée, et rien ne se lance dans une transaction.
     * Une colonne ajoutée est facultative ou a une valeur par défaut, pour que la version précédente du serveur marche encore.
     */
    public function migrate(): void
    {
        if ($this->version() >= self::VERSION) return;
        $mysql = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
        // Deux demandes simultanées après une mise en ligne : la seconde attend la première.
        if ($mysql && (int)$this->one("SELECT GET_LOCK(CONCAT(DATABASE(), '-evolution'), 30) AS n")['n'] !== 1) throw new RuntimeException('Base occupée par une évolution');
        try {
            $from = $this->version();
            if ($from < 1) $this->tables();
            if ($from < 2) $this->moderation();
            if ($from < 3) $this->regles();
            if ($from < 4) $this->index();
            if ($from < 5) $this->nouvelles();
            if ($from < 6) $this->lieu();
            if ($from < 7) $this->column('users', 'lang', "VARCHAR(2) NOT NULL DEFAULT 'fr'");
            if ($from < 8) $this->trace();
            if ($from < 9) $this->reglages();
            if ($from < 10) $this->appareils();
            if ($from < 11) $this->visible();
            if ($from < 12) $this->personnel();
            if ($from < 13) $this->guidage();
            if ($from < 14) $this->voyage();
            if ($from < 15) $this->telephones();
            if ($from < 16) $this->column('finds', 'far', 'INT NOT NULL DEFAULT 0'); // Ouverte sans être sur place.
            if ($from < 17) $this->trajet();
            if ($from < 18) $this->decisions();
            if ($from < self::VERSION) $this->remember('version', (string)self::VERSION);
        } finally {
            if ($mysql) $this->one("SELECT RELEASE_LOCK(CONCAT(DATABASE(), '-evolution')) AS n");
        }
    }

    /** 0 : base vide, ou créée avant la numérotation. */
    public function version(): int
    {
        try {
            return (int)$this->recall('version');
        } catch (PDOException $e) {
            // Seule l'absence de la table compte comme une version 0 : une panne ne doit pas lancer d'évolution.
            if ($e->getCode() === '42S02' || str_contains($e->getMessage(), 'no such table')) return 0;
            throw $e;
        }
    }

    /** Petite valeur gardée par le serveur, ou null. */
    public function recall(string $k): ?string { return $this->one('SELECT v FROM etat WHERE k = ?', [$k])['v'] ?? null; }

    public function remember(string $k, string $v): void
    {
        if ($this->recall($k) !== null) { $this->run('UPDATE etat SET v = ? WHERE k = ?', [$v, $k]); return; }
        try { $this->run('INSERT INTO etat (k, v) VALUES (?, ?)', [$k, $v]); }
        catch (PDOException) { $this->run('UPDATE etat SET v = ? WHERE k = ?', [$v, $k]); }
    }

    /** Vrai une seule fois par valeur, même si deux demandes arrivent ensemble : sert aux tâches du jour et de la semaine. */
    public function first(string $k, string $v): bool
    {
        if ($this->recall($k) === null) $this->remember($k, '');
        return $this->run('UPDATE etat SET v = ? WHERE k = ? AND v <> ?', [$v, $k, $v]) === 1;
    }

    /** Ajoute une colonne si elle manque. Les noms viennent du code, jamais d'une demande. */
    private function column(string $table, string $name, string $type): void
    {
        $there = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql'
            ? $this->all('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [$table])
            : $this->all("PRAGMA table_info($table)");
        if (!in_array($name, array_column($there, 'name'), true)) $this->db->exec("ALTER TABLE $table ADD COLUMN $name $type");
    }

    /** Étape 2 : modération et blocage. */
    private function moderation(): void
    {
        $this->db->exec('CREATE TABLE IF NOT EXISTS etat (k VARCHAR(40) PRIMARY KEY, v VARCHAR(200) NOT NULL)');
        // held : bouteille avec fichiers, pas encore vérifiée. closed_at : signalement traité.
        $this->column('bottles', 'held', 'INT NOT NULL DEFAULT 0');
        $this->column('finds', 'suspended', 'INT NOT NULL DEFAULT 0');
        $this->column('reports', 'find_id', 'VARCHAR(32) NULL');
        $this->column('reports', 'closed_at', 'VARCHAR(20) NULL');
        // label : ce que la personne qui bloque voyait déjà. Rien de plus n'est révélé.
        $this->db->exec('CREATE TABLE IF NOT EXISTS blocks (
            id VARCHAR(32) PRIMARY KEY,
            user_id VARCHAR(32) NOT NULL,
            blocked_id VARCHAR(32) NOT NULL,
            label VARCHAR(120) NOT NULL,
            created_at VARCHAR(20) NOT NULL,
            UNIQUE (user_id, blocked_id)
        )');
    }

    /** Étape 13 : « Guidez-moi ». Carte des environs gardée avec la bouteille, tracé de la marche, et moment où le lien a été ouvert. */
    private function guidage(): void
    {
        // guide : {"r", "show"}, rayon et contenu de la carte choisis par l'auteur ; NULL : le choix de départ.
        $this->column('bottles', 'guide', 'VARCHAR(200) NULL');
        $this->column('bottles', 'received_at', 'VARCHAR(20) NULL');
        // trail : points [lat, lon] que la personne a choisi de montrer à l'auteur. NULL : aucun.
        $this->column('finds', 'trail', 'MEDIUMTEXT NULL');
        // k : ce qui a servi à dessiner la carte. S'il change, elle se redessine.
        $this->db->exec('CREATE TABLE IF NOT EXISTS plans (bottle_id VARCHAR(64) PRIMARY KEY, k VARCHAR(120) NOT NULL, data MEDIUMTEXT NOT NULL)');
    }

    /** Étape 12 : phrase à découvrir en approchant, papier de la lettre et mouvement de son texte. */
    private function personnel(): void
    {
        // phrase : {"text", "m", "by"} ; NULL : aucune. m : distance où elle commence à se dévoiler, depuis le bord de la zone montrée.
        $this->column('bottles', 'phrase', 'TEXT NULL');
        $this->column('bottles', 'paper', "VARCHAR(10) NOT NULL DEFAULT 'feuille'");
        $this->column('bottles', 'motion', "VARCHAR(10) NOT NULL DEFAULT 'pose'");
    }

    /** Étape 11 : visible ou caché, élément par élément, et bouteille privée à ouvrir sur place. */
    private function visible(): void
    {
        // veil : le message découpé en [caché, longueur], dans l'ordre. NULL : bouteille d'avant ce choix, où preview et shown disent tout.
        $this->column('bottles', 'veil', 'TEXT NULL');
        // files_shown : identifiants des fichiers visibles avant l'ouverture. onsite : bouteille privée qui s'ouvre seulement sur place.
        $this->column('bottles', 'files_shown', 'TEXT NULL');
        $this->column('bottles', 'onsite', 'INT NOT NULL DEFAULT 0');
        // Le nom du lieu et la ville étaient toujours montrés : les bouteilles d'avant le restent. veil est NULL pour elles seules.
        foreach ($this->all("SELECT DISTINCT shown FROM bottles WHERE veil IS NULL AND shown NOT LIKE '%spot%'") as $r) {
            $this->run('UPDATE bottles SET shown = ? WHERE shown = ? AND veil IS NULL', [ltrim($r['shown'] . ',spot,city', ','), $r['shown']]);
        }
    }

    /** Étape 10 : mot de passe facultatif, et appareils connectés. Les connexions d'avant n'ont ni nom ni date de départ. */
    private function appareils(): void
    {
        // password : empreinte seulement. Vide : la personne se connecte par code.
        $this->column('users', 'password', "VARCHAR(255) NOT NULL DEFAULT ''");
        $this->column('sessions', 'device', "VARCHAR(60) NOT NULL DEFAULT ''");
        $this->column('sessions', 'created_at', 'VARCHAR(20) NULL');
        $this->column('sessions', 'seen_at', 'VARCHAR(20) NULL');
    }

    /** Étape 15 : appareils à prévenir par une notification immédiate. Un par connexion : se déconnecter l'efface. */
    private function telephones(): void
    {
        $this->db->exec('CREATE TABLE IF NOT EXISTS phones (
            session VARCHAR(64) PRIMARY KEY,
            user_id VARCHAR(32) NOT NULL,
            device VARCHAR(200) NOT NULL
        )');
        // Le jeton signé pour Apple fait environ 200 signes.
        if ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') $this->db->exec('ALTER TABLE etat MODIFY v VARCHAR(400) NOT NULL');
    }

    /** Étape 14 : une bouteille peut voyager, si son auteur le permet. origin_id : la bouteille que celle-ci prolonge. */
    private function voyage(): void
    {
        $this->column('bottles', 'relay', 'INT NOT NULL DEFAULT 0');
        $this->column('bottles', 'origin_id', 'VARCHAR(64) NULL');
        // Rejouée après une coupure, cette étape trouve l'index déjà là.
        try { $this->db->exec('CREATE INDEX bottles_origin ON bottles (origin_id)'); } catch (PDOException) { }
    }

    /** Étape 9 : présence sur Google (recherche et Google Earth) et distance d'ouverture, choisies pour chaque bouteille. Celles d'avant gardent leurs 50 m. */
    private function reglages(): void
    {
        $this->column('bottles', 'google', 'INT NOT NULL DEFAULT 1');
        $this->column('bottles', 'reach', 'INT NOT NULL DEFAULT 50');
    }

    /** Étape 8 : trace d'un bateau, une par compte, privée. */
    private function trace(): void
    {
        // lines_json : tronçons [estimé, [[lat, lon, heure Unix], …]]. secret : lien de partage, créé seulement à la demande. delay_days : jours récents que ce lien ne montre pas.
        $this->db->exec('CREATE TABLE IF NOT EXISTS traces (
            user_id VARCHAR(32) PRIMARY KEY,
            lines_json MEDIUMTEXT NOT NULL,
            updated_at VARCHAR(20) NOT NULL,
            secret VARCHAR(64) NULL UNIQUE,
            delay_days INT NOT NULL DEFAULT 3
        )');
    }

    /** Étape 18 : trace des décisions de la modération. by_id : qui a décidé. author_id et label s'effacent avec le compte de l'auteur. */
    private function decisions(): void
    {
        $this->db->exec('CREATE TABLE IF NOT EXISTS decisions (
            id VARCHAR(32) PRIMARY KEY,
            at VARCHAR(20) NOT NULL,
            by_id VARCHAR(32) NOT NULL,
            action VARCHAR(12) NOT NULL,
            item VARCHAR(12) NOT NULL,
            label VARCHAR(140) NOT NULL,
            author_id VARCHAR(32) NULL,
            motif VARCHAR(10) NOT NULL
        )');
    }

    /** Étape 17 : points du trajet notés par l'app, à part de la trace envoyée d'un bloc par une autre app. `at` : heure Unix. */
    private function trajet(): void
    {
        $this->db->exec('CREATE TABLE IF NOT EXISTS trace_points (
            user_id VARCHAR(32) NOT NULL,
            at INT NOT NULL,
            lat DOUBLE PRECISION NOT NULL,
            lon DOUBLE PRECISION NOT NULL,
            PRIMARY KEY (user_id, at)
        )');
    }

    /** Étape 6 : fiche du lieu. */
    private function lieu(): void
    {
        // spot : nom du lieu. cover : photo du lieu, visible sans ouvrir la bouteille quand la position est exacte.
        $this->column('bottles', 'spot', "VARCHAR(80) NOT NULL DEFAULT ''");
        $this->column('bottles', 'city', "VARCHAR(80) NOT NULL DEFAULT ''");
        $this->column('media', 'cover', 'INT NOT NULL DEFAULT 0');
    }

    /** Étape 5 : e-mails de nouvelles à l'auteur. */
    private function nouvelles(): void
    {
        // mail_news : l'auteur a demandé ces e-mails. news : première nouvelle pas encore envoyée. news_at : dernier e-mail sur cette bouteille.
        $this->column('users', 'mail_news', 'INT NOT NULL DEFAULT 0');
        $this->column('bottles', 'news', 'VARCHAR(20) NULL');
        $this->column('bottles', 'news_at', 'VARCHAR(20) NULL');
    }

    /** Étape 4 : recherches rapides quand les bouteilles sont nombreuses. */
    private function index(): void
    {
        $mysql = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
        foreach (['bottles' => ['visibility, thrown_at', 'after_id', 'expires_at'], 'finds' => ['bottle_id', 'user_id'], 'media' => ['bottle_id', 'user_id', 'find_id'], 'reports' => ['bottle_id', 'find_id'], 'blocks' => ['blocked_id'], 'sessions' => ['user_id'], 'hits' => ['k, at_ts']] as $table => $list) {
            foreach ($list as $columns) {
                $name = "i_{$table}_" . str_replace(', ', '_', $columns);
                $there = $mysql && $this->one('SELECT 1 AS n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1', [$table, $name]) !== null;
                if (!$there) $this->db->exec('CREATE INDEX ' . ($mysql ? '' : 'IF NOT EXISTS ') . "$name ON $table ($columns)");
            }
        }
    }

    /** Étape 3 : conditions, motifs et durées de conservation. */
    private function regles(): void
    {
        // terms : version des conditions acceptée. seen_at : dernier passage, au jour près. warned_at : e-mail envoyé avant l'effacement d'un compte inutilisé.
        $this->column('users', 'terms', "VARCHAR(10) NOT NULL DEFAULT ''");
        $this->column('users', 'seen_at', 'VARCHAR(20) NULL');
        $this->column('users', 'warned_at', 'VARCHAR(20) NULL');
        // reviewed_at : gardée par la modération, donc plus jamais retirée sans décision. motif : raison du retrait.
        $this->column('bottles', 'reviewed_at', 'VARCHAR(20) NULL');
        $this->column('bottles', 'motif', "VARCHAR(10) NOT NULL DEFAULT ''");
        // user_id : compte à prévenir de la décision. who : découverte de la personne qui signale, pour compter chacun une fois.
        $this->column('reports', 'kind', "VARCHAR(10) NOT NULL DEFAULT ''");
        $this->column('reports', 'user_id', 'VARCHAR(32) NULL');
        $this->column('reports', 'who', 'VARCHAR(32) NULL');
    }

    /** Étape 1 : la base de décembre 2026. Ne plus modifier. */
    private function tables(): void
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
