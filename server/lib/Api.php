<?php
declare(strict_types=1);

require_once __DIR__ . '/Store.php';
require_once __DIR__ . '/Boite.php';
require_once __DIR__ . '/Media.php';
require_once __DIR__ . '/Filtre.php';
require_once __DIR__ . '/Page.php';
require_once __DIR__ . '/Souvenir.php';
require_once __DIR__ . '/Carnet.php';
require_once __DIR__ . '/Lieux.php';
require_once __DIR__ . '/Voyage.php';

final class ApiError extends RuntimeException
{
    public function __construct(public int $status, public string $error, string $message)
    {
        parent::__construct($message);
    }
}

/**
 * Routeur minimal, sans framework. handle() renvoie [code HTTP, corps JSON].
 * Une bouteille est un brouillon modifiable, puis elle est jetée : son texte est alors définitif.
 * Privée, elle se lit avec un lien secret, de partout ou seulement sur place. Publique, elle est sur la carte avec l'aperçu choisi par l'auteur,
 * et le reste ne quitte le serveur que pour une personne qui se trouve sur place.
 */
final class Api
{
    /** Une demi-heure : certaines messageries retardent le premier e-mail d'un expéditeur inconnu. */
    private const CODE_TTL = 1800;
    private const CODE_TRIES = 5;
    /** Durée d'une connexion inutilisée. Chaque jour d'usage la fait repartir pour autant. */
    private const SESSION_TTL = 180 * 86400;
    /** Mot de passe : longueur, et temps après une connexion pendant lequel on peut en choisir un nouveau sans donner l'ancien. */
    private const PASSWORD_MIN = 10;
    private const FRESH = 900;
    /**
     * À la place de l'empreinte du mot de passe : compte créé sans code ni mot de passe, que son adresse ou son numéro suffit à ouvrir. Un mot de passe choisi la remplace.
     * Suivent les appareils de confiance (« simple:empreinte:empreinte ») : celui qui a créé le compte, et ceux qui ont prouvé l'adresse par un code.
     */
    private const SIMPLE = 'simple';
    /** Cookie du site : il porte la même clé que l'en-tête Authorization de l'app, hors de portée des scripts de la page. */
    public const COOKIE = 'bo_session';
    /** Dates d'ouverture et de fin : dix ans au plus. */
    private const MAX_WAIT = 3660 * 86400;
    private const VISIBILITY = ['privee', 'publique'];
    /** Précision publiée, choisie par l'auteur : nombre de décimales (4 = le point exact, 2 = environ 1 km, 1 = environ 11 km). */
    /** Éléments que l'auteur peut laisser voir avant l'ouverture. Absent de la liste : caché. cover : la photo du lieu. spot, city : son nom et sa ville. */
    private const SHOWN = ['title', 'from', 'body', 'cover', 'spot', 'city'];
    /** Morceaux visibles ou cachés d'un message, et longueur de l'aperçu gardé pour les apps 12 et précédentes. */
    private const PARTS = 400;
    private const PREVIEW = 280;
    /** Papiers de la lettre et mouvements de son texte, les mêmes que core/papier.ts. Le premier est celui de départ. */
    private const PAPERS = ['feuille', 'affiche', 'main', 'nuit'], MOTIONS = ['pose', 'mots', 'maree'];
    /** Distances d'ouverture en mètres, les mêmes que dans core/reglages.ts. 50 : bouteilles d'avant ce choix, et apps qui ne l'envoient pas. */
    /** 0 : de partout, pour une publique que chacun peut ouvrir. */
    private const REACH = [50, 100, 1000, 10_000, 0];
    /** Part de l'imprécision du GPS acceptée en plus. */
    private const MAX_ACCURACY = 50;
    /** Version des conditions d'utilisation, la même que dans core/textes.ts. */
    public const TERMS = '2026-12-24';
    /** Motifs de signalement, les mêmes que dans core/textes.ts. */
    public const MOTIFS = ['illegal' => 'Contenu illégal, haineux, violent ou sexuel', 'personne' => 'Vie privée ou harcèlement d\'une personne', 'danger' => 'Lieu dangereux, interdit ou privé', 'pub' => 'Publicité ou arnaque', 'autre' => 'Autre raison'];
    private const MOTIFS_EN = ['illegal' => 'Illegal, hateful, violent or sexual content', 'personne' => 'Privacy or harassment of a person', 'danger' => 'Dangerous, forbidden or private place', 'pub' => 'Advertising or scam', 'autre' => 'Other reason'];
    /** Motifs d'une décision : ceux d'un signalement, et un de plus, réservé à la modération. */
    private const DECISIONS = self::MOTIFS + ['config' => 'Bouteille mal configurée ou jetée pour un essai'];
    private const DECISIONS_EN = self::MOTIFS_EN + ['config' => 'Bottle set up incorrectly or thrown as a test'];
    private const GRAVES = ['illegal', 'personne', 'danger'];
    /** Sans motif grave, nombre de personnes venues sur place qui doivent signaler avant un retrait. */
    private const ENOUGH = 3;
    /** Durées de conservation, en jours. */
    private const KEEP_ENDED = 365;
    private const KEEP_REPORTS = 365;
    private const KEEP_IDLE = 1095;
    private const WARN_BEFORE = 30;
    /** Limites par compte : bouteilles jetées en 24 heures, brouillons gardés, et place des fichiers. */
    private const THROWS_A_DAY = 30;
    private const DRAFTS = 100;
    private const ROOM = 200_000_000;
    /** Deux découvertes d'un même compte : au-delà de cette distance, aller plus vite qu'un avion de ligne n'est pas possible. */
    private const FAR_KM = 100;
    private const MAX_KMH = 1000;
    /** Trace d'un bateau : taille de l'envoi, points gardés, et jours récents qu'un lien peut cacher. */
    /** Points de « toutes les bouteilles depuis le début », les plus récents. */
    private const SINCE_MAX = 50_000;
    private const TRACE_BYTES = 500_000;
    private const TRACE_POINTS = 10_000;
    private const TRACE_DELAYS = [0, 3];
    /** Jours de retard du voyage public. */
    private const TRIP_DELAY = 3;
    /** Points notés par l'app : par envoi, puis en tout. Au-delà de TRACE_GAP secondes entre deux, le chemin est estimé. */
    private const PAS = 500;
    private const PAS_MAX = 20_000;
    private const TRACE_GAP = 7200;
    /** Carte des environs d'une bouteille privée à trouver, la même que dans core/plan.ts : rayons en mètres, et ce qu'elle montre en plus de l'eau. */
    private const GUIDE_R = [500, 1000, 2000];
    private const GUIDE_SHOW = ['chemins', 'batiments', 'noms'];
    /** Points d'un tracé montré à l'auteur. */
    private const TRAIL_POINTS = 2000;
    /** Bouteilles données d'un coup : les plus récentes. */
    private const MAP_MAX = 5000;
    /** Itinéraires par jour, tous comptes ensemble : 31 jours restent sous les 10 000 calculs gratuits de Google par mois. */
    private const ROUTES_A_DAY = 300;
    /** Copies par e-mail et par jour : par personne qui demande, par adresse qui reçoit, et en tout. */
    private const COPIES_ASKED = 15;
    private const COPIES_RECEIVED = 10;
    private const COPIES_A_DAY = 300;
    /** Bouteilles d'un carnet, les plus récentes d'abord gardées : il se compose avant que le relais ne coupe la réponse. */
    private const BOOK_MAX = 300;
    /** Recherches d'adresse par jour, tous comptes ensemble : Photon est gratuit, tant que l'usage reste raisonnable. */
    private const PLACES_A_DAY = 3000;
    private const PLACE = ['exacte' => 4, 'quartier' => 2, 'region' => 1];
    /** Rayon en mètres de la zone dessinée sur la carte pour chaque précision, le même que sur le site et dans l'app. */
    private const ZONE = ['exacte' => 0, 'quartier' => 800, 'region' => 8000];

    /** Code d'invitation : lettres et chiffres qui ne se confondent pas à la lecture. Limite de comptes par code, si un lien venait à circuler. */
    private const INVITE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    private const INVITE_MAX = 100;
    /** Lien d'une bouteille privée : signes de son code, et réponses gardées par bouteille. */
    private const LINK_ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
    private const ANSWERS = 20;
    /** Notifications immédiates par jour et par compte. */
    private const RINGS_A_DAY = 30;
    /** Étapes d'avant montrées dans une bouteille qui voyage. */
    private const LEGS = 20;

    /** Empreinte d'un mot de passe que personne n'a : même durée de calcul quand le compte n'existe pas. */
    private const NOBODY = '$2y$12$S9BMhdSULc6b.TfbtFewDOfDZNget8JyuBzzVQKS4NJbism.UcZuS';

    /** @var array{string, array, string[], string[]}[] notifications à envoyer une fois la réponse partie */
    private array $rings = [];

    /** Cookie à poser avec la réponse : une clé, '' pour l'effacer, null pour ne rien changer. */
    public ?string $cookie = null;

    /**
     * @param Closure(string $to, string $subject, string $body, ?array $file): bool $mail fichier joint : nom, type et contenu
     * @param Closure(): int $clock heure Unix (remplacée dans les tests)
     * @param string[] $betaEmails adresses admises pendant la bêta ; liste vide = inscription ouverte
     * @param string[] $adminEmails comptes qui ont accès à la modération
     * @param ?Closure(array $from, array $to, bool $walk): ?array $itinerary itinéraire (Trajet::find) ; absent sans clé Google
     * @param ?Closure(string $device, string $title, string $text, array $data, string $group): ?bool $push notification immédiate (Push::send) ; absent sans clé Apple
     * @param ?Closure(float $lat, float $lon, float $r, array $show): array $plan carte des environs (Plan::draw)
     * @param array{email?: string, code?: string} $review compte de l'examinateur d'Apple, qui ne reçoit pas nos e-mails : code fixe à 6 chiffres
     */
    public function __construct(
        private Store $store,
        private string $key,
        private Closure $mail,
        private Closure $clock,
        private Media $media,
        private array $betaEmails = [],
        private string $contact = '',
        private string $site = 'https://bottle-earth.com',
        private string $googleMapsKey = '',
        private array $adminEmails = [],
        private array $review = [],
        private string $appleTeam = '',
        private ?Closure $itinerary = null,
        private Lieux $places = new Lieux(),
        private ?Closure $push = null,
        private ?Closure $plan = null,
        private Voyage $trip = new Voyage(),
    ) {
        if (strlen($key) < 32) throw new InvalidArgumentException('Clé du serveur trop courte');
    }

    public function handle(string $method, string $path, array $headers, string $body, string $ip = ''): array
    {
        $this->cookie = null;
        try {
            return [200, $this->route($method, '/' . trim((string)parse_url($path, PHP_URL_PATH), '/'), $headers, $body, $ip)];
        } catch (ApiError $e) {
            if (str_starts_with($path, '/bouteille/')) return [$e->status, self::page(Page::missing($e->getMessage()))];
            return [$e->status, ['error' => $e->error, 'message' => $e->getMessage()]];
        }
    }

    private function route(string $method, string $path, array $headers, string $body, string $ip): array
    {
        if ($method === 'GET' && $path === '/health') return ['ok' => true, 'service' => 'bouteille-ocean', 'base' => $this->store->version(), 'mail' => $this->mailWorks(), 'signed' => Boite::works($this->store)];
        // La clé Google Maps est publique par nature : elle est limitée au domaine dans la console Google.
        if ($method === 'GET' && $path === '/config') return ['contact' => $this->contact, 'google_maps_key' => $this->googleMapsKey, 'beta' => $this->betaEmails !== [], 'route' => $this->itinerary !== null, 'voyage' => $this->tripSetting() !== null];
        // Dit à iOS que les liens du site s'ouvrent dans l'app. L'identifiant d'équipe est lisible dans toute app publiée.
        if ($method === 'GET' && $path === '/apple-app-site-association') {
            if ($this->appleTeam === '') throw new ApiError(404, 'introuvable', 'Adresse inconnue.');
            return ['applinks' => ['details' => [['appIDs' => ["{$this->appleTeam}.com.bouteilleocean.app"], 'components' => [['/' => '/b/*'], ['/' => '/carte/*']]]]],
                // Le mot de passe enregistré sur le site se propose aussi dans l'app, et l'inverse.
                'webcredentials' => ['apps' => ["{$this->appleTeam}.com.bouteilleocean.app"]]];
        }
        if ($method === 'PUT' && preg_match('#^/media/([A-Za-z0-9-]{8,64})/([a-f0-9]{32})/(\d{1,9})$#', $path, $m)) return $this->receive($m[1], $m[2], (int)$m[3], $body);
        if ($method === 'GET' && preg_match('#^/media/([A-Za-z0-9-]{8,64})/(\d{10})-([a-f0-9]{32})$#', $path, $m)) return $this->serve($m[1], (int)$m[2], $m[3], (string)($headers['range'] ?? ''));
        if ($method === 'GET' && preg_match('#^/carte/([A-Za-z0-9-]{8,64})/photo$#', $path, $m)) return $this->servePlacePhoto($m[1], (string)($headers['range'] ?? ''));
        $in = [];
        if ($body !== '') {
            if (strlen($body) > ($method === 'PUT' && $path === '/trace' ? self::TRACE_BYTES : 100_000)) throw new ApiError(413, 'trop_gros', 'Message trop long.');
            $in = json_decode($body, true);
            if (!is_array($in)) throw new ApiError(400, 'illisible', 'Requête illisible.');
        }
        if ($method === 'GET' && $path === '/carte/depuis') return $this->sinceStart();
        if ($method === 'GET' && $path === '/carte') return $this->map($this->userOrNull($headers));
        if (preg_match('#^/carte/([A-Za-z0-9-]{8,64})/(open|hints|note|media|report|route|relay)$#', $path, $m) && $method === 'POST') {
            return match ($m[2]) {
                'relay' => $this->relay($this->user($headers), $m[1], $in),
                'open' => $this->openOnSite($this->onMap($m[1], $user = $this->userOrNull($headers)), $in, $ip, $user),
                'hints' => $this->hintsNear($this->onMap($m[1], $user = $this->userOrNull($headers)), $in, $ip, $user),
                'route' => $this->routeTo($m[1], $in, $ip, $this->userOrNull($headers)),
                'note' => $this->signLog($m[1], $in),
                'media' => $this->announceForLog($m[1], $in),
                'report' => $this->reportPublic($m[1], $in, $ip, $this->userOrNull($headers)),
            };
        }
        // Pages pour les moteurs de recherche, relayées à la racine du site.
        if ($method === 'GET' && $path === '/sitemap.xml') return ['__type' => 'application/xml; charset=utf-8', '__raw' => Page::sitemap($this->publicBottles(google: true), $this->site)];
        if ($method === 'GET' && preg_match('#^/bouteille/([A-Za-z0-9-]{8,64})$#', $path, $m)) return $this->publicPage($m[1]);
        if ($method === 'GET' && $path === '/carte.kml') return self::kml($this->placemarks());
        if ($method === 'GET' && $path === '/google-earth.kml') return self::kml($this->networkLink());
        if ($method === 'POST' && $path === '/lieux') return $this->places($in, $ip);
        if ($method === 'POST' && $path === '/auth/code') return $this->sendCode($in, $ip);
        if ($method === 'POST' && $path === '/auth/simple') return $this->enterSimply($in, $ip, $headers);
        if ($method === 'POST' && $path === '/auth/verify') return $this->verifyCode($in, $ip, $headers);
        if ($method === 'POST' && $path === '/auth/password') return $this->usePassword($in, $ip, $headers);
        // Le site demande s'il est connecté : le navigateur garde le cookie plus longtemps que la mémoire de la page.
        if ($method === 'GET' && $path === '/auth/session') return ['member' => $this->userOrNull($headers) !== null];
        if (preg_match('#^/b/([A-Za-z0-9_-]{12,120})(/fiche|/open|/hints|/report|/note|/media|/plan|/trail)?$#', $path, $m)) {
            if ($method === 'GET' && !isset($m[2])) return $this->read($m[1]);
            // Les apps 12 et précédentes ne lisent que la première adresse : elles ne savent pas ouvrir une bouteille privée sur place.
            if ($method === 'GET' && $m[2] === '/fiche') return $this->read($m[1], true, $this->userOrNull($headers));
            if ($method === 'GET' && $m[2] === '/plan') return ['plan' => $this->planOf($this->toOpen($m[1]))];
            if ($method === 'POST' && isset($m[2]) && !in_array($m[2], ['/fiche', '/plan'], true)) return match ($m[2]) {
                '/open' => $this->openOnSite($this->toOpen($m[1]), $in, $ip, $this->userOrNull($headers)),
                '/hints' => $this->hintsNear($this->toOpen($m[1]), $in, $ip, $this->userOrNull($headers)),
                '/trail' => $this->saveTrail($this->toOpen($m[1]), $in, $this->userOrNull($headers)),
                '/report' => $this->report($m[1], $in, $ip, $this->userOrNull($headers)),
                '/note' => $this->answer($m[1], $in, $ip),
                '/media' => $this->announceForAnswer($m[1], $in, $ip),
            };
        }

        if ($method === 'POST' && $path === '/recueil/couvertures') return $this->covers($in, $this->userOrNull($headers));
        if ($method === 'POST' && $path === '/copie') return $this->sendCopy($in, $ip, $this->userOrNull($headers));
        if ($method === 'GET' && preg_match('#^/trace/([A-Za-z0-9_-]{32})$#', $path, $m)) return $this->sharedTrace($m[1]);

        if ($method === 'GET' && $path === '/voyage') return ['voyage' => $this->voyage()];
        if ($method === 'GET' && preg_match('#^/voyage/relief/(\d{1,2})/(\d{1,5})/(\d{1,5})$#', $path, $m)) return $this->relief((int)$m[1], (int)$m[2], (int)$m[3]);

        $user = $this->user($headers);
        if ($method === 'POST' && $path === '/auth/cookie') {
            $this->cookie = $this->token($headers);
            $this->store->run("UPDATE sessions SET device = ? WHERE token_hash = ? AND device = ''", [self::device($in), $user['session']]);
            return ['ok' => true];
        }
        if ($method === 'PUT' && $path === '/me/password') return $this->setPassword($user, $in);
        if ($path === '/me/sessions' || str_starts_with($path, '/me/sessions/')) return $this->devices($user, $method, substr($path, strlen('/me/sessions')));
        if ($path === '/trace') {
            if ($method === 'GET') return ['trace' => $this->myTrace($user)];
            if ($method === 'PUT') return $this->saveTrace($user, $in);
            if ($method === 'DELETE') {
                $this->store->run('DELETE FROM trace_points WHERE user_id = ?', [$user['id']]);
                $this->store->run('DELETE FROM traces WHERE user_id = ?', [$user['id']]);
                return ['ok' => true];
            }
        }
        if ($method === 'POST' && $path === '/trace/points') return $this->addPoints($user, $in);
        if ($path === '/trace/partage') {
            if ($method === 'POST') return $this->shareTrace($user, $in);
            if ($method === 'DELETE') {
                $this->store->run('UPDATE traces SET secret = NULL WHERE user_id = ?', [$user['id']]);
                return ['ok' => true];
            }
        }
        if ($path === '/me') {
            if ($method === 'GET') return ['email' => $user['email'], 'name' => $user['name'], 'moderator' => $this->isAdmin($user), 'terms' => $user['terms'] === self::TERMS, 'mail_news' => (bool)$user['mail_news'], 'password' => self::hasPassword($user), 'simple' => self::isSimple($user), 'proof' => $this->trusted($user) ? '' : (self::isPhone($user['email']) ? 'appareil' : 'code'), 'install' => $this->betaEmails === [] ? '' : (string)$this->store->recall('testflight')];
            if ($method === 'PATCH') return is_bool($in['mail_news'] ?? null) ? $this->wantNews($user, $in['mail_news']) : $this->rename($user, $in);
            if ($method === 'DELETE') {
                $this->mustTrust($user);
                return $this->deleteAccount($user);
            }
        }
        if ($path === '/me/phone') {
            if ($method === 'PUT') return $this->keepPhone($user, $in);
            if ($method === 'DELETE') {
                $this->store->run('DELETE FROM phones WHERE session = ?', [$user['session']]);
                return ['ok' => true];
            }
        }
        if ($method === 'POST' && $path === '/me/terms') {
            if (self::text($in, 'terms', 10) !== self::TERMS) throw new ApiError(409, 'conditions', 'Les conditions ont changé. Recharge la page, ou mets l\'app à jour.');
            $this->store->run('UPDATE users SET terms = ? WHERE id = ?', [self::TERMS, $user['id']]);
            return ['ok' => true];
        }
        if ($path === '/moderation' || str_starts_with($path, '/moderation/')) return $this->moderate($user, $method, $path, $in);
        if ($method === 'GET' && $path === '/blocks') return ['blocks' => $this->store->all('SELECT id, label, created_at FROM blocks WHERE user_id = ? ORDER BY created_at DESC, id', [$user['id']])];
        if ($method === 'POST' && $path === '/blocks') return $this->block($user, $in);
        if ($method === 'DELETE' && preg_match('#^/blocks/([a-f0-9]{32})$#', $path, $m)) {
            $this->store->run('DELETE FROM blocks WHERE id = ? AND user_id = ?', [$m[1], $user['id']]);
            return ['ok' => true];
        }
        if ($method === 'GET' && $path === '/me/export') return $this->export($user);
        if ($path === '/me/finds') {
            if ($method === 'GET') return ['finds' => $this->myFinds($user)];
            if ($method === 'POST') return $this->claimFinds($user, $in);
        }
        if (preg_match('#^/bottles/([A-Za-z0-9-]{8,64})/log(?:/([a-f0-9]{32})(/report)?)?$#', $path, $m)) {
            $b = $this->own($user, $m[1]);
            if ($method === 'GET' && !isset($m[2])) {
                $photos = array_column($this->store->all('SELECT id, find_id FROM media WHERE bottle_id = ? AND find_id IS NOT NULL AND ready = 1', [$b['id']]), 'id', 'find_id');
                // Un mot signalé, ou d'une personne bloquée, n'est plus montré.
                $rows = $this->store->all('SELECT id, name, note, found_at, CASE WHEN user_id IS NULL OR user_id = ? THEN 0 ELSE 1 END AS account FROM finds WHERE bottle_id = ? AND suspended = 0
                    AND (user_id IS NULL OR user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?)) ORDER BY found_at DESC, id LIMIT 500', [$user['id'], $b['id'], $user['id']]);
                // Bouteille privée : une réponse commencée puis laissée n'est pas une découverte à montrer.
                if ($b['visibility'] === 'privee' && !$b['onsite']) $rows = array_values(array_filter($rows, fn(array $r): bool => $r['name'] . $r['note'] !== ''));
                return ['log' => array_map(fn(array $r): array => ['account' => (bool)$r['account']] + $r + ['photo' => isset($photos[$r['id']]) ? $this->url($photos[$r['id']]) : null], $rows)];
            }
            // L'auteur retire un mot de son carnet ; la découverte, elle, reste comptée.
            if ($method === 'DELETE' && isset($m[2]) && !isset($m[3])) {
                if ($this->store->one('SELECT id FROM finds WHERE id = ? AND bottle_id = ? AND suspended = 0', [$m[2], $b['id']]) !== null) $this->eraseNote($m[2]);
                return ['ok' => true];
            }
            if ($method === 'POST' && isset($m[3])) {
                $f = $this->store->one('SELECT id FROM finds WHERE id = ? AND bottle_id = ? AND suspended = 0', [$m[2], $b['id']]) ?? throw new ApiError(404, 'introuvable', "Ce mot n'est plus dans ta bouteille.");
                return $this->saveReport($b, $in, $ip, $user, null, true, $f['id']);
            }
        }
        if ($method === 'POST' && $path === '/logout') {
            $this->store->run('DELETE FROM phones WHERE session = ?', [$user['session']]);
            $this->store->run('DELETE FROM sessions WHERE token_hash = ?', [$user['session']]);
            $this->cookie = '';
            return ['ok' => true];
        }
        if ($method === 'GET' && $path === '/bottles') {
            $rows = $this->store->all('SELECT * FROM bottles WHERE user_id = ? ORDER BY created_at DESC, id', [$user['id']]);
            $files = [];
            $words = array_column($this->store->all("SELECT f.bottle_id, COUNT(*) AS n FROM finds f JOIN bottles b ON b.id = f.bottle_id WHERE b.user_id = ? AND f.suspended = 0 AND (f.note <> '' OR f.name <> '') GROUP BY f.bottle_id", [$user['id']]), 'n', 'bottle_id');
            foreach ($this->store->all('SELECT id, bottle_id, kind, mime, cover FROM media WHERE user_id = ? AND find_id IS NULL AND ready = 1 ORDER BY rank_no, id', [$user['id']]) as $f) $files[$f['bottle_id']][$f['cover'] ? 'cover' : 'files'][] = $this->file($f);
            $trips = [];
            foreach ($this->store->all(self::ON_MAP . ' AND b.after_id IS NULL AND b.origin_id IN (SELECT id FROM bottles WHERE user_id = ?) ORDER BY b.thrown_at, b.id', [self::iso(($this->clock)()), $user['id']]) as $t) $trips[$t['origin_id']][] = $t['id'];
            return ['bottles' => array_map(fn(array $b): array => $this->mine($b) + ['trips' => $trips[$b['id']] ?? [], 'files' => $files[$b['id']]['files'] ?? [], 'cover' => $files[$b['id']]['cover'][0] ?? null, 'words' => (int)($words[$b['id']] ?? 0)], $rows)];
        }
        if (preg_match('#^/bottles/([A-Za-z0-9-]{8,64})/media(?:/([A-Za-z0-9-]{8,64}))?$#', $path, $m)) {
            $b = $this->own($user, $m[1]);
            if ($b['thrown_at'] !== null) {
                // Après le jet, seule la photo du lieu se change encore : elle n'est pas dans la bouteille.
                $cover = isset($m[2]) ? $this->store->one('SELECT id FROM media WHERE id = ? AND bottle_id = ? AND cover = 1', [$m[2], $b['id']]) !== null : ($in['cover'] ?? false) === true;
                if (!$cover) throw new ApiError(409, 'jetee', 'Cette bouteille est à la mer : son contenu ne change plus.');
                $this->stillMine($b);
            }
            if ($method === 'POST' && !isset($m[2])) return $this->announce($b, $user['id'], $in, null, 5);
            if ($method === 'DELETE' && isset($m[2])) {
                $this->dropMedia('id = ? AND bottle_id = ? AND find_id IS NULL', [$m[2], $b['id']]);
                return ['ok' => true];
            }
        }
        if ($method === 'GET' && preg_match('#^/bottles/([A-Za-z0-9-]{8,64})/trails$#', $path, $m)) return ['trails' => $this->trailsOf($this->own($user, $m[1]))];
        if ($method === 'POST' && preg_match('#^/bottles/([A-Za-z0-9-]{8,64})/again$#', $path, $m)) return $this->throwAgain($user, $m[1], $in);
        if (preg_match('#^/bottles/([A-Za-z0-9-]{8,64})(/throw)?$#', $path, $m)) {
            if ($method === 'PUT' && !isset($m[2])) return $this->saveDraft($user, $m[1], $in);
            if ($method === 'POST' && isset($m[2])) return $this->throwBottle($user, $m[1], $in);
            if ($method === 'PATCH' && !isset($m[2])) return $this->amend($user, $m[1], $in);
            if ($method === 'DELETE' && !isset($m[2])) {
                // Une bouteille signalée reste en place jusqu'à la décision de la modération.
                if ($this->store->one('SELECT id FROM bottles WHERE id = ? AND user_id = ? AND suspended = 0', [$m[1], $user['id']]) !== null) $this->eraseBottle($m[1]);
                return ['ok' => true];
            }
        }
        throw new ApiError(404, 'introuvable', 'Adresse inconnue.');
    }

    // ---------- Compte simple : une adresse ou un numéro suffit, pendant la bêta entre proches ----------

    /**
     * Ouvre ou crée un compte avec une adresse e-mail ou un numéro, sans rien vérifier : choix assumé pour une bêta entre proches.
     * Ne vaut que pour un compte créé ici et sans mot de passe. Sinon « need » dit ce qui manque : password, code ou invitation.
     */
    private function enterSimply(array $in, string $ip, array $headers): array
    {
        $id = $this->ident($in);
        $now = ($this->clock)();
        if (!$this->store->allow('simple-ip:' . $this->hash('ip', $ip), 30, 900, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie dans quelques minutes.');
        // La modération et l'examinateur prouvent toujours leur adresse.
        if (in_array($id, $this->adminEmails, true) || $this->reviewCode($id) !== null) return ['need' => 'code'];
        $user = $this->store->one('SELECT * FROM users WHERE email = ?', [$id]);
        if ($user !== null) {
            if (self::hasPassword($user)) return ['need' => 'password'];
            if (!self::isSimple($user)) return ['need' => 'code'];
            // Revenir sur un appareil de confiance encore connecté le garde de confiance.
            $before = $this->hash('session', $this->token($headers));
            return $this->enter($user, $in, $headers, $this->trusted(['session' => $before] + $user) && $this->store->one('SELECT user_id FROM sessions WHERE token_hash = ? AND user_id = ?', [$before, $user['id']]) !== null);
        }
        // Inscription ouverte à tous : une adresse se prouve de nouveau à la création.
        if ($this->betaEmails === []) {
            if (self::isPhone($id)) throw new ApiError(422, 'email', 'Aucun compte à ce numéro. Donne une adresse e-mail.');
            return ['need' => 'code'];
        }
        if (!in_array($id, $this->betaEmails, true) && !$this->invited(self::text($in, 'invitation', 100))) return ['need' => 'invitation'];
        return ['created' => true] + $this->enter($this->addUser($id, self::SIMPLE), $in, $headers, true);
    }

    private static function isSimple(array $user): bool { return str_starts_with($user['password'], self::SIMPLE); }

    private static function hasPassword(array $user): bool { return $user['password'] !== '' && !self::isSimple($user); }

    /** Vrai pour tout compte protégé. Un compte simple s'ouvre partout, mais seuls ses appareils de confiance peuvent le supprimer ou en fermer l'accès. */
    private function trusted(array $user): bool { return !self::isSimple($user) || in_array(substr($user['session'], 0, 32), array_slice(explode(':', $user['password']), 1), true); }

    /** Connaître l'adresse ou le numéro de quelqu'un ne suffit pas pour lui prendre son compte. */
    private function mustTrust(array $user): void
    {
        if ($this->trusted($user)) return;
        throw new ApiError(403, 'preuve', self::isPhone($user['email'])
            ? 'Fais-le depuis l\'appareil où tu as créé ton compte, ou écris-nous : l\'adresse est dans les mentions légales.'
            : 'Confirme d\'abord ton adresse : reçois un code par e-mail sur la page de connexion.');
    }

    /** Un numéro tient la place de l'adresse dans users.email. Aucun message ne lui est envoyé. */
    private static function isPhone(string $id): bool { return str_starts_with($id, '+'); }

    /** Adresse e-mail en minuscules, ou numéro au format international. Un numéro à dix chiffres qui commence par 0 est français. */
    private function ident(array $in): string
    {
        $s = self::text($in, 'email', 190);
        if (str_contains($s, '@') || !preg_match('/\d{3}/', preg_replace('/\D/', '', $s))) return $this->email($in);
        $n = (string)preg_replace(['/\(0\)/', '/[\s().\/-]|\x{00A0}|\x{202F}/u', '/^00/', '/^0(?=[1-9]\d{8}$)/', '/^\+330/'], ['', '', '+', '+33', '+33'], $s);
        if (!preg_match('/^\+[1-9]\d{7,14}$/D', $n)) throw new ApiError(422, 'telephone', 'Numéro invalide. Hors de France, commence par + et l\'indicatif du pays.');
        return $n;
    }

    private function addUser(string $email, string $password): array
    {
        $user = ['id' => bin2hex(random_bytes(16)), 'email' => $email, 'name' => '', 'blocked' => 0, 'terms' => '', 'password' => $password];
        $this->store->run('INSERT INTO users (id, email, name, next_num, blocked, created_at, password) VALUES (?, ?, ?, 1, 0, ?, ?)', [$user['id'], $email, '', self::iso(($this->clock)()), $password]);
        return $user;
    }

    // ---------- Compte : code à 6 chiffres reçu par e-mail ----------

    private function sendCode(array $in, string $ip): array
    {
        $email = $this->email($in);
        $now = ($this->clock)();
        $slow = new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie dans quelques minutes.');
        if (!$this->store->allow('code-ip:' . $this->hash('ip', $ip), 20, 3600, $now)) throw $slow;
        // Vérifiée avant de compter la demande de cette adresse : une faute de frappe dans l'invitation ne la bloque pas.
        $invited = $this->betaEmails !== [] && $this->invited(self::text($in, 'invitation', 100));
        if (!$this->store->allow('code:' . $this->hash('email', $email), 4, 900, $now)) throw $slow;
        // Même réponse pour une adresse non admise : on ne révèle pas qui participe à la bêta. Un compte déjà créé reste ouvert, même si l'invitation a changé.
        $fixed = $this->reviewCode($email);
        $en = self::lang($in) === 'en';
        if ($fixed === null && $this->betaEmails && !$invited && !in_array($email, [...$this->betaEmails, ...$this->adminEmails], true)
            && $this->store->one('SELECT id FROM users WHERE email = ?', [$email]) === null) {
            // La personne attendrait un code qui ne viendra pas : l'e-mail lui dit pourquoi, à elle seule.
            if (!$this->store->allow('sans-invitation:' . $this->hash('email', $email), 2, 86400, $now)) return ['ok' => true];
            return $this->mailed('sans', $now, $en
                ? ($this->mail)($email, 'Your invitation is missing', "You asked for a sign-in code, but there is no Bottle Earth account for this address yet.\n\nDuring the beta, an account is created with an invitation. Open the invitation link you were sent, then enter this same address. No link? Ask the person inviting you for it.\n\nYou can then sign in on the site and in the app. If you didn't ask for anything, ignore this message.\n")
                : ($this->mail)($email, 'Il manque ton invitation', "Tu as demandé un code de connexion, mais aucun compte Bottle Earth n'existe encore à cette adresse.\n\nPendant la bêta, un compte se crée avec une invitation. Ouvre le lien d'invitation que tu as reçu, puis donne cette même adresse. Pas de lien ? Demande-le à la personne qui t'invite.\n\nTu pourras ensuite te connecter sur le site et dans l'app. Si tu n'as rien demandé, ignore ce message.\n"));
        }
        // Redemandé, le même code repart : le premier e-mail, arrivé en retard, marche encore. Les essais faux restent comptés.
        $row = $this->store->one('SELECT code_hash FROM login_codes WHERE email = ? AND attempts < ? AND expires_at > ?', [$email, self::CODE_TRIES, self::iso($now)]);
        $seed = $row['code_hash'] ?? bin2hex(random_bytes(32));
        if ($row !== null) $this->store->run('UPDATE login_codes SET expires_at = ? WHERE email = ? AND code_hash = ?', [self::iso($now + self::CODE_TTL), $email, $seed]);
        else {
            $this->store->run('DELETE FROM login_codes WHERE email = ?', [$email]);
            $this->store->run('INSERT INTO login_codes (email, code_hash, expires_at, attempts) VALUES (?, ?, ?, 0)', [$email, $seed, self::iso($now + self::CODE_TTL)]);
        }
        if ($fixed !== null) return ['ok' => true];
        $code = $this->codeFrom($email, $seed);
        // Le code est aussi dans l'objet : il se lit dans la notification, sans quitter la page.
        return $this->mailed('code', $now, $en
            ? ($this->mail)($email, "$code is your Bottle Earth code", "Your sign-in code: $code\n\nIt is valid for 30 minutes. If you didn't ask for it, ignore this message.\n")
            : ($this->mail)($email, "$code : ton code Bottle Earth", "Ton code de connexion : $code\n\nIl est valable 30 minutes. Si tu n'as rien demandé, ignore ce message.\n"));
    }

    /** La base garde un tirage au hasard, pas le code : sans la clé du serveur, il ne se retrouve pas. */
    private function codeFrom(string $email, string $seed): string { return str_pad((string)(hexdec(substr($this->hash('code', "$email|$seed"), 0, 12)) % 1000000), 6, '0', STR_PAD_LEFT); }

    /** Suite d'un envoi, compté par jour sans aucune adresse : la modération voit ainsi pourquoi un proche n'a rien reçu. */
    private function mailed(string $kind, int $now, bool $sent): array
    {
        $days = $this->codesAsked($now);
        $day = (int)gmdate('ymd', $now);
        // Codes partis, invitations manquantes, pannes. Court : la base garde 200 caractères.
        $days[$day] ??= [0, 0, 0];
        $days[$day][$sent ? ['code' => 0, 'sans' => 1][$kind] : 2]++;
        $this->store->remember('codes', (string)json_encode($days));
        $this->store->remember('mail', $sent ? '' : self::iso($now));
        if (!$sent) throw new ApiError(502, 'mail', "L'e-mail n'est pas parti. Réessaie.");
        return ['ok' => true];
    }

    /** Demandes de code des sept derniers jours. */
    private function codesAsked(int $now): array
    {
        $days = json_decode((string)$this->store->recall('codes'), true);
        return array_filter(is_array($days) ? $days : [], fn($d) => (int)$d > (int)gmdate('ymd', $now - 7 * 86400), ARRAY_FILTER_USE_KEY);
    }

    // ---------- Invitation : un code partagé qui ouvre la création de compte pendant la bêta ----------

    /** Code en cours et date de création, gardés dans la base : une nouvelle version du site, de l'app ou du serveur n'y change rien. */
    private function invitation(): ?array
    {
        $v = explode('|', (string)$this->store->recall('invitation'));
        return count($v) === 2 ? $v : null;
    }

    /** Comptes créés depuis ce code. */
    private function joined(string $since): int { return (int)$this->store->one('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', [$since])['n']; }

    /** Faux sans code. Un code faux est refusé de la même façon pour toutes les adresses. */
    private function invited(string $code): bool
    {
        $code = preg_replace('/[^A-Z0-9]/', '', strtoupper($code));
        if ($code === '') return false;
        $now = $this->invitation();
        if ($now === null || !hash_equals($now[0], $code)) throw new ApiError(403, 'invitation', 'Ce code d\'invitation n\'est pas valable. Vérifie-le, ou demande le lien à la personne qui t\'invite.');
        if ($this->joined($now[1]) >= self::INVITE_MAX) throw new ApiError(403, 'invitation', 'Ce code d\'invitation a servi trop de fois. Demande le nouveau à la personne qui t\'invite.');
        return true;
    }

    /** Pour la modération : l'invitation à partager. Le premier code se crée seul ; en demander un autre coupe l'ancien, sans toucher aux comptes. */
    private function shareInvitation(bool $renew): array
    {
        // Inscription ouverte à tous : il n'y a plus rien à partager.
        if ($this->betaEmails === []) return ['invitation' => null];
        if ($renew || $this->invitation() === null) {
            $code = '';
            for ($i = 0; $i < 8; $i++) $code .= self::INVITE_ABC[random_int(0, strlen(self::INVITE_ABC) - 1)];
            $this->store->remember('invitation', $code . '|' . self::iso(($this->clock)()));
        }
        [$code, $since] = $this->invitation();
        $code = substr($code, 0, 4) . '-' . substr($code, 4);
        $days = $this->codesAsked(($this->clock)());
        return ['invitation' => ['code' => $code, 'url' => "{$this->site}/invitation/$code", 'accounts' => $this->joined($since), 'max' => self::INVITE_MAX],
            'install' => (string)$this->store->recall('testflight'), 'codes' => array_map(fn($k) => array_sum(array_column($days, $k)), ['code' => 0, 'sans' => 1, 'panne' => 2])];
    }

    /** Lien TestFlight proposé une fois le compte créé : l'invitation reste ainsi le seul lien à envoyer. Vide, il n'est plus proposé. */
    private function setInstall(array $in): array
    {
        $url = self::text($in, 'install', 100);
        if ($url !== '' && !preg_match('#^https://testflight\.apple\.com/join/[A-Za-z0-9]{4,20}$#D', $url)) throw new ApiError(422, 'install', 'Colle le lien public de TestFlight, qui commence par https://testflight.apple.com/join/.');
        $this->store->remember('testflight', $url);
        return $this->shareInvitation(false);
    }

    /** Faux si le dernier code n'est pas parti, dans les deux dernières heures : la surveillance prévient alors. */
    private function mailWorks(): bool { return (string)$this->store->recall('mail') < self::iso(($this->clock)() - 7200); }

    /** Les limites d'essais restent les mêmes que pour un code envoyé. Ce compte n'a jamais accès à la modération. */
    private function reviewCode(string $email): ?string
    {
        $code = (string)($this->review['code'] ?? '');
        return $email === strtolower((string)($this->review['email'] ?? '')) && preg_match('/^\d{6}$/', $code) && !in_array($email, $this->adminEmails, true) ? $code : null;
    }

    private function verifyCode(array $in, string $ip, array $headers): array
    {
        $email = $this->email($in);
        $now = ($this->clock)();
        $bad = new ApiError(401, 'code', 'Code faux ou expiré.');
        if (!$this->store->allow('verif-ip:' . $this->hash('ip', $ip), 60, 3600, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie plus tard.');
        // L'essai est compté avant la comparaison : deux requêtes simultanées ne dépassent pas la limite.
        $n = $this->store->run('UPDATE login_codes SET attempts = attempts + 1 WHERE email = ? AND attempts < ? AND expires_at > ?', [$email, self::CODE_TRIES, self::iso($now)]);
        if ($n !== 1) throw $bad;
        $row = $this->store->one('SELECT code_hash FROM login_codes WHERE email = ?', [$email]);
        $code = preg_replace('/\D/', '', self::text($in, 'code', 20));
        if ($row === null || !hash_equals($this->reviewCode($email) ?? $this->codeFrom($email, $row['code_hash']), $code)) throw $bad;
        // Un code ne sert qu'une fois.
        if ($this->store->run('DELETE FROM login_codes WHERE email = ? AND code_hash = ?', [$email, $row['code_hash']]) !== 1) throw $bad;
        return $this->enter($this->store->one('SELECT * FROM users WHERE email = ?', [$email]) ?? $this->addUser($email, ''), $in, $headers, true);
    }

    /** Ouvre une connexion sur cet appareil. Elle remplace celle qu'il avait déjà sur le même compte. */
    private function enter(array $user, array $in, array $headers, bool $trust = false): array
    {
        $now = ($this->clock)();
        if ($user['blocked']) throw new ApiError(403, 'bloque', 'Ce compte est bloqué.');
        $this->store->run('DELETE FROM sessions WHERE token_hash = ? AND user_id = ?', [$this->hash('session', $this->token($headers)), $user['id']]);
        // Langue des prochains e-mails : celle de l'écran où la personne vient de se connecter.
        $this->store->run('UPDATE users SET lang = ? WHERE id = ?', [self::lang($in), $user['id']]);
        $this->store->run('DELETE FROM sessions WHERE expires_at < ?', [self::iso($now)]);
        $token = self::secret();
        $this->store->run('INSERT INTO sessions (token_hash, user_id, expires_at, device, created_at, seen_at) VALUES (?, ?, ?, ?, ?, ?)',
            [$this->hash('session', $token), $user['id'], self::iso($now + self::SESSION_TTL), self::device($in), self::iso($now), self::iso($now)]);
        if ($trust && self::isSimple($user)) {
            // Les cinq derniers appareils : la base garde 255 caractères.
            $known = array_slice([...array_slice(explode(':', $user['password']), 1), substr($this->hash('session', $token), 0, 32)], -5);
            $this->store->run('UPDATE users SET password = ? WHERE id = ? AND password = ?', [self::SIMPLE . ':' . implode(':', $known), $user['id'], $user['password']]);
        }
        return ['token' => $token, 'email' => $user['email'], 'name' => $user['name'], 'terms' => $user['terms'] === self::TERMS, 'password' => self::hasPassword($user)];
    }

    // ---------- Mot de passe : facultatif, le code par e-mail marche toujours ----------

    /** Même réponse et même durée pour une adresse inconnue, un compte sans mot de passe et un mot de passe faux. */
    private function usePassword(array $in, string $ip, array $headers): array
    {
        $email = $this->ident($in);
        $now = ($this->clock)();
        // Au-delà, seul le mot de passe est refusé un moment : le code par e-mail et les appareils connectés marchent encore.
        if (!$this->store->allow('mdp-ip:' . $this->hash('ip', $ip), 30, 900, $now) || !$this->store->allow('mdp:' . $this->hash('email', $email), 10, 900, $now)) {
            throw new ApiError(429, 'trop_de_demandes', 'Trop d\'essais. Réessaie dans 15 minutes, ou reçois un code par e-mail.');
        }
        $user = $this->store->one('SELECT * FROM users WHERE email = ?', [$email]);
        $known = $user !== null && self::hasPassword($user);
        $ok = password_verify($this->pepper($in['password'] ?? null), $known ? $user['password'] : self::NOBODY);
        if (!$known || !$ok) throw new ApiError(401, 'mot_de_passe', 'E-mail ou mot de passe incorrect.');
        return $this->enter($user, $in, $headers);
    }

    /** Un appareil resté connecté ne suffit pas : il faut l'ancien mot de passe, ou s'être connecté à l'instant. Les autres appareils sont déconnectés quand il change. */
    private function setPassword(array $user, array $in): array
    {
        $now = ($this->clock)();
        $s = $this->store->one('SELECT created_at FROM sessions WHERE token_hash = ?', [$user['session']]);
        $this->mustTrust($user);
        if (!self::isSimple($user) && (string)($s['created_at'] ?? '') < self::iso($now - self::FRESH)) {
            if (!$this->store->allow('mdp:' . $this->hash('email', $user['email']), 10, 900, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop d\'essais. Réessaie dans 15 minutes, ou reçois un code par e-mail.');
            if (!self::hasPassword($user) || !password_verify($this->pepper($in['old'] ?? null), $user['password'])) throw new ApiError(403, 'ancien', 'Mot de passe actuel incorrect.');
        }
        $new = is_string($in['password'] ?? null) ? $in['password'] : '';
        if (!mb_check_encoding($new, 'UTF-8') || mb_strlen($new) < self::PASSWORD_MIN || strlen($new) > 1000) throw new ApiError(422, 'password', 'Choisis un mot de passe d\'au moins 10 caractères.');
        $name = self::isPhone($user['email']) ? substr($user['email'], -8) : strstr($user['email'], '@', true);
        if (count(array_unique(mb_str_split($new))) < 5 || (strlen($name) > 3 && str_contains(self::isPhone($user['email']) ? (string)preg_replace('/\D/', '', $new) : mb_strtolower($new), $name))) throw new ApiError(422, 'password', 'Ce mot de passe est trop facile à deviner.');
        $this->store->run('UPDATE users SET password = ? WHERE id = ?', [password_hash($this->pepper($new), PASSWORD_BCRYPT, ['cost' => 12]), $user['id']]);
        if ($user['password'] !== '') $this->store->run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [$user['id'], $user['session']]);
        $this->tell($user['id'], ['Ton mot de passe Bottle Earth', 'Your Bottle Earth password'], [
            "Un nouveau mot de passe vient d'être choisi pour ton compte.\n\nSi ce n'est pas toi : reçois un code sur {$this->site}/connexion, choisis un autre mot de passe, et tous les autres appareils seront déconnectés.",
            "A new password has just been set for your account.\n\nIf this wasn't you: get a code at {$this->site}/connexion, choose another password, and all other devices will be signed out."]);
        return ['ok' => true];
    }

    /** Mêlé à la clé du serveur : la base seule ne permet pas de deviner un mot de passe. Évite aussi que bcrypt coupe à 72 octets. */
    private function pepper(mixed $password): string { return base64_encode(hash_hmac('sha256', 'mot-de-passe:' . (is_string($password) ? $password : ''), $this->key, true)); }

    /** Langue annoncée par le site ou l'app. Une version ancienne n'en dit rien : français. */
    private static function lang(array $in): string { return ($in['lang'] ?? '') === 'en' ? 'en' : 'fr'; }

    private function userOrNull(array $headers): ?array
    {
        $now = ($this->clock)();
        $token = $this->token($headers);
        if ($token === '') return null;
        $user = $this->store->one('SELECT u.*, s.token_hash AS session, s.seen_at AS session_seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.blocked = 0',
            [$this->hash('session', $token), self::iso($now)]);
        // Une écriture par jour suffit pour savoir qu'un compte sert encore.
        if ($user !== null && (string)$user['seen_at'] < self::iso($now - 86400)) $this->store->run('UPDATE users SET seen_at = ?, warned_at = NULL WHERE id = ?', [self::iso($now), $user['id']]);
        if ($user !== null && (string)$user['session_seen'] < self::iso($now - 86400)) {
            $this->store->run('UPDATE sessions SET seen_at = ?, expires_at = ? WHERE token_hash = ?', [self::iso($now), self::iso($now + self::SESSION_TTL), $user['session']]);
            if ($this->bearer($headers) === '') $this->cookie = $token;
        }
        return $user;
    }

    /** « session » : clé reçue mais finie, l'appareil l'oublie. « connexion » : aucune clé reçue, l'appareil garde la sienne, car un relais a pu perdre l'en-tête. */
    private function user(array $headers): array
    {
        return $this->userOrNull($headers) ?? throw new ApiError(401, $this->token($headers) === '' ? 'connexion' : 'session', 'Connecte-toi.');
    }

    /** Nom de l'appareil annoncé par le site ou l'app, montré seulement à son propriétaire. */
    private static function device(array $in): string
    {
        $d = is_string($in['device'] ?? null) && mb_check_encoding($in['device'], 'UTF-8') ? $in['device'] : '';
        return mb_substr(trim((string)preg_replace('/[^\p{L}\p{N} ·.,()-]/u', '', $d)), 0, 60);
    }

    /** Appareils connectés au compte. Leur identifiant est le début de l'empreinte de la clé : il ne permet pas de se connecter. */
    private function devices(array $user, string $method, string $rest): array
    {
        if ($method === 'GET' && $rest === '') {
            $rows = $this->store->all('SELECT token_hash, device, created_at, seen_at FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY COALESCE(seen_at, \'\') DESC, token_hash', [$user['id'], self::iso(($this->clock)())]);
            return ['sessions' => array_map(fn(array $s): array => ['id' => substr($s['token_hash'], 0, 32), 'device' => $s['device'], 'created_at' => $s['created_at'], 'seen_at' => $s['seen_at'], 'current' => $s['token_hash'] === $user['session']], $rows)];
        }
        if ($method === 'DELETE') $this->mustTrust($user);
        if ($method === 'DELETE' && $rest === '') {
            $this->store->run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [$user['id'], $user['session']]);
            return ['ok' => true];
        }
        if ($method === 'DELETE' && preg_match('#^/([a-f0-9]{32})$#', $rest, $m)) {
            $this->store->run('DELETE FROM sessions WHERE user_id = ? AND token_hash LIKE ?', [$user['id'], $m[1] . '%']);
            return ['ok' => true];
        }
        throw new ApiError(404, 'introuvable', 'Adresse inconnue.');
    }

    private function rename(array $user, array $in): array
    {
        $name = self::text($in, 'name', 60);
        self::refuse($name);
        $this->store->run('UPDATE users SET name = ? WHERE id = ?', [$name, $user['id']]);
        return ['email' => $user['email'], 'name' => $name];
    }

    /** Les nouvelles d'avant ce choix ne partent pas : la personne les a sur ses bouteilles. */
    private function wantNews(array $user, bool $on): array
    {
        if ($on && self::isPhone($user['email'])) throw new ApiError(422, 'email', 'Ce compte n\'a pas d\'adresse e-mail.');
        $this->store->run('UPDATE users SET mail_news = ? WHERE id = ?', [(int)$on, $user['id']]);
        $this->store->run('UPDATE bottles SET news = NULL WHERE user_id = ?', [$user['id']]);
        return ['ok' => true, 'mail_news' => $on];
    }

    /** Garde le téléphone de cette connexion. « on » dit à l'app si les notifications partent d'ici : sinon, elle cherche les nouvelles elle-même. */
    private function keepPhone(array $user, array $in): array
    {
        $device = strtolower(self::text($in, 'device', 200));
        if (!preg_match('/^[a-f0-9]{64,200}$/', $device)) throw new ApiError(422, 'appareil', 'Demande illisible.');
        if ($this->push === null) return ['on' => false];
        // Un téléphone ne sert qu'un compte à la fois : le dernier connecté.
        $this->store->transaction(function () use ($user, $device): void {
            $this->store->run('DELETE FROM phones WHERE session = ? OR device = ?', [$user['session'], $device]);
            $this->store->run('INSERT INTO phones (session, user_id, device) VALUES (?, ?, ?)', [$user['session'], $user['id'], $device]);
        });
        return ['on' => ($this->store->recall('push') ?? '') !== 'panne'];
    }

    /**
     * Prévient l'auteur sur son téléphone, une fois la réponse partie. Apple transmet le texte : il ne dit rien du message, ni le titre s'il n'est pas public.
     * @param array{string, string} $title en français, puis en anglais
     * @param array{string, string} $what suite de « Ta bouteille… », de même
     */
    private function ring(array $b, array $title, array $what): void
    {
        if ($this->push === null || $b['suspended']) return;
        [$fr, $en] = self::named($b['visibility'] === 'publique' && in_array('title', self::shown($b), true) ? $b : ['title' => ''] + $b);
        $this->rings[] = [$b['user_id'], ['page' => 'mienne', 'id' => $b['id']], $title, ["$fr $what[0]", "$en $what[1]"]];
    }

    /** À appeler après chaque réponse. */
    public function ringAll(): void
    {
        foreach (array_splice($this->rings, 0) as [$to, $data, $title, $text]) {
            $phones = $this->store->all('SELECT p.device, u.lang FROM phones p JOIN sessions s ON s.token_hash = p.session JOIN users u ON u.id = p.user_id WHERE p.user_id = ? AND s.expires_at > ? AND u.blocked = 0', [$to, self::iso(($this->clock)())]);
            // Une bouteille très visitée ne fait pas sonner sans arrêt.
            if (!$phones || !$this->store->allow("sonnerie:$to", self::RINGS_A_DAY, 86400, ($this->clock)())) continue;
            foreach ($phones as $p) {
                $i = $p['lang'] === 'en' ? 1 : 0;
                $send = fn(): ?bool => ($this->push)($p['device'], $title[$i], $text[$i], $data, $data['id']);
                $ok = $send() ?? $send();
                if ($ok === false) $this->store->run('DELETE FROM phones WHERE device = ?', [$p['device']]);
                else $this->store->remember('push', $ok ? '' : 'panne');
            }
        }
    }

    /** Supprime le compte et toutes ses bouteilles : les liens déjà partagés cessent de fonctionner. */
    private function deleteAccount(array $user): array
    {
        $this->dropMedia('user_id = ? OR bottle_id IN (SELECT id FROM bottles WHERE user_id = ?) OR find_id IN (SELECT id FROM finds WHERE user_id = ?)', [$user['id'], $user['id'], $user['id']]);
        $this->store->transaction(function () use ($user) {
            $this->store->run('DELETE FROM reports WHERE bottle_id IN (SELECT id FROM bottles WHERE user_id = ?) OR find_id IN (SELECT id FROM finds WHERE user_id = ?)', [$user['id'], $user['id']]);
            $this->store->run('UPDATE reports SET user_id = NULL WHERE user_id = ?', [$user['id']]);
            $this->store->run("UPDATE decisions SET author_id = NULL, label = '' WHERE author_id = ?", [$user['id']]);
            $this->store->run('DELETE FROM blocks WHERE user_id = ? OR blocked_id = ?', [$user['id'], $user['id']]);
            $this->store->run('DELETE FROM finds WHERE user_id = ? OR (user_id IS NULL AND bottle_id IN (SELECT id FROM bottles WHERE user_id = ?))', [$user['id'], $user['id']]);
            foreach ($this->store->all('SELECT id FROM bottles WHERE user_id = ?', [$user['id']]) as $b) $this->unlink($b['id']);
            $this->store->run('UPDATE finds SET trail = NULL WHERE bottle_id IN (SELECT id FROM bottles WHERE user_id = ?)', [$user['id']]);
            $this->store->run('DELETE FROM plans WHERE bottle_id IN (SELECT id FROM bottles WHERE user_id = ?)', [$user['id']]);
            foreach (['bottles', 'sessions', 'trace_points', 'traces', 'phones'] as $t) $this->store->run("DELETE FROM $t WHERE user_id = ?", [$user['id']]);
            $this->store->run('DELETE FROM login_codes WHERE email = ?', [$user['email']]);
            $this->store->run('DELETE FROM users WHERE id = ?', [$user['id']]);
            if (($this->tripSetting()['user'] ?? null) === $user['id']) $this->store->remember('voyage', '');
        });
        if (isset($user['session'])) $this->cookie = '';
        return ['ok' => true];
    }

    // ---------- Bouteilles de l'auteur ----------

    /** Crée ou met à jour un brouillon. L'identifiant vient de l'appareil : renvoyer la même demande est sans effet. */
    private function saveDraft(array $user, string $id, array $in): array
    {
        $clock = ($this->clock)();
        $now = self::iso($clock);
        $lat = self::coord($in, 'lat', 90);
        $lon = self::coord($in, 'lon', 180);
        if (($lat === null) !== ($lon === null)) throw new ApiError(422, 'position', 'Position incomplète.');
        // Null : pas encore choisi. Le brouillon le garde tel quel, et ne se jette pas ainsi. Absent : réglage d'une app plus ancienne.
        $visibility = array_key_exists('visibility', $in) ? $in['visibility'] ?? '' : 'privee';
        $place = array_key_exists('place', $in) ? $in['place'] ?? '' : 'exacte';
        if ($visibility !== '' && !in_array($visibility, self::VISIBILITY, true)) throw new ApiError(422, 'visibilite', 'Visibilité inconnue.');
        if ($place !== '' && (!is_string($place) || !isset(self::PLACE[$place]))) throw new ApiError(422, 'precision', 'Précision inconnue.');
        $once = $in['once'] ?? false;
        if (!is_bool($once)) throw new ApiError(422, 'unique', 'Réglage illisible.');
        $hints = self::hints($in);
        $cur = $this->store->one('SELECT user_id, thrown_at, google, reach, relay, onsite, guide, phrase, paper, motion, body, preview, shown, veil, files_shown FROM bottles WHERE id = ?', [$id]);
        if ($cur !== null && $cur['user_id'] !== $user['id']) throw new ApiError(404, 'introuvable', 'Bouteille introuvable.');
        // Une app plus ancienne n'envoie pas ces réglages : ceux du brouillon restent.
        $relay = $in['relay'] ?? (bool)($cur['relay'] ?? false);
        if (!is_bool($relay)) throw new ApiError(422, 'voyage', 'Réglage illisible.');
        $google = $in['google'] ?? (bool)($cur['google'] ?? true);
        $reach = $in['reach'] ?? (int)($cur['reach'] ?? self::REACH[0]);
        $onsite = $in['onsite'] ?? (bool)($cur['onsite'] ?? false);
        if (!is_bool($onsite)) throw new ApiError(422, 'sur_place', 'Réglage illisible.');
        if (!is_bool($google)) throw new ApiError(422, 'google', 'Réglage illisible.');
        if (!in_array($reach, self::REACH, true)) throw new ApiError(422, 'distance', "Distance d'ouverture inconnue.");
        $paper = $in['paper'] ?? $cur['paper'] ?? self::PAPERS[0];
        $motion = $in['motion'] ?? $cur['motion'] ?? self::MOTIONS[0];
        if (!in_array($paper, self::PAPERS, true) || !in_array($motion, self::MOTIONS, true)) throw new ApiError(422, 'papier', 'Papier inconnu.');
        $phrase = array_key_exists('phrase', $in) ? self::phrase($in['phrase']) : ($cur['phrase'] ?? null);
        $guide = array_key_exists('guide', $in) ? self::guide($in['guide']) : ($cur['guide'] ?? null);
        $after = self::text($in, 'after_id', 64);
        if ($after !== '' && ($after === $id || !$this->store->one("SELECT id FROM bottles WHERE id = ? AND user_id = ? AND visibility = 'publique' AND thrown_at IS NOT NULL", [$after, $user['id']]))) {
            throw new ApiError(422, 'parcours', "L'étape précédente doit être une de tes bouteilles déjà sur la carte.");
        }
        if ($after !== '' && $visibility !== 'publique') $after = '';
        $body = self::text($in, 'body', 5000);
        $see = self::visibleIn($in, $body, $cur);
        $v = [self::text($in, 'title', 120), $body, $see['preview'], $see['shown'], self::text($in, 'recipient', 60), $lat, $lon, $visibility, $place, (int)$once, json_encode($hints, JSON_UNESCAPED_UNICODE), $after === '' ? null : $after, self::text($in, 'spot', 80), self::text($in, 'city', 80),
            ...array_map(fn(?int $t): ?string => $t === null ? null : self::iso($t), [self::date($in, 'opens_at', $clock), self::date($in, 'expires_at', $clock)]), (int)$google, $reach, (int)$relay, (int)$onsite, $see['veil'], $see['files_shown'], $phrase, $paper, $motion, $guide];
        if ($cur === null) {
            if ((int)$this->store->one('SELECT COUNT(*) AS n FROM bottles WHERE user_id = ? AND thrown_at IS NULL', [$user['id']])['n'] >= self::DRAFTS) throw new ApiError(422, 'brouillons', 'Tu as déjà ' . self::DRAFTS . ' brouillons. Supprimes-en un avant de continuer.');
            $this->store->run('INSERT INTO bottles (title, body, preview, shown, recipient, lat, lon, visibility, place, once, hints, after_id, spot, city, arrives_at, expires_at, google, reach, relay, onsite, veil, files_shown, phrase, paper, motion, guide, id, user_id, created_at, updated_at, contents, found, suspended) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)', [...$v, $id, $user['id'], $now, $now, '{}']);
        } else {
            if ($cur['thrown_at'] !== null) throw new ApiError(409, 'jetee', 'Cette bouteille est à la mer : son message ne change plus.');
            $this->store->run('UPDATE bottles SET title = ?, body = ?, preview = ?, shown = ?, recipient = ?, lat = ?, lon = ?, visibility = ?, place = ?, once = ?, hints = ?, after_id = ?, spot = ?, city = ?, arrives_at = ?, expires_at = ?, google = ?, reach = ?, relay = ?, onsite = ?, veil = ?, files_shown = ?, phrase = ?, paper = ?, motion = ?, guide = ?, updated_at = ? WHERE id = ? AND thrown_at IS NULL', [...$v, $now, $id]);
        }
        return $this->mine($this->own($user, $id));
    }

    /** Jette la bouteille : numéro définitif, lien secret et date d'arrivée. Refaire la demande ne la rejette pas. */
    private function throwBottle(array $user, string $id, array $in): array
    {
        $now = ($this->clock)();
        $dropped = $this->droppedAt($in, $now);
        $opens = self::date($in, 'opens_at', $now) ?? $dropped;
        $opens = max($opens, $dropped);
        $expires = self::date($in, 'expires_at', $now);
        if ($expires !== null && $expires <= max($opens, $dropped)) throw new ApiError(422, 'fin', "La date de fin doit suivre la date d'ouverture.");
        $held = $new = false;
        $this->store->transaction(function () use ($user, $id, $now, $dropped, $opens, $expires, &$held, &$new) {
            // Verrouille le compteur de l'auteur avant de relire la bouteille : deux jets simultanés se suivent.
            $this->store->run('UPDATE users SET next_num = next_num + 1 WHERE id = ?', [$user['id']]);
            $b = $this->own($user, $id);
            if ($b['thrown_at'] !== null) {
                $this->store->run('UPDATE users SET next_num = next_num - 1 WHERE id = ?', [$user['id']]);
                return;
            }
            $parts = $this->store->all('SELECT kind, ready, cover FROM media WHERE bottle_id = ? AND find_id IS NULL ORDER BY rank_no, id', [$id]);
            if (in_array(0, array_map('intval', array_column($parts, 'ready')), true)) throw new ApiError(409, 'envoi', "Un fichier n'est pas encore arrivé en entier. Réessaie.");
            // La photo du lieu n'est pas dans la bouteille : elle ne compte pas comme contenu.
            $inside = array_filter($parts, fn(array $p): bool => !$p['cover']);
            if (trim($b['body']) === '' && !$inside) throw new ApiError(422, 'vide', 'Écris un message avant de la jeter.');
            if ($b['lat'] === null) throw new ApiError(422, 'position', 'Choisis un point de départ.');
            if ($b['visibility'] === '') throw new ApiError(422, 'visibilite', 'Choisis pour qui est cette bouteille.');
            if ($b['place'] === '') throw new ApiError(422, 'precision', 'Choisis la position montrée.');
            if ($b['origin_id'] !== null && $b['visibility'] !== 'publique') throw new ApiError(422, 'voyage', 'Une bouteille qui voyage se jette sur la carte, pour tout le monde.');
            // Réglages sans effet : ils ne restent pas dans la bouteille, où ils tromperaient son auteur.
            if ($b['visibility'] === 'privee') $b = ['after_id' => null, 'relay' => 0] + $b;
            // Lisible de partout avec le lien : rien à chercher. veil NULL : une app plus ancienne, qui n'a pas proposé d'aperçu.
            if ($b['visibility'] === 'privee' && !$b['onsite']) $b = ['hints' => '[]', 'once' => 0, 'phrase' => null] + ($b['veil'] === null ? ['preview' => ''] : []) + $b;
            if (in_array('body', self::shown($b), true)) $b['preview'] = '';
            // « De partout » vaut pour une publique que chacun peut ouvrir : ailleurs, elle s'ouvre sur place.
            if (!self::anywhere($b) && (int)$b['reach'] === 0) $b['reach'] = 100;
            if ($b['visibility'] === 'publique') {
                self::refuse($b['title'], $b['body'], $b['preview'], $b['spot'], $b['city'], $user['name'], self::phraseText($b), ...array_column(json_decode($b['hints'], true), 'text'));
                // Pendant la bêta, les auteurs sont connus. Une fois l'inscription ouverte, photos, voix et vidéos sont vues avant d'aller sur la carte.
                $held = $parts !== [] && $this->betaEmails === [] && !$this->isAdmin($user);
            }
            $new = true;
            if (!$this->store->allow('jet:' . $user['id'], self::THROWS_A_DAY, 86400, $now)) throw new ApiError(429, 'trop_de_bouteilles', self::THROWS_A_DAY . ' bouteilles par jour au plus. Celle-ci pourra partir demain.');
            $num = (int)$this->store->one('SELECT next_num FROM users WHERE id = ?', [$user['id']])['next_num'] - 1;
            $this->store->run('UPDATE bottles SET reach = ?, hints = ?, once = ?, phrase = ?, preview = ?, after_id = ?, relay = ?, held = ?, contents = ?, num = ?, secret = ?, thrown_at = ?, arrives_at = ?, expires_at = ?, updated_at = ? WHERE id = ?',
                [(int)$b['reach'], $b['hints'], (int)$b['once'], $b['phrase'], $b['preview'], $b['after_id'], (int)$b['relay'], (int)$held, json_encode((object)array_count_values(array_column($inside, 'kind'))), $num, self::linkCode(), self::iso($dropped), self::iso($opens), $expires === null ? null : self::iso($expires), self::iso($now), $id]);
        });
        $before = $new && !$held ? $this->store->one('SELECT b.* FROM bottles b JOIN bottles n ON n.origin_id = b.id WHERE n.id = ? AND b.user_id <> n.user_id', [$id]) : null;
        if ($before !== null) $this->ring($before, ['Ta bouteille voyage', 'Your bottle is travelling'], ['a été rejetée ailleurs, avec un mot de plus.', 'was thrown somewhere else, with one more note.']);
        if ($held) $this->tellModerator('Bouteille à vérifier', 'Une bouteille avec un fichier attend ton accord avant de paraître sur la carte.');
        return $this->mine($this->own($user, $id));
    }

    /**
     * Nouveau brouillon à partir d'une de mes bouteilles déjà jetées, fichiers compris : elle se complète, change d'endroit, puis se jette.
     * L'ancienne reste où elle est. L'identifiant vient de l'appareil : refaire la demande rend le même brouillon.
     */
    private function throwAgain(array $user, string $from, array $in): array
    {
        $b = $this->own($user, $from);
        if ($b['thrown_at'] === null) throw new ApiError(409, 'brouillon', 'Cette bouteille est encore un brouillon.');
        if ($b['suspended'] || $b['held']) throw new ApiError(409, 'signalee', 'Cette bouteille est retirée en attendant une vérification.');
        $id = self::text($in, 'id', 64);
        if (!preg_match('/^[A-Za-z0-9-]{8,64}$/', $id)) throw new ApiError(422, 'id', 'Identifiant illisible.');
        if ($this->store->one('SELECT id FROM bottles WHERE id = ?', [$id]) !== null) return $this->mine($this->own($user, $id));
        if ((int)$this->store->one('SELECT COUNT(*) AS n FROM bottles WHERE user_id = ? AND thrown_at IS NULL', [$user['id']])['n'] >= self::DRAFTS) throw new ApiError(422, 'brouillons', 'Tu as déjà ' . self::DRAFTS . ' brouillons. Supprimes-en un avant de continuer.');
        $files = $this->store->all('SELECT * FROM media WHERE bottle_id = ? AND find_id IS NULL AND ready = 1 ORDER BY rank_no, id', [$from]);
        $used = (int)$this->store->one('SELECT COALESCE(SUM(size), 0) AS n FROM media WHERE user_id = ?', [$user['id']])['n'];
        if ($used + array_sum(array_map(intval(...), array_column($files, 'size'))) > self::ROOM) throw new ApiError(413, 'place', 'Plus de place : ' . intdiv(self::ROOM, 1_000_000) . ' Mo par compte. Supprime d\'anciennes bouteilles.');
        $now = self::iso(($this->clock)());
        // Tout ce que l'auteur avait choisi est repris ; tout ce qui est arrivé à l'ancienne ne l'est pas.
        $row = ['id' => $id, 'num' => null, 'secret' => null, 'created_at' => $now, 'updated_at' => $now, 'thrown_at' => null, 'arrives_at' => null, 'opened_at' => null, 'expires_at' => null, 'received_at' => null,
            'after_id' => null, 'contents' => '{}', 'found' => 0, 'suspended' => 0, 'held' => 0, 'reviewed_at' => null, 'motif' => '', 'news' => null, 'news_at' => null] + $b;
        $copies = [];
        try {
            foreach ($files as $f) {
                $new = bin2hex(random_bytes(16));
                $copies[] = $new;
                $this->media->copy($f['id'], $new);
            }
            // Les fichiers visibles avant l'ouverture sont désignés par leur identifiant : celui des copies remplace l'ancien.
            if ($b['files_shown'] !== null) $row['files_shown'] = json_encode(array_values(array_intersect_key(array_combine(array_column($files, 'id'), $copies), array_flip(self::filesShown($b)))));
            $this->store->transaction(function () use ($row, $files, $copies, $id): void {
                $this->insert('bottles', $row);
                foreach ($files as $i => $f) $this->insert('media', ['id' => $copies[$i], 'bottle_id' => $id] + $f);
            });
        } catch (Throwable $e) {
            foreach ($copies as $c) $this->media->delete($c);
            throw $e;
        }
        return $this->mine($this->own($user, $id));
    }

    /**
     * Une personne qui a trouvé une bouteille la fait voyager : un brouillon à elle, qui prolonge l'autre. Rien n'est recopié : le message d'avant
     * se lit chez son auteur au moment de l'ouverture. S'il retire son accord ou sa bouteille, il disparaît aussi d'ici.
     */
    private function relay(array $user, string $from, array $in): array
    {
        $id = self::text($in, 'id', 64);
        if (!preg_match('/^[A-Za-z0-9-]{8,64}$/', $id)) throw new ApiError(422, 'id', 'Identifiant illisible.');
        if ($this->store->one('SELECT id FROM bottles WHERE id = ?', [$id]) !== null) return $this->mine($this->own($user, $id));
        $this->findOf($from, self::text($in, 'receipt', 64), $user) ?? throw new ApiError(403, 'pas_trouvee', "Ouvre d'abord la bouteille.");
        if (!$this->onMap($from, $user)['relay']) throw new ApiError(403, 'voyage', "Son auteur n'a pas permis qu'elle voyage.");
        $this->store->transaction(function () use ($user, $id, $from): void {
            $this->saveDraft($user, $id, ['visibility' => 'publique', 'place' => null, 'relay' => true]);
            $this->store->run('UPDATE bottles SET origin_id = ? WHERE id = ?', [$from, $id]);
        });
        return $this->mine($this->own($user, $id));
    }

    /** Messages d'avant, du premier au dernier : seulement ceux que cette personne pourrait voir sur la carte, et dont l'auteur permet encore le voyage. Jamais leur endroit. */
    private function legs(array $b, ?array $user): array
    {
        $legs = [];
        for ($id = $b['origin_id'], $i = 0; $id !== null && $i < self::LEGS; $i++) {
            $o = $this->seen($user, 'AND b.id = ? AND b.relay = 1', [$id])[0] ?? null;
            if ($o !== null) array_unshift($legs, ['num' => (int)$o['num'], 'title' => $o['title'], 'body' => $o['body'], 'from' => $o['name'], 'thrown_at' => $o['thrown_at'], 'files' => $this->files($id)]);
            $id = $this->store->one('SELECT origin_id FROM bottles WHERE id = ?', [$id])['origin_id'] ?? null;
        }
        return $legs;
    }

    /** Une bouteille s'efface : celles qui la prolongent suivent alors celle d'avant. */
    private function unlink(string $id): void
    {
        $this->store->run('UPDATE bottles SET origin_id = ? WHERE origin_id = ?', [$this->store->one('SELECT origin_id FROM bottles WHERE id = ?', [$id])['origin_id'] ?? null, $id]);
    }

    /** Recopie une ligne entière. Les noms de colonnes viennent de la base, jamais d'une demande. */
    private function insert(string $table, array $row): void
    {
        $this->store->run("INSERT INTO $table (" . implode(', ', array_keys($row)) . ') VALUES (' . implode(', ', array_fill(0, count($row), '?')) . ')', array_values($row));
    }

    /** Corrige une bouteille déjà jetée : aperçu, précision montrée, fiche du lieu, indices, phrase à découvrir, présence sur Google et date de fin. Son message et son vrai point, eux, restent ceux que les autres ont trouvés. */
    private function amend(array $user, string $id, array $in): array
    {
        $now = ($this->clock)();
        $b = $this->own($user, $id);
        if ($b['thrown_at'] === null) throw new ApiError(409, 'brouillon', 'Cette bouteille est encore un brouillon.');
        $this->stillMine($b);
        $public = $b['visibility'] === 'publique';
        $text = fn(string $k, int $max): string => array_key_exists($k, $in) ? self::text($in, $k, $max) : $b[$k];
        $new = self::visibleIn($in, $b['body'], $b) + ['spot' => $text('spot', 80), 'city' => $text('city', 80),
            'hints' => ($public || $b['onsite']) && array_key_exists('hints', $in) ? json_encode(self::hints($in), JSON_UNESCAPED_UNICODE) : $b['hints'],
            'phrase' => ($public || $b['onsite']) && array_key_exists('phrase', $in) ? self::phrase($in['phrase']) : $b['phrase']];
        $place = $in['place'] ?? $b['place'];
        if (!is_string($place) || !isset(self::PLACE[$place])) throw new ApiError(422, 'precision', 'Précision inconnue.');
        $relay = $in['relay'] ?? (bool)$b['relay'];
        if (!is_bool($relay)) throw new ApiError(422, 'voyage', 'Réglage illisible.');
        $google = $in['google'] ?? (bool)$b['google'];
        if (!is_bool($google)) throw new ApiError(422, 'google', 'Réglage illisible.');
        if ($public) self::refuse($new['preview'], $new['spot'], $new['city'], self::phraseText($new), ...array_column(json_decode($new['hints'], true), 'text'));
        $ends = $b['expires_at'];
        if (array_key_exists('expires_at', $in)) {
            $t = self::date($in, 'expires_at', $now);
            if ($t !== null && $t <= max($now, (int)strtotime($b['arrives_at']))) throw new ApiError(422, 'fin', "La date de fin doit être à venir et suivre la date d'ouverture.");
            $ends = $t === null ? null : self::iso($t);
        }
        // Un texte nouveau n'a pas été vu par la modération : la bouteille peut de nouveau être retirée après un signalement.
        $same = $new == array_intersect_key($b, $new);
        $this->store->run('UPDATE bottles SET preview = ?, shown = ?, veil = ?, files_shown = ?, spot = ?, city = ?, hints = ?, phrase = ?, place = ?, google = ?, relay = ?, expires_at = ?, reviewed_at = ?, updated_at = ? WHERE id = ?',
            [...array_values($new), $place, (int)$google, (int)($public && $relay), $ends, $same ? $b['reviewed_at'] : null, self::iso($now), $id]);
        return $this->mine($this->own($user, $id));
    }

    /** Une bouteille retirée ou finie ne se corrige plus. */
    private function stillMine(array $b): void
    {
        if ($b['suspended']) throw new ApiError(409, 'signalee', 'Cette bouteille est retirée en attendant une vérification.');
        if ($this->status($b) === 'finie') throw new ApiError(409, 'finie', 'Cette bouteille a disparu : elle ne change plus.');
    }

    /** Copie des données d'une personne, telle qu'elle peut la demander. Les adresses des fichiers marchent quelques heures. */
    private function export(array $user): array
    {
        $files = [];
        foreach ($this->store->all('SELECT m.id, m.bottle_id, m.find_id, m.kind, m.mime FROM media m LEFT JOIN finds f ON f.id = m.find_id WHERE m.ready = 1 AND ((m.user_id = ? AND m.find_id IS NULL) OR f.user_id = ?) ORDER BY m.rank_no, m.id', [$user['id'], $user['id']]) as $m) {
            $files[$m['find_id'] ?? $m['bottle_id']][] = ['kind' => $m['kind'], 'mime' => $m['mime'], 'url' => $this->site . $this->url($m['id'])];
        }
        $bottles = array_map(fn(array $b): array => $this->mine($b) + ['spot' => $b['spot'], 'city' => $b['city'], 'files' => $files[$b['id']] ?? []], $this->store->all('SELECT * FROM bottles WHERE user_id = ? ORDER BY created_at, id', [$user['id']]));
        $finds = array_map(fn(array $f): array => ['files' => $files[$f['id']] ?? [], 'trail' => $f['trail'] === null ? null : json_decode($f['trail'], true)] + array_diff_key($f, ['id' => 1]),
            $this->store->all('SELECT id, bottle_id, name, note, lat, lon, far, found_at, trail FROM finds WHERE user_id = ? ORDER BY found_at, id', [$user['id']]));
        return ['made_at' => self::iso(($this->clock)()),
            'account' => ['email' => $user['email'], 'name' => $user['name'], 'terms' => $user['terms'], 'mail_news' => (bool)$user['mail_news'], 'lang' => $user['lang'], 'last_seen' => $user['seen_at']],
            'devices' => $this->store->all('SELECT device, created_at, seen_at FROM sessions WHERE user_id = ? ORDER BY created_at, token_hash', [$user['id']]),
            'bottles' => $bottles, 'finds' => $finds, 'trace' => $this->myTrace($user),
            'blocks' => $this->store->all('SELECT label, created_at FROM blocks WHERE user_id = ? ORDER BY created_at, id', [$user['id']]),
            'reports' => $this->store->all('SELECT bottle_id, kind, reason, created_at FROM reports WHERE user_id = ? ORDER BY created_at, id', [$user['id']])];
    }

    /** Heure réelle du dépôt quand la bouteille a été jetée sans réseau. Une date future ou trop ancienne est ramenée à maintenant. */
    private function droppedAt(array $in, int $now): int
    {
        $t = is_string($in['dropped_at'] ?? null) ? strtotime($in['dropped_at']) : false;
        return $t !== false && $t <= $now && $t > $now - 180 * 86400 ? $t : $now;
    }

    private function own(array $user, string $id): array
    {
        return $this->store->one('SELECT * FROM bottles WHERE id = ? AND user_id = ?', [$id, $user['id']])
            ?? throw new ApiError(404, 'introuvable', 'Bouteille introuvable.');
    }

    private function mine(array $b): array
    {
        return [
            'id' => $b['id'], 'num' => $b['num'] === null ? null : (int)$b['num'],
            'title' => $b['title'], 'body' => $b['body'], 'recipient' => $b['recipient'],
            'lat' => $b['lat'] === null ? null : (float)$b['lat'], 'lon' => $b['lon'] === null ? null : (float)$b['lon'],
            'preview' => $b['preview'], 'shown' => self::shown($b), 'found' => (int)$b['found'],
            'visibility' => $b['visibility'] === '' ? null : $b['visibility'], 'place' => $b['place'] === '' ? null : $b['place'],
            'google' => (bool)$b['google'], 'reach' => (int)$b['reach'], 'onsite' => (bool)$b['onsite'], 'relay' => (bool)$b['relay'], 'follows' => $b['origin_id'] !== null,
            'parts' => self::parts($b), 'files_shown' => self::filesShown($b),
            'secret' => self::linkOf($b), 'status' => $this->status($b), 'suspended' => (bool)$b['suspended'], 'motif' => $b['motif'],
            'created_at' => $b['created_at'], 'thrown_at' => $b['thrown_at'], 'arrives_at' => $b['arrives_at'], 'opened_at' => $b['opened_at'],
            'held' => (bool)$b['held'], 'opens_at' => $b['arrives_at'], 'expires_at' => $b['expires_at'], 'once' => (bool)$b['once'],
            'hints' => json_decode($b['hints'], true), 'after_id' => $b['after_id'] ?? '', 'spot' => $b['spot'], 'city' => $b['city'],
            'phrase' => self::phraseOf($b), 'paper' => $b['paper'], 'motion' => $b['motion'],
            'guide' => self::guideOf($b), 'received_at' => $b['received_at'],
        ];
    }

    private function status(array $b): string
    {
        if ($b['thrown_at'] === null) return 'brouillon';
        if ($b['expires_at'] !== null && $b['expires_at'] <= self::iso(($this->clock)())) return 'finie';
        if ($b['arrives_at'] > self::iso(($this->clock)())) return 'en_mer';
        return $b['opened_at'] === null ? 'arrivee' : 'ouverte';
    }

    // ---------- Trace d'un bateau : privée, sauf pour qui reçoit un lien créé par son propriétaire ----------

    private function myTrace(array $user): ?array
    {
        $t = $this->store->one('SELECT * FROM traces WHERE user_id = ?', [$user['id']]);
        if ($t === null) return null;
        return self::traceView($this->traceLines($t)) + ['updated_at' => $t['updated_at'], 'secret' => $t['secret'], 'delay' => (int)$t['delay_days']];
    }

    /**
     * Reçoit un GeoJSON : des LineString, avec `temps` (une heure Unix par point) et `estime`. Le reste est ignoré.
     * Sans `start`, met seulement à jour une trace qui existe : retirée ici, elle ne revient pas toute seule au prochain envoi.
     */
    private function saveTrace(array $user, array $in): array
    {
        $bad = fn(): ApiError => new ApiError(422, 'trace', 'Trace illisible.');
        $features = $in['trace']['features'] ?? null;
        if (!is_array($features) || !$features) throw $bad();
        $lines = [];
        $total = 0;
        foreach ($features as $f) {
            $pts = $f['geometry']['coordinates'] ?? null;
            $times = $f['properties']['temps'] ?? null;
            if (($f['geometry']['type'] ?? '') !== 'LineString' || !is_array($pts) || !array_is_list($pts) || !is_array($times) || !array_is_list($times) || count($pts) < 2 || count($pts) !== count($times)) throw $bad();
            if (($total += count($pts)) > self::TRACE_POINTS) throw new ApiError(413, 'trace', 'Trace trop longue.');
            $line = [];
            foreach ($pts as $i => $p) {
                [$lon, $lat, $at] = [$p[0] ?? null, $p[1] ?? null, $times[$i]];
                if (!is_int($at) || $at < 0 || !(is_int($lat) || is_float($lat)) || !(is_int($lon) || is_float($lon)) || abs($lat) > 90 || abs($lon) > 180) throw $bad();
                $line[] = [round((float)$lat, 5), round((float)$lon, 5), $at];
            }
            $lines[] = [($f['properties']['estime'] ?? false) === true, $line];
        }
        $now = self::iso(($this->clock)());
        $json = json_encode($lines);
        $save = fn(): int => $this->store->run('UPDATE traces SET lines_json = ?, updated_at = ? WHERE user_id = ?', [$json, $now, $user['id']]);
        $there = $this->store->one('SELECT user_id FROM traces WHERE user_id = ?', [$user['id']]) !== null;
        if (!$there && ($in['start'] ?? false) !== true) throw new ApiError(404, 'trace', 'Cette trace a été retirée.');
        if ($there) $save();
        else {
            // Deux envois en même temps : le second met à jour ce que le premier vient de créer.
            try { $this->store->run('INSERT INTO traces (user_id, lines_json, updated_at) VALUES (?, ?, ?)', [$user['id'], $json, $now]); }
            catch (PDOException) { $save(); }
        }
        return ['ok' => true, 'updated_at' => $now];
    }

    /**
     * Points notés par l'app, [lat, lon, heure Unix], souvent longtemps après, au retour du réseau. Un point déjà reçu est ignoré.
     * Comme pour la trace, rien ne commence sans `start` : un trajet retiré ne revient pas tout seul.
     */
    private function addPoints(array $user, array $in): array
    {
        $points = $in['points'] ?? null;
        $now = ($this->clock)();
        if (!is_array($points) || !array_is_list($points) || count($points) > self::PAS) throw new ApiError(422, 'trace', 'Trace illisible.');
        foreach ($points as $p) {
            if (!is_array($p) || !array_is_list($p) || count($p) !== 3 || !(is_int($p[0]) || is_float($p[0])) || !(is_int($p[1]) || is_float($p[1])) || abs($p[0]) > 90 || abs($p[1]) > 180
                || !is_int($p[2]) || $p[2] < $now - 400 * 86400 || $p[2] > $now + 600) throw new ApiError(422, 'trace', 'Trace illisible.');
        }
        if ($this->store->one('SELECT user_id FROM traces WHERE user_id = ?', [$user['id']]) === null) {
            if (($in['start'] ?? false) !== true) throw new ApiError(404, 'trace', 'Cette trace a été retirée.');
            // Deux envois en même temps : la trace existe déjà, c'est ce qu'on voulait.
            try { $this->store->run('INSERT INTO traces (user_id, lines_json, updated_at) VALUES (?, ?, ?)', [$user['id'], '[]', self::iso($now)]); } catch (PDOException) {}
        }
        if (!$points) return ['ok' => true];
        $had = (int)$this->store->one('SELECT COUNT(*) AS n FROM trace_points WHERE user_id = ?', [$user['id']])['n'];
        if ($had + count($points) > self::PAS_MAX) throw new ApiError(413, 'trace', 'Trace trop longue.');
        foreach ($points as [$lat, $lon, $at]) {
            if ($this->store->one('SELECT at FROM trace_points WHERE user_id = ? AND at = ?', [$user['id'], $at]) !== null) continue;
            try { $this->store->run('INSERT INTO trace_points (user_id, at, lat, lon) VALUES (?, ?, ?, ?)', [$user['id'], $at, round((float)$lat, 5), round((float)$lon, 5)]); } catch (PDOException) {}
        }
        $this->store->run('UPDATE traces SET updated_at = ? WHERE user_id = ?', [self::iso($now), $user['id']]);
        return ['ok' => true];
    }

    /** Tronçons envoyés par une autre app, puis points notés par celle-ci. Ceux d'une période déjà mesurée par l'autre app feraient un second trait : ils sont laissés de côté. */
    private function traceLines(array $t): array
    {
        $lines = json_decode($t['lines_json'], true);
        $spans = array_map(fn(array $l): array => [$l[1][0][2], $l[1][count($l[1]) - 1][2]], $lines);
        $run = [];
        foreach ($this->store->all('SELECT lat, lon, at FROM trace_points WHERE user_id = ? ORDER BY at', [$t['user_id']]) as $p) {
            $at = (int)$p['at'];
            foreach ($spans as [$a, $b]) if ($at >= $a && $at <= $b) continue 2;
            $run[] = [(float)$p['lat'], (float)$p['lon'], $at];
        }
        if (count($run) === 1) $lines[] = [false, $run];
        for ($i = 1, $line = null; $i < count($run); $i++) {
            $guess = $run[$i][2] - $run[$i - 1][2] > self::TRACE_GAP;
            if ($line === null || $line[0] !== $guess) { if ($line !== null) $lines[] = $line; $line = [$guess, [$run[$i - 1]]]; }
            $line[1][] = $run[$i];
            if ($i === count($run) - 1) $lines[] = $line;
        }
        return $lines;
    }

    /** Crée le lien de partage. Un nouveau lien remplace l'ancien, qui ne montre plus rien. */
    private function shareTrace(array $user, array $in): array
    {
        $delay = $in['delay'] ?? 3;
        if (!in_array($delay, self::TRACE_DELAYS, true)) throw new ApiError(422, 'delay', 'Retard inconnu.');
        $secret = self::secret();
        if ($this->store->one('SELECT user_id FROM traces WHERE user_id = ?', [$user['id']]) === null) throw new ApiError(404, 'trace', 'Cette trace a été retirée.');
        $this->store->run('UPDATE traces SET secret = ?, delay_days = ? WHERE user_id = ?', [$secret, $delay, $user['id']]);
        return ['secret' => $secret, 'delay' => $delay];
    }

    /** Le retard est appliqué ici, à chaque lecture : les jours cachés ne quittent jamais le serveur. */
    private function sharedTrace(string $secret): array
    {
        $t = $this->store->one('SELECT t.*, u.name FROM traces t JOIN users u ON u.id = t.user_id WHERE t.secret = ? AND u.blocked = 0', [$secret])
            ?? throw new ApiError(404, 'introuvable', "Ce lien n'existe pas, ou la trace n'est plus partagée.");
        $delay = (int)$t['delay_days'];
        return ['name' => $t['name'], 'delay' => $delay] + self::traceView($this->traceLines($t), $delay ? ($this->clock)() - $delay * 86400 : PHP_INT_MAX);
    }

    /** Ce qui se dessine : tronçons, avec l'heure Unix de chaque point à côté, dates de début et de fin, et dernière position montrée. Un point seul n'a pas de tronçon. */
    private static function traceView(array $lines, int $until = PHP_INT_MAX, int $since = 0): array
    {
        $out = [];
        $all = [];
        foreach ($lines as [$estimated, $pts]) {
            $kept = array_values(array_filter($pts, fn(array $p): bool => $p[2] <= $until && $p[2] >= $since));
            array_push($all, ...$kept);
            if (count($kept) > 1) $out[] = ['estimated' => $estimated, 'points' => array_map(fn(array $p): array => [$p[0], $p[1]], $kept), 'times' => array_column($kept, 2)];
        }
        $times = array_column($all, 2);
        $last = $all ? $all[array_search(max($times), $times, true)] : null;
        return ['lines' => $out, 'from' => $times ? self::iso(min($times)) : null, 'to' => $times ? self::iso(max($times)) : null, 'last' => $last ? ['lat' => $last[0], 'lon' => $last[1], 'at' => $last[2]] : null];
    }

    // ---------- Voyage : la seule trace montrée à tout le monde, publiée par un compte de modération ----------

    /** @return ?array{user: string, from: int, to: ?int} null : aucun voyage publié */
    private function tripSetting(): ?array { return json_decode((string)$this->store->recall('voyage'), true); }

    /** Jours choisis par le compte connecté, à remettre dans les champs. */
    private function tripDates(array $user): array
    {
        $t = $this->tripSetting();
        $mine = ($t['user'] ?? null) === $user['id'];
        return ['start' => $mine ? gmdate('Y-m-d', $t['from']) : null, 'end' => $mine && $t['to'] !== null ? gmdate('Y-m-d', $t['to']) : null];
    }

    /** `start` cache tout ce qui précède le départ, `end` ce qui suit l'arrivée : une maison, un port d'attache. */
    private function publishTrip(array $user, array $in): void
    {
        $day = function (string $k) use ($in): ?int {
            $t = self::text($in, $k, 10);
            if ($t === '') return null;
            $d = DateTimeImmutable::createFromFormat('!Y-m-d', $t, new DateTimeZone('UTC'));
            if (!$d || $d->format('Y-m-d') !== $t) throw new ApiError(422, 'jour', 'Date illisible.');
            return $d->getTimestamp();
        };
        [$from, $to] = [$day('start'), $day('end')];
        if ($from === null) throw new ApiError(422, 'jour', 'Choisis le jour du départ.');
        if ($to !== null && $to < $from) throw new ApiError(422, 'jour', 'Le voyage finit avant de commencer.');
        $this->store->remember('voyage', json_encode(['user' => $user['id'], 'from' => $from, 'to' => $to === null ? null : $to + 86399]));
    }

    /**
     * Retard fixe, appliqué ici : aucun réglage ne le raccourcit, et les jours cachés ne quittent jamais le serveur.
     * Les bouteilles suivent la même règle, y compris leur nombre.
     */
    private function voyage(): ?array
    {
        $set = $this->tripSetting();
        if ($set === null) return null;
        $who = $this->store->one('SELECT name FROM users WHERE id = ? AND blocked = 0', [$set['user']]);
        if ($who === null) return null;
        $until = min($set['to'] ?? PHP_INT_MAX, ($this->clock)() - self::TRIP_DELAY * 86400);
        $t = $this->store->one('SELECT * FROM traces WHERE user_id = ?', [$set['user']]);
        $lines = $t === null ? [] : $this->traceLines($t);
        $view = self::traceView($lines, $until, $set['from']);
        $points = array_values(array_filter(array_merge(...array_column($lines, 1)), fn(array $p): bool => $p[2] >= $set['from'] && $p[2] <= $until));
        usort($points, fn(array $a, array $b): int => $a[2] <=> $b[2]);
        $left = 1; // Un seul nom demandé par visite : la page n'attend jamais longtemps.
        $stops = array_map(function (array $s) use (&$left): array { return $s + ['name' => $this->placeName($s['lat'], $s['lon'], $left)]; }, Voyage::stops($points));
        $now = self::iso(($this->clock)());
        $rows = $this->store->all("SELECT id, lat, lon, place, thrown_at, expires_at FROM bottles WHERE user_id = ? AND visibility = 'publique' AND thrown_at >= ? AND thrown_at <= ? AND suspended = 0 AND held = 0 AND after_id IS NULL ORDER BY thrown_at, id LIMIT 500",
            [$set['user'], self::iso($set['from']), self::iso(max(0, $until))]);
        $bottles = array_map(function (array $b) use ($now): array {
            $p = self::shownPosition($b);
            $over = $b['expires_at'] !== null && $b['expires_at'] <= $now;
            return ['id' => $over ? null : $b['id'], 'lat' => $over ? round($p['lat'], 1) : $p['lat'], 'lon' => $over ? round($p['lon'], 1) : $p['lon'], 'at' => (int)strtotime($b['thrown_at'])];
        }, $rows);
        return ['name' => $who['name'], 'delay' => self::TRIP_DELAY, 'start' => $set['from'], 'over' => $set['to'] !== null && $set['to'] <= $until, 'stops' => $stops, 'bottles' => $bottles] + $view;
    }

    /** Ville la plus proche d'une escale, demandée une fois puis gardée. Vide : aucune, ou pas encore connue. */
    private function placeName(float $lat, float $lon, int &$left): string
    {
        $k = sprintf('escale:%.2f,%.2f', $lat, $lon);
        $now = ($this->clock)();
        [$name, $at] = json_decode((string)$this->store->recall($k), true) ?? ['', 0];
        if ($name !== '' || $now - $at < 86400 || $left < 1) return $name;
        $left--;
        try { $name = mb_substr($this->places->near($lat, $lon), 0, 60); } catch (Throwable $e) { error_log('bouteille-ocean, escale : ' . $e->getMessage()); }
        $this->store->remember($k, json_encode([$name, $now], JSON_UNESCAPED_UNICODE));
        return $name;
    }

    private function relief(int $z, int $x, int $y): array
    {
        $at = $this->voyage()['last'] ?? null;
        $png = $at !== null && Voyage::around($z, $x, $y, $at['lat'], $at['lon']) ? $this->trip->tile($z, $x, $y) : null;
        return ['__type' => 'image/png', '__raw' => $png ?? throw new ApiError(404, 'introuvable', 'Adresse inconnue.'), '__age' => 30 * 86400];
    }

    // ---------- Destinataire : lien secret, sans compte ----------

    /** `$whole` : pour un site ou une app qui connaît la fiche fermée. Une bouteille à ouvrir sur place ne donne alors que ce que son auteur laisse voir. */
    private function read(string $secret, bool $whole = false, ?array $user = null): array
    {
        $b = $this->bySecret($secret);
        $out = [
            'status' => 'en_mer', 'num' => (int)$b['num'], 'from' => $b['name'], 'to' => $b['recipient'],
            ...self::shownPosition($b),
            'thrown_at' => $b['thrown_at'], 'arrives_at' => $b['arrives_at'], 'expires_at' => $b['expires_at'], 'contact' => $this->contact,
        ];
        $now = self::iso(($this->clock)());
        // Une bouteille d'avant ce choix s'ouvre directement, comme avant.
        if ($whole && ($b['onsite'] || $b['veil'] !== null)) $out = ['card' => $card = $this->card($b), 'from' => $card['from']] + $out;
        // Accusé de réception : quelqu'un d'autre que l'auteur a ouvert le lien.
        if ($whole && $b['received_at'] === null && ($user['id'] ?? '') !== $b['user_id']) $this->store->run('UPDATE bottles SET received_at = ? WHERE id = ? AND received_at IS NULL', [$now, $b['id']]);
        if ($b['arrives_at'] > $now) return $out;
        if ($b['onsite']) {
            if (!$whole) throw new ApiError(409, 'sur_place', "Cette bouteille s'ouvre seulement sur place. Mets l'app à jour pour l'ouvrir, ou ouvre son lien dans un navigateur.");
            return ['status' => 'a_ouvrir'] + $out;
        }
        if ($this->store->run('UPDATE bottles SET opened_at = ?, news = ? WHERE id = ? AND opened_at IS NULL', [$now, $now, $b['id']]) === 1) $this->ring($b, ['Ta bouteille est ouverte', 'Your bottle is open'], ['a été ouverte avec son lien.', 'was opened with its link.']);
        return ['status' => 'ouverte', 'title' => $b['title'], 'body' => $b['body'], 'paper' => $b['paper'], 'motion' => $b['motion'], 'from' => $b['name'], 'files' => $this->files($b['id'])] + $this->wholePlace($b) + $out;
    }

    /** Bouteille privée à ouvrir sur place. */
    private function toOpen(string $secret): array
    {
        $b = $this->bySecret($secret);
        return $b['onsite'] ? $b : throw new ApiError(404, 'introuvable', "Cette bouteille se lit directement avec son lien.");
    }

    // ---------- Carte publique : site, Google Earth et Google Maps ----------

    /** Position telle que l'auteur a choisi de la montrer. */
    private static function shownPosition(array $b): array
    {
        $d = self::PLACE[$b['place']];
        return ['lat' => round((float)$b['lat'], $d), 'lon' => round((float)$b['lon'], $d), 'place' => $b['place']];
    }

    /**
     * Fiche du lieu avant l'ouverture. Un nom ou une photo trahirait une position approximative : ils attendent alors l'ouverture.
     * La ville reste avec une zone de 1 km, et se cache avec une zone de 10 km, souvent plus grande qu'elle.
     * Dans ces limites, l'auteur montre ou cache chacun des trois. Google Earth demande une adresse fixe pour la photo ; une bouteille privée n'en a pas.
     */
    private function shownPlace(array $b): array
    {
        $exact = $b['place'] === 'exacte';
        $see = fn(string $k): bool => in_array($k, self::shown($b), true);
        return ['spot' => $exact && $see('spot') ? $b['spot'] : '', 'city' => $b['place'] !== 'region' && $see('city') ? $b['city'] : '',
            'cover' => !$exact || $b['cover'] === null || !$see('cover') ? null : ($b['visibility'] === 'publique' ? "/api/carte/{$b['id']}/photo" : $this->url($b['cover']))];
    }

    /** Fiche du lieu complète, pour qui a ouvert la bouteille. */
    private function wholePlace(array $b): array { return ['spot' => $b['spot'], 'city' => $b['city'], 'cover' => $b['cover'] === null ? null : $this->url($b['cover'])]; }

    // ---------- Visible ou caché, élément par élément ----------
    // shown : titre, signature, nom du lieu, ville, photo du lieu. veil : morceaux du message. files_shown : photos, voix et vidéos.
    // Un élément qu'aucun des trois ne montre est caché : il ne quitte le serveur qu'à l'ouverture.

    /**
     * Ce que l'auteur laisse voir, lu dans une demande. `parts` : le message entier, découpé en morceaux visibles ou cachés.
     * Une app plus ancienne n'envoie que preview et shown : tant qu'elle ne les change pas, les choix faits ailleurs restent.
     * @param ?array $cur bouteille déjà enregistrée
     * @return array{preview: string, shown: string, veil: ?string, files_shown: ?string}
     */
    private static function visibleIn(array $in, string $body, ?array $cur): array
    {
        $shown = $in['shown'] ?? ($cur === null ? ['title', 'from'] : self::shown($cur));
        if (!is_array($shown) || array_filter($shown, fn(mixed $k): bool => !in_array($k, self::SHOWN, true))) throw new ApiError(422, 'apercu', 'Aperçu inconnu.');
        $files = $in['files_shown'] ?? null;
        if ($files !== null && (!is_array($files) || count($files) > 5 || array_filter($files, fn(mixed $f): bool => !is_string($f) || !preg_match('/^[A-Za-z0-9-]{8,64}$/', $f)))) throw new ApiError(422, 'apercu', 'Aperçu inconnu.');
        // Une app plus ancienne ignore que le nom du lieu et la ville peuvent se cacher.
        if ($files === null) $shown = array_merge($shown, $cur === null ? ['spot', 'city'] : array_intersect(['spot', 'city'], self::shown($cur)));
        $files = $files === null ? $cur['files_shown'] ?? null : json_encode(array_values($files));
        $preview = array_key_exists('preview', $in) ? self::text($in, 'preview', self::PREVIEW) : ($cur['preview'] ?? '');
        $whole = in_array('body', $shown, true);
        $parts = $in['parts'] ?? null;
        if ($parts === null) {
            $same = $cur !== null && $cur['body'] === $body && $cur['preview'] === $preview && in_array('body', self::shown($cur), true) === $whole;
            $veil = $same ? $cur['veil'] : null;
        } else {
            $veil = self::veilOf($parts, $body);
            $whole = $body !== '' && !array_filter($veil, fn(array $p): bool => (bool)$p[0]);
            $lead = self::lead(['body' => $body, 'veil' => json_encode($veil), 'preview' => '']);
            $preview = $whole ? '' : ($lead === '' ? $preview : (mb_strlen($lead) > self::PREVIEW ? mb_substr($lead, 0, self::PREVIEW - 1) . '…' : $lead));
            $shown = $whole ? [...$shown, 'body'] : array_diff($shown, ['body']);
            $veil = json_encode($veil);
        }
        return ['preview' => $preview, 'shown' => implode(',', array_intersect(self::SHOWN, $shown)), 'veil' => $veil, 'files_shown' => $files];
    }

    /** Morceaux reçus, ramenés à [caché, longueur] sur le message tel qu'il est gardé, sans les blancs du bord. */
    private static function veilOf(mixed $parts, string $body): array
    {
        $bad = new ApiError(422, 'apercu', 'Le message et ses parties cachées ne correspondent pas. Recharge la page.');
        if (!is_array($parts) || count($parts) > self::PARTS) throw $bad;
        $all = '';
        foreach ($parts as $p) {
            if (!is_array($p) || !is_string($p['text'] ?? null) || !is_bool($p['hidden'] ?? null)) throw $bad;
            $all .= $p['text'];
        }
        if (!mb_check_encoding($all, 'UTF-8') || trim($all) !== $body) throw $bad;
        $skip = mb_strlen($all) - mb_strlen(ltrim($all));
        $left = mb_strlen($body);
        $out = [];
        foreach ($parts as $p) {
            $n = mb_strlen($p['text']);
            $cut = min($skip, $n);
            $skip -= $cut;
            $n = min($n - $cut, $left);
            $left -= $n;
            if ($n === 0) continue;
            $last = array_key_last($out);
            if ($last !== null && $out[$last][0] === (int)$p['hidden']) $out[$last][1] += $n; else $out[] = [(int)$p['hidden'], $n];
        }
        return $out;
    }

    /** Le message en morceaux, pour son auteur. Null : bouteille d'avant ce choix. */
    private static function parts(array $b): ?array
    {
        if ($b['veil'] === null) return null;
        $at = 0;
        $out = [];
        foreach (json_decode($b['veil'], true) as [$hidden, $n]) {
            $out[] = ['text' => mb_substr($b['body'], $at, $n), 'hidden' => (bool)$hidden];
            $at += $n;
        }
        return $out;
    }

    /** Les mêmes morceaux avant l'ouverture : un passage caché y garde sa place, jamais son texte ni sa longueur. */
    private static function veiled(array $b): ?array
    {
        $parts = self::parts($b);
        return $parts === null ? null : array_map(fn(array $p): array => $p['hidden'] ? ['text' => ''] + $p : $p, $parts);
    }

    /** Texte lisible avant l'ouverture, d'un seul tenant : pour Google, Google Earth, la recherche et les apps 12 et précédentes. */
    private static function lead(array $b): string
    {
        $parts = self::parts($b);
        if ($parts === null || !array_filter($parts, fn(array $p): bool => !$p['hidden'] && trim($p['text']) !== '')) return $b['preview'];
        return trim((string)preg_replace('/\s*\x00\s*/u', ' … ', implode('', array_map(fn(array $p): string => $p['hidden'] ? "\0" : str_replace("\0", '', $p['text']), $parts))));
    }

    /** @return string[] */
    private static function filesShown(array $b): array { return json_decode($b['files_shown'] ?? '[]', true); }

    /** Fichiers que l'auteur laisse voir avant l'ouverture. */
    private function filesBefore(array $b): array
    {
        $ids = self::filesShown($b);
        return $ids === [] ? [] : array_values(array_filter($this->files($b['id']), fn(array $f): bool => in_array($f['id'], $ids, true)));
    }

    /** @return string[] éléments que l'auteur laisse visibles sur la carte */
    private static function shown(array $b): array { return $b['shown'] === '' ? [] : explode(',', $b['shown']); }

    private const COVER = '(SELECT MIN(m.id) FROM media m WHERE m.bottle_id = b.id AND m.cover = 1 AND m.ready = 1) AS cover';
    private const ON_MAP = 'SELECT b.*, u.name, ' . self::COVER . " FROM bottles b JOIN users u ON u.id = b.user_id
        WHERE b.visibility = 'publique' AND b.thrown_at IS NOT NULL AND b.suspended = 0 AND b.held = 0 AND u.blocked = 0 AND (b.expires_at IS NULL OR b.expires_at > ?)";

    /** Bouteilles de la carte pour cette personne : un blocage les cache dans les deux sens. $more vient du code, jamais d'une demande. */
    private function seen(?array $user, string $more, array $args = []): array
    {
        $who = $user['id'] ?? '';
        return $this->store->all(self::ON_MAP . ' AND NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.user_id = ? AND k.blocked_id = b.user_id) OR (k.user_id = b.user_id AND k.blocked_id = ?)) ' . $more,
            [self::iso(($this->clock)()), $who, $who, ...$args]);
    }

    /** Publique que chacun peut ouvrir sans se déplacer, si l'auteur l'a choisi. */
    private static function anywhere(array $b): bool { return $b['visibility'] === 'publique' && !$b['once'] && (int)$b['reach'] === 0; }
    /** Où se lit la partie cachée, pour Google et Google Earth. */
    public static function where(int $reach): string { return $reach === 0 ? 'Le reste du message se lit de partout, sur Bottle Earth.' : 'Le reste du message se lit sur place, à moins de ' . self::metres($reach) . '.'; }

    private function onMap(string $id, ?array $user): array
    {
        return $this->seen($user, 'AND b.id = ?', [$id])[0] ?? throw new ApiError(404, 'introuvable', "Cette bouteille n'est plus sur la carte.");
    }

    /**
     * Ouvre une bouteille publique pour une personne qui se trouve sur place. La position reçue n'est pas conservée.
     * La distance n'est annoncée que si le point publié est exact : sinon, trois essais suffiraient à le calculer.
     */
    private function openOnSite(array $b, array $in, string $ip, ?array $user): array
    {
        $now = ($this->clock)();
        $id = $b['id'];
        // Déjà trouvée par cette personne, ou écrite par elle : elle se relit de n'importe où, sans compter une nouvelle fois.
        $receipt = self::text($in, 'receipt', 64);
        $find = $this->findOf($id, $receipt, $user);
        if ($find !== null) return $this->opened($b, $receipt, $find, $user);
        $lat = self::coord($in, 'lat', 90);
        $lon = self::coord($in, 'lon', 180);
        $acc = $in['accuracy'] ?? 0;
        $any = self::anywhere($b);
        if ((!$any && ($lat === null || $lon === null)) || (!is_int($acc) && !is_float($acc)) || $acc < 0) throw new ApiError(422, 'position', 'Position illisible.');
        if (!$this->store->allow('open:' . $this->hash('ip', $ip), 40, 3600, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop d\'essais. Réessaie dans une heure.');
        $this->checkStep($b, $in, $user);
        if ($b['arrives_at'] > self::iso($now)) throw new ApiError(409, 'pas_encore', "Cette bouteille n'est pas encore ouvrable.");
        $d = $lat === null || $lon === null ? INF : self::distance($lat, $lon, (float)$b['lat'], (float)$b['lon']);
        // Ouverte sans être sur place : elle ne compte ni dans les pays ni dans les kilomètres du carnet de bord.
        $far = $any && $d > 100 + min((float)$acc, self::MAX_ACCURACY);
        if (!$any && $d > (int)$b['reach'] + min((float)$acc, self::MAX_ACCURACY)) {
            throw new ApiError(403, 'trop_loin', $b['place'] === 'exacte'
                ? 'Tu es encore à ' . ($d < 1000 ? round($d) . ' m' : number_format($d / 1000, 1, ',', ' ') . ' km') . ' de la bouteille.'
                : "La bouteille n'est pas à cet endroit. Cherche encore dans la zone.");
        }
        if ($user !== null && $user['id'] === $b['user_id']) return $this->opened($b, '', null, $user);
        $at = $this->passedAt($in, $now);
        if ($user !== null && !$far) $this->checkSpeed($user, $b, $at);
        // Une seule requête compte et réserve : pour une bouteille unique, un seul arrivant peut passer.
        if ($this->store->run('UPDATE bottles SET found = found + 1, opened_at = COALESCE(opened_at, ?), news = COALESCE(news, ?) WHERE id = ? AND (once = 0 OR found = 0)', [self::iso($now), self::iso($now), $id]) !== 1) {
            throw new ApiError(410, 'deja_prise', "Quelqu'un l'a ouverte avant toi. Cette bouteille était unique.");
        }
        // L'appareil propose son reçu : s'il ne reçoit pas la réponse, il rouvre la même découverte en réessayant.
        if (!preg_match('/^[A-Za-z0-9_-]{32,64}$/', $receipt)) $receipt = self::secret();
        $this->store->run('INSERT INTO finds (id, token_hash, bottle_id, user_id, name, note, lat, lon, far, found_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [bin2hex(random_bytes(16)), $this->hash('find', $receipt), $id, $user['id'] ?? null, '', '', $b['lat'], $b['lon'], (int)$far, self::iso($at)]);
        $this->ring($b, ['Ta bouteille est trouvée', 'Your bottle was found'], ['vient d\'être ouverte sur place.', 'was just opened on the spot.']);
        return $this->opened($b, $receipt, null, $user, $far);
    }

    /** Heure du passage : l'app la joint quand la bouteille a été ouverte sans réseau, puis validée plus tard. */
    private function passedAt(array $in, int $now): int
    {
        $t = is_string($in['at'] ?? null) ? strtotime($in['at']) : false;
        return $t !== false && $t <= $now && $t > $now - 180 * 86400 ? $t : $now;
    }

    /** Refuse une découverte qui demanderait d'aller plus vite qu'un avion depuis une autre du même compte. N'arrête pas quelqu'un de décidé, seulement les applications qui changent la position. */
    private function checkSpeed(array $user, array $b, int $at): void
    {
        foreach ($this->store->all('SELECT lat, lon, found_at FROM finds WHERE user_id = ? AND far = 0 AND found_at > ? AND found_at < ?', [$user['id'], self::iso($at - 86400), self::iso($at + 86400)]) as $f) {
            $km = self::distance((float)$f['lat'], (float)$f['lon'], (float)$b['lat'], (float)$b['lon']) / 1000;
            if ($km > self::FAR_KM && $km > self::MAX_KMH * abs($at - strtotime($f['found_at'])) / 3600) throw new ApiError(409, 'trop_vite', 'Tu viens d\'ouvrir une bouteille très loin d\'ici. Réessaie plus tard.');
        }
    }

    /** Une étape de parcours ne s'ouvre qu'après la précédente, prouvée par le compte ou par le reçu de l'appareil. */
    private function checkStep(array $b, array $in, ?array $user): void
    {
        if ($b['after_id'] === null || ($user !== null && $user['id'] === $b['user_id'])) return;
        if ($this->findOf($b['after_id'], self::text($in, 'previous', 64), $user) === null) throw new ApiError(403, 'parcours', "Trouve d'abord l'étape précédente du parcours.");
    }

    /** Indices débloqués à la distance où se trouve la personne, et distance du prochain. La distance se mesure depuis la zone montrée sur la carte. */
    /** Réglage de la carte des environs. Null : celui de départ, 1 km avec tout. */
    private static function guide(mixed $g): ?string
    {
        if ($g === null) return null;
        $show = is_array($g) ? $g['show'] ?? null : null;
        if (!is_array($show) || !in_array($g['r'] ?? null, self::GUIDE_R, true) || array_filter($show, fn(mixed $s): bool => !in_array($s, self::GUIDE_SHOW, true))) throw new ApiError(422, 'guide', 'Réglage de la carte illisible.');
        return json_encode(['r' => $g['r'], 'show' => array_values(array_intersect(self::GUIDE_SHOW, $show))]);
    }
    private static function guideOf(array $b): array { return $b['guide'] === null ? ['r' => 1000, 'show' => self::GUIDE_SHOW] : json_decode($b['guide'], true); }

    /** Carte des environs, dessinée une fois autour du point montré, jamais du vrai point, puis gardée. */
    private function planOf(array $b): array
    {
        $g = self::guideOf($b);
        $p = self::shownPosition($b);
        $r = $g['r'] + self::ZONE[$b['place']];
        $k = "{$p['lat']},{$p['lon']},$r," . implode('+', $g['show']);
        $kept = $this->store->one('SELECT k, data FROM plans WHERE bottle_id = ?', [$b['id']]);
        if ($kept !== null && $kept['k'] === $k) return json_decode($kept['data'], true);
        if ($this->plan === null || !$this->store->allow('plan:' . $b['id'], 6, 3600, ($this->clock)())) throw new ApiError(503, 'plan', 'La carte des environs n\'est pas encore prête. Réessaie plus tard.');
        try {
            $plan = ($this->plan)($p['lat'], $p['lon'], (float)$r, $g['show']);
        } catch (RuntimeException $e) {
            error_log('bouteille-ocean, carte des environs : ' . $e->getMessage());
            throw new ApiError(503, 'plan', 'La carte des environs n\'est pas encore prête. Réessaie plus tard.');
        }
        $this->store->run('DELETE FROM plans WHERE bottle_id = ?', [$b['id']]);
        try { $this->store->run('INSERT INTO plans (bottle_id, k, data) VALUES (?, ?, ?)', [$b['id'], $k, json_encode($plan, JSON_UNESCAPED_UNICODE)]); } catch (PDOException) { /* deux demandes au même moment : l'autre vient de la garder */ }
        return $plan;
    }

    /** Tracé que la personne choisit de montrer à l'auteur, une fois la bouteille ouverte. Une liste vide le retire. Hors des environs, rien n'est gardé : son départ ne regarde qu'elle. */
    private function saveTrail(array $b, array $in, ?array $user): array
    {
        $find = $this->findOf($b['id'], self::text($in, 'receipt', 64), $user) ?? throw new ApiError(403, 'pas_ouverte', 'Ouvre d\'abord la bouteille.');
        $points = $in['points'] ?? null;
        if (!is_array($points) || !array_is_list($points) || count($points) > self::TRAIL_POINTS) throw new ApiError(422, 'trace', 'Tracé illisible.');
        $p = self::shownPosition($b);
        $r = self::guideOf($b)['r'] + self::ZONE[$b['place']];
        $kept = [];
        foreach ($points as $q) {
            if (!is_array($q) || !array_is_list($q) || count($q) !== 2 || array_filter($q, fn(mixed $n): bool => !is_int($n) && !is_float($n)) || abs($q[0]) > 90 || abs($q[1]) > 180) throw new ApiError(422, 'trace', 'Tracé illisible.');
            if (self::distance((float)$q[0], (float)$q[1], $p['lat'], $p['lon']) <= $r) $kept[] = [round($q[0], 5), round($q[1], 5)];
        }
        $this->store->run('UPDATE finds SET trail = ? WHERE id = ?', [$kept ? json_encode($kept) : null, $find['id']]);
        return ['points' => count($kept)];
    }

    /** Tracés montrés à l'auteur, sans rien dire d'autre de la personne. */
    private function trailsOf(array $b): array
    {
        return array_map(fn(array $f): array => ['found_at' => $f['found_at'], 'points' => json_decode($f['trail'], true)],
            $this->store->all('SELECT found_at, trail FROM finds WHERE bottle_id = ? AND trail IS NOT NULL ORDER BY found_at DESC, id LIMIT 20', [$b['id']]));
    }

    private function hintsNear(array $b, array $in, string $ip, ?array $user): array
    {
        $now = ($this->clock)();
        $lat = self::coord($in, 'lat', 90);
        $lon = self::coord($in, 'lon', 180);
        if ($lat === null || $lon === null) throw new ApiError(422, 'position', 'Position illisible.');
        if (!$this->store->allow('hints:' . $this->hash('ip', $ip), 300, 3600, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie plus tard.');
        $this->checkStep($b, $in, $user);
        $p = self::shownPosition($b);
        $d = max(0, self::distance($lat, $lon, $p['lat'], $p['lon']) - self::ZONE[$b['place']]);
        $all = json_decode($b['hints'], true);
        $next = array_filter($all, fn(array $h): bool => $h['m'] < $d);
        return ['hints' => array_values(array_filter($all, fn(array $h): bool => $h['m'] >= $d)), 'next' => $next ? max(array_column($next, 'm')) : null];
    }

    /** Recherche d'une adresse, ou lien court de Google Maps à ouvrir. En POST : les mots cherchés n'entrent dans aucun journal d'adresses. */
    private function places(array $in, string $ip): array
    {
        $now = ($this->clock)();
        $link = is_string($in['link'] ?? null) ? trim($in['link']) : '';
        $q = $link === '' ? self::text($in, 'q', 200) : '';
        if ($link === '' ? mb_strlen($q) < 3 : !Lieux::isShort($link)) throw new ApiError(422, 'recherche', 'Écris une adresse, une ville ou un lieu.');
        if (!$this->store->allow('lieux:' . $this->hash('ip', $ip), 200, 3600, $now) || !$this->store->allow('lieux', self::PLACES_A_DAY, 86400, $now)) throw new ApiError(429, 'recherches', 'Trop de recherches pour le moment. Touche la carte, ou colle des coordonnées.');
        if ($link !== '') return ['url' => $this->places->open($link) ?? throw new ApiError(404, 'lien', "Ce lien ne donne pas d'endroit. Écris plutôt l'adresse.")];
        try {
            return ['places' => $this->places->find($q, ($in['lang'] ?? 'fr') === 'fr' ? 'fr' : 'en')];
        } catch (RuntimeException $e) {
            error_log('bouteille-ocean: ' . $e->getMessage());
            throw new ApiError(503, 'recherche', "La recherche d'adresse ne répond pas. Touche la carte, ou colle un lien Google Maps.");
        }
    }

    /** Itinéraire jusqu'à la position montrée sur la carte, jamais jusqu'au vrai point d'une zone. */
    private function routeTo(string $id, array $in, string $ip, ?array $user): array
    {
        $now = ($this->clock)();
        if ($this->itinerary === null) throw new ApiError(404, 'itineraire', "L'itinéraire n'est pas disponible ici. Ouvre Google Maps.");
        $lat = self::coord($in, 'lat', 90);
        $lon = self::coord($in, 'lon', 180);
        if ($lat === null || $lon === null) throw new ApiError(422, 'position', 'Position illisible.');
        $b = $this->onMap($id, $user);
        $this->checkStep($b, $in, $user);
        if (!$this->store->allow('route:' . $this->hash('ip', $ip), 30, 3600, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie plus tard.');
        if (!$this->store->allow('routes', self::ROUTES_A_DAY, 86400, $now)) throw new ApiError(429, 'itineraires', "Plus d'itinéraire pour aujourd'hui. Ouvre Google Maps.");
        try {
            $r = ($this->itinerary)(['lat' => $lat, 'lon' => $lon], self::shownPosition($b), ($in['walk'] ?? false) === true);
        } catch (RuntimeException $e) {
            error_log('bouteille-ocean: ' . $e->getMessage());
            throw new ApiError(503, 'itineraire', "L'itinéraire ne se calcule pas pour l'instant. Ouvre Google Maps.");
        }
        return $r ?? throw new ApiError(404, 'sans_chemin', "Aucun chemin connu jusqu'à cet endroit. Suis plutôt la flèche.");
    }

    /** Phrase à découvrir reçue, prête à garder ; null : aucune. */
    private static function phrase(mixed $p): ?string
    {
        if ($p === null) return null;
        if (!is_array($p) || !is_int($p['m'] ?? null) || $p['m'] < 50 || $p['m'] > 100_000 || !in_array($p['by'] ?? null, ['lettres', 'mots'], true)) throw new ApiError(422, 'phrase', 'Phrase à découvrir illisible.');
        $text = self::text($p, 'text', 80);
        return $text === '' ? null : json_encode(['text' => $text, 'm' => $p['m'], 'by' => $p['by']], JSON_UNESCAPED_UNICODE);
    }
    private static function phraseOf(array $b): ?array { return $b['phrase'] === null ? null : json_decode($b['phrase'], true); }
    private static function phraseText(array $b): string { return self::phraseOf($b)['text'] ?? ''; }

    /** @return array{m: int, text: string}[] du plus loin au plus près */
    private static function hints(array $in): array
    {
        $list = $in['hints'] ?? [];
        if (!is_array($list) || count($list) > 5) throw new ApiError(422, 'indices', 'Cinq indices au plus.');
        $out = [];
        foreach ($list as $h) {
            if (!is_array($h) || !is_int($h['m'] ?? null) || $h['m'] < 50 || $h['m'] > 100_000) throw new ApiError(422, 'indices', 'Distance d\'indice invalide.');
            $text = self::text($h, 'text', 280);
            if ($text !== '') $out[] = ['m' => $h['m'], 'text' => $text];
        }
        usort($out, fn(array $a, array $b): int => $b['m'] <=> $a['m']);
        return $out;
    }

    private function opened(array $b, string $receipt, ?array $find, ?array $user, bool $far = false): array
    {
        return ['id' => $b['id'], 'num' => (int)$b['num'], 'title' => $b['title'], 'body' => $b['body'], 'phrase' => self::phraseOf($b), 'paper' => $b['paper'], 'motion' => $b['motion'], 'from' => $b['name'], 'thrown_at' => $b['thrown_at'],
            'lat' => (float)$b['lat'], 'lon' => (float)$b['lon'], 'receipt' => $receipt, 'files' => $this->files($b['id']),
            ...$this->wholePlace($b), 'relay' => (bool)$b['relay'], 'legs' => $this->legs($b, $user),
            'next' => array_map($this->card(...), $this->seen($user, 'AND b.after_id = ? ORDER BY b.thrown_at, b.id LIMIT 10', [$b['id']])),
            'far' => (bool)($find['far'] ?? $far), 'signed' => $find !== null && $find['note'] . $find['name'] !== ''];
    }

    private function findOf(string $bottleId, string $receipt, ?array $user = null): ?array
    {
        if ($receipt !== '' && ($f = $this->store->one('SELECT * FROM finds WHERE bottle_id = ? AND token_hash = ?', [$bottleId, $this->hash('find', $receipt)]))) return $f;
        return $user === null ? null : $this->store->one('SELECT * FROM finds WHERE bottle_id = ? AND user_id = ? ORDER BY found_at LIMIT 1', [$bottleId, $user['id']]);
    }

    /** @return array{array, array} la bouteille et la découverte prouvée par le reçu, sauf blocage entre les deux personnes */
    private function foundBy(string $id, array $in): array
    {
        $f = $this->findOf($id, self::text($in, 'receipt', 64)) ?? throw new ApiError(403, 'pas_trouvee', "Ouvre d'abord la bouteille.");
        return [$this->onMap($id, $f['user_id'] === null ? null : ['id' => $f['user_id']]), $f];
    }

    /**
     * Réponse à une bouteille privée, par une personne qui a son lien et sans compte. Elle n'entre pas dans un carnet de bord : personne ne s'est déplacé.
     * @return array{array, array} la bouteille et la réponse de cet appareil, créée vide au premier appel
     */
    private function answerOf(string $secret, array $in, string $ip): array
    {
        $now = ($this->clock)();
        $b = $this->bySecret($secret);
        if ($b['arrives_at'] > self::iso($now)) throw new ApiError(409, 'pas_encore', "Cette bouteille n'est pas encore ouvrable.");
        $receipt = self::text($in, 'receipt', 64);
        if (!preg_match('/^[A-Za-z0-9_-]{32,64}$/', $receipt)) throw new ApiError(422, 'receipt', 'Demande illisible.');
        $f = $this->findOf($b['id'], $receipt);
        if ($f !== null) return [$b, $f];
        if ($b['onsite']) throw new ApiError(403, 'pas_trouvee', "Ouvre d'abord la bouteille.");
        if (!$this->store->allow('reponse:' . $this->hash('ip', $ip), 20, 3600, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie plus tard.');
        if ((int)$this->store->one('SELECT COUNT(*) AS n FROM finds WHERE bottle_id = ?', [$b['id']])['n'] >= self::ANSWERS) throw new ApiError(409, 'pleine', 'Cette bouteille a déjà reçu beaucoup de réponses.');
        $this->store->run('INSERT INTO finds (id, token_hash, bottle_id, user_id, name, note, lat, lon, found_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)',
            [bin2hex(random_bytes(16)), $this->hash('find', $receipt), $b['id'], '', '', $b['lat'], $b['lon'], self::iso($now)]);
        return [$b, $this->findOf($b['id'], $receipt)];
    }

    /** Comme la bouteille privée elle-même, sa réponse n'est pas filtrée. L'auteur peut la retirer ou la signaler. */
    private function answer(string $secret, array $in, string $ip): array
    {
        // Contrôlé avant de garder quoi que ce soit.
        if (self::text($in, 'name', 60) . self::text($in, 'note', 280) === '') throw new ApiError(422, 'vide', 'Écris un mot ou ton prénom.');
        [$b, $f] = $this->answerOf($secret, $in, $ip);
        return $this->writeNote($b['id'], $f['id'], self::text($in, 'name', 60), self::text($in, 'note', 280));
    }

    private function announceForAnswer(string $secret, array $in, string $ip): array
    {
        [$b, $f] = $this->answerOf($secret, $in, $ip);
        return $this->announceWord($b, $f, $in);
    }

    /** Mot laissé dans le carnet par une personne qui a trouvé la bouteille. Un seul par découverte, lu par l'auteur seulement. */
    private function signLog(string $id, array $in): array
    {
        [, $f] = $this->foundBy($id, $in);
        $name = self::text($in, 'name', 60);
        $note = self::text($in, 'note', 280);
        self::refuse($name, $note);
        if ($name . $note === '') throw new ApiError(422, 'vide', 'Écris un mot ou ton prénom.');
        return $this->writeNote($id, $f['id'], $name, $note);
    }

    private function writeNote(string $id, string $find, string $name, string $note): array
    {
        if ($this->store->run("UPDATE finds SET name = ?, note = ? WHERE id = ? AND name = '' AND note = ''", [$name, $note, $find]) !== 1) throw new ApiError(409, 'signe', 'Tu as déjà laissé un mot.');
        $this->store->run('UPDATE bottles SET news = COALESCE(news, ?) WHERE id = ?', [self::iso(($this->clock)()), $id]);
        $this->ring($this->store->one('SELECT * FROM bottles WHERE id = ?', [$id]), ['Tu as une réponse', 'You got a reply'], ['a reçu un mot.', 'received a note.']);
        return ['ok' => true];
    }

    /** Passeport : les bouteilles trouvées par ce compte. Le titre disparaît si l'auteur a supprimé sa bouteille. */
    private function myFinds(array $user): array
    {
        $rows = $this->store->all('SELECT f.bottle_id, f.lat, f.lon, f.far, f.found_at, b.num, b.title, b.suspended, b.secret, b.recipient, b.visibility FROM finds f LEFT JOIN bottles b ON b.id = f.bottle_id WHERE f.user_id = ? ORDER BY f.found_at, f.id', [$user['id']]);
        return array_map(fn(array $f): array => ['bottle_id' => $f['bottle_id'], 'lat' => (float)$f['lat'], 'lon' => (float)$f['lon'], 'far' => (bool)$f['far'], 'found_at' => $f['found_at'],
            'num' => $f['num'] === null ? null : (int)$f['num'], 'title' => $f['suspended'] ? '' : (string)$f['title'],
            // Bouteille privée : elle n'est pas sur la carte, son lien permet de la relire à qui l'a déjà ouverte.
            'secret' => $f['visibility'] === 'privee' && !$f['suspended'] ? self::linkOf($f) : null], $rows);
    }

    /** Rattache au compte les découvertes faites avant de se connecter. */
    private function claimFinds(array $user, array $in): array
    {
        $list = $in['receipts'] ?? [];
        if (!is_array($list) || count($list) > 200) throw new ApiError(422, 'recus', 'Liste illisible.');
        foreach ($list as $t) {
            if (is_string($t)) $this->store->run('UPDATE finds SET user_id = ? WHERE token_hash = ? AND user_id IS NULL', [$user['id'], $this->hash('find', $t)]);
        }
        return ['ok' => true];
    }

    /** Seule une personne qui a ouvert la bouteille peut la faire retirer, sinon n'importe qui viderait la carte. */
    private function reportPublic(string $id, array $in, string $ip, ?array $user): array
    {
        $b = $this->onMap($id, $user);
        return $this->saveReport($b, $in, $ip, $user, $this->findOf($id, self::text($in, 'receipt', 64), $user)['id'] ?? null, false);
    }

    private static function distance(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $a = sin(deg2rad($lat2 - $lat1) / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin(deg2rad($lon2 - $lon1) / 2) ** 2;
        return 2 * 6371000 * asin(min(1, sqrt($a)));
    }

    /** Bouteilles publiques, avec seulement ce que l'auteur laisse voir. $google : seulement celles qu'il veut aussi sur Google. */
    private function publicBottles(?array $user = null, bool $google = false): array
    {
        // Les étapes suivantes d'un parcours restent hors de la carte : on les découvre en ouvrant la précédente.
        return array_map($this->card(...), $this->seen($user, 'AND b.after_id IS NULL ' . ($google ? 'AND b.google = 1 ' : '') . 'ORDER BY b.thrown_at DESC, b.id LIMIT ' . self::MAP_MAX));
    }

    /** La carte. `partial` : il y a plus de bouteilles que ce qui est donné. */
    private function map(?array $user): array
    {
        $list = $this->publicBottles($user);
        $starts = array_flip(array_column($this->store->all('SELECT DISTINCT after_id FROM bottles WHERE after_id IS NOT NULL AND thrown_at IS NOT NULL AND suspended = 0 AND held = 0'), 'after_id'));
        return ['bottles' => array_map(fn(array $b): array => ['parcours' => isset($starts[$b['id']])] + $b, $list), 'partial' => count($list) === self::MAP_MAX];
    }

    /**
     * Toutes les bouteilles depuis le début, la même réponse pour tout le monde. Les privées ne sont que comptées ; une étape de parcours aussi : sa place est à découvrir.
     * Une bouteille terminée n'est plus sur la carte : son point reste, sans titre ni auteur, et à une dizaine de kilomètres près.
     */
    private function sinceStart(): array
    {
        $now = self::iso(($this->clock)());
        $day = fn(?string $iso): int => $iso === null ? 0 : intdiv((int)strtotime($iso), 86400);
        $days = [];
        foreach ([['thrown_at', 0], ['opened_at', 1]] as [$col, $i]) {
            foreach ($this->store->all("SELECT SUBSTR($col, 1, 10) AS d, COUNT(*) AS n FROM bottles WHERE thrown_at IS NOT NULL AND suspended = 0 AND $col IS NOT NULL GROUP BY SUBSTR($col, 1, 10)") as $r) {
                $d = $day($r['d'] . 'T00:00:00Z');
                $days[$d] ??= [$d, 0, 0];
                $days[$d][$i + 1] = (int)$r['n'];
            }
        }
        ksort($days);
        $rows = $this->store->all("SELECT b.lat, b.lon, b.place, b.thrown_at, b.opened_at, b.expires_at FROM bottles b JOIN users u ON u.id = b.user_id
            WHERE b.visibility = 'publique' AND b.thrown_at IS NOT NULL AND b.suspended = 0 AND b.held = 0 AND b.after_id IS NULL AND u.blocked = 0 ORDER BY b.thrown_at DESC, b.id LIMIT " . self::SINCE_MAX);
        $points = array_map(function (array $b) use ($now, $day): array {
            $p = self::shownPosition($b);
            $over = $b['expires_at'] !== null && $b['expires_at'] <= $now;
            return [$over ? round($p['lat'], 1) : $p['lat'], $over ? round($p['lon'], 1) : $p['lon'], $day($b['thrown_at']), $day($b['opened_at'])];
        }, array_reverse($rows));
        return ['points' => $points, 'days' => array_values($days)];
    }

    /** Ce qu'une personne voit d'une bouteille avant de l'ouvrir. */
    private function card(array $b): array
    {
            $p = self::shownPosition($b);
            $see = fn(string $k, string $v): string => in_array($k, self::shown($b), true) ? $v : '';
            return ['id' => $b['id'], 'parcours' => $b['after_id'] !== null, 'num' => (int)$b['num'], 'title' => $see('title', $b['title']), 'from' => $see('from', $b['name']),
                'preview' => self::lead($b), 'parts' => self::veiled($b), 'files' => $this->filesBefore($b), 'body' => $see('body', $b['body']), 'found' => (int)$b['found'],
                'thrown_at' => $b['thrown_at'], 'arrives_at' => $b['arrives_at'], 'expires_at' => $b['expires_at'], 'once' => (bool)$b['once'], 'reach' => (int)$b['reach'],
                'google_maps' => sprintf('https://www.google.com/maps/search/?api=1&query=%.4F,%.4F', $p['lat'], $p['lon']), 'hints' => count(json_decode($b['hints'], true)),
                // La phrase part en entier avec la carte, pour se dévoiler sans réseau : site et app la montrent floue. Page::bottle et placemarks ne la donnent pas à Google.
                'phrase' => self::phraseOf($b), 'contents' => (object)json_decode($b['contents'], true)] + $this->shownPlace($b) + $p;
    }

    /** Page d'une bouteille pour les moteurs de recherche. Une étape de parcours cachée y est introuvable, comme sur la carte. La signature n'y est pas : un nom ne doit pas mener à une bouteille dans Google. */
    private function publicPage(string $id): array
    {
        $b = $this->onMap($id, null);
        if ($b['after_id'] !== null) throw new ApiError(404, 'introuvable', "Cette bouteille n'est plus sur la carte.");
        if (!$b['google']) throw new ApiError(404, 'introuvable', "Cette bouteille se lit seulement sur la carte de Bottle Earth.");
        return self::page(Page::bottle($this->card($b), $this->site));
    }

    private static function page(string $html): array { return ['__type' => 'text/html; charset=utf-8', '__raw' => $html]; }

    /**
     * Carte pour Google Earth. Aucune balise de date : elle ferait dépendre l'affichage du curseur de temps.
     * Une zone a son cercle, rangé à part, pour que le repère ne passe pas pour le vrai point.
     */
    private function placemarks(): string
    {
        $now = self::iso(($this->clock)());
        $day = fn(string $iso): string => gmdate('d/m/Y', (int)strtotime($iso));
        $icon = fn(string $id, string $file): string => "<Style id=\"$id\"><IconStyle><scale>1.2</scale><Icon><href>{$this->site}/images/$file.png</href></Icon><hotSpot x=\"0.5\" y=\"0\" xunits=\"fraction\" yunits=\"fraction\"/></IconStyle></Style>";
        $out = '<Document><name>Bottle Earth</name><open>1</open>' . $icon('bouteille', 'repere') . $icon('prise', 'repere-trouve')
            . '<Style id="zone"><LineStyle><color>ff4f3a06</color><width>3</width></LineStyle><PolyStyle><color>4d47d4ff</color></PolyStyle></Style>';
        $zones = '';
        foreach ($this->publicBottles(google: true) as $b) {
            $name = 'Bouteille n°' . $b['num'] . ($b['title'] !== '' ? ' · ' . $b['title'] : '');
            $gone = $b['once'] && $b['found'] > 0;
            $state = $gone ? 'Bouteille unique, déjà ouverte.' : ($b['arrives_at'] > $now ? "S'ouvre à partir du " . $day($b['arrives_at']) . '.' : ($b['once'] ? 'Bouteille unique : seule la première personne sur place pourra l\'ouvrir.' : ''));
            // Google Earth lit cette bulle comme du HTML : chaque texte d'auteur y est échappé une fois de plus.
            $lines = array_filter([$b['body'] !== '' ? $b['body'] : $b['preview'], implode(', ', array_filter([$b['spot'], $b['city']], fn(string $t): bool => $t !== '')), $state,
                $b['body'] !== '' || $gone ? '' : self::where($b['reach']),
                $b['expires_at'] === null ? '' : 'Elle disparaît le ' . $day($b['expires_at']) . '.',
                ($b['from'] !== '' ? "Jetée par {$b['from']}" : 'Jetée') . ' le ' . $day($b['thrown_at']) . ($b['place'] === 'exacte' ? '' : '. Position approximative : la bouteille est quelque part dans le cercle') . '.'], fn(string $t): bool => $t !== '');
            $about = ($b['cover'] === null ? '' : "<p><img src=\"{$this->site}{$b['cover']}\" alt=\"\" width=\"320\"></p>")
                . implode('', array_map(fn(string $t): string => '<p>' . nl2br(self::xml($t), false) . '</p>', $lines))
                . sprintf('<p><a href="%s/carte/%s">Ouvrir la bouteille</a><br><a href="%s">%s</a></p>', $this->site, $b['id'],
                    self::xml(sprintf('https://www.google.com/maps/dir/?api=1&destination=%.4F,%.4F', $b['lat'], $b['lon'])), $b['place'] === 'exacte' ? 'Itinéraire' : 'Itinéraire vers la zone');
            $out .= '<Placemark><name>' . self::xml($name) . '</name><description>' . self::xml($about) . '</description><styleUrl>#' . ($gone ? 'prise' : 'bouteille') . '</styleUrl>'
                . sprintf('<Point><coordinates>%.4F,%.4F,0</coordinates></Point></Placemark>', $b['lon'], $b['lat']);
            if (self::ZONE[$b['place']]) $zones .= '<Placemark><name>' . self::xml("Zone de la bouteille n°{$b['num']}") . '</name><styleUrl>#zone</styleUrl><Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>'
                . self::circle($b['lat'], $b['lon'], self::ZONE[$b['place']]) . '</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>';
        }
        return $out . ($zones === '' ? '' : "<Folder><name>Zones approximatives</name>$zones</Folder>") . '</Document>';
    }

    /** Cercle au sol, fermé, en coordonnées KML. */
    private static function circle(float $lat, float $lon, float $m): string
    {
        $a = deg2rad($lat);
        $d = $m / 6371000;
        $out = [];
        for ($i = 0; $i <= 36; $i++) {
            $t = 2 * M_PI * ($i % 36) / 36;
            $b = asin(sin($a) * cos($d) + cos($a) * sin($d) * cos($t));
            $out[] = sprintf('%.5F,%.5F,0', $lon + rad2deg(atan2(sin($t) * sin($d) * cos($a), cos($d) - sin($a) * sin($b))), rad2deg($b));
        }
        return implode(' ', $out);
    }

    public static function metres(int $m): string { return $m < 1000 ? "$m m" : intdiv($m, 1000) . ' km'; }

    /** Fichier à ouvrir une seule fois dans Google Earth pour ordinateur, qui relit ensuite la carte toutes les 10 minutes. */
    private function networkLink(): string
    {
        return '<NetworkLink><name>Bottle Earth</name><open>1</open><Link><href>' . self::xml($this->site . '/api/carte.kml')
            . '</href><refreshMode>onInterval</refreshMode><refreshInterval>600</refreshInterval></Link></NetworkLink>';
    }

    private static function kml(string $inner): array
    {
        return ['__type' => 'application/vnd.google-earth.kml+xml', '__raw' => '<?xml version="1.0" encoding="UTF-8"?>' . "\n<kml xmlns=\"http://www.opengis.net/kml/2.2\">$inner</kml>\n"];
    }

    /** Échappe le texte et retire les caractères de contrôle, interdits en XML. */
    private static function xml(string $t): string
    {
        return htmlspecialchars((string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $t), ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }

    /** La personne qui a reçu le lien secret signale : elle est retirée tout de suite, en attente d'une décision. */
    private function report(string $secret, array $in, string $ip, ?array $user): array
    {
        return $this->saveReport($this->bySecret($secret), $in, $ip, $user, null, true);
    }

    /**
     * $direct : la personne a reçu ce contenu, un seul signalement le retire. Sinon, $opener est sa découverte si elle a ouvert la bouteille :
     * un motif grave suffit alors, ou plusieurs personnes. Avec $find, c'est un mot du carnet qui est signalé, pas la bouteille.
     */
    private function saveReport(array $b, array $in, string $ip, ?array $user, ?string $opener, bool $direct, ?string $find = null): array
    {
        $now = ($this->clock)();
        if (!$this->store->allow('report:' . $this->hash('ip', $ip), 10, 3600, $now)) throw new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie plus tard.');
        $reason = self::text($in, 'reason', 500);
        $kind = self::text($in, 'kind', 10);
        // Les premières apps n'envoient pas de motif et annoncent un retrait : elles gardent ce comportement.
        $grave = $kind === '' || in_array($kind, self::GRAVES, true);
        if (!isset(self::MOTIFS[$kind])) $kind = 'autre';
        // Une même connexion ne compte qu'une fois par bouteille et par jour.
        $who = $opener !== null && $this->store->allow('avis:' . $this->hash('ip', $b['id'] . $ip), 1, 86400, $now) ? $opener : null;
        $this->store->run('INSERT INTO reports (id, bottle_id, find_id, reason, created_at, kind, user_id, who) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [bin2hex(random_bytes(16)), $b['id'], $find, $reason, self::iso($now), $kind, $user['id'] ?? null, $who]);
        $removed = $find !== null;
        if ($find !== null) $this->store->run('UPDATE finds SET suspended = 1 WHERE id = ?', [$find]);
        elseif ($b['reviewed_at'] === null) {
            // Trois retraits par jour et par connexion : au-delà, c'est la modération qui décide.
            $removed = $direct
                || ($opener !== null && $grave && $this->store->allow('retrait:' . $this->hash('ip', $ip), 3, 86400, $now))
                || (int)$this->store->one('SELECT COUNT(DISTINCT who) AS n FROM reports WHERE bottle_id = ? AND find_id IS NULL AND closed_at IS NULL', [$b['id']])['n'] >= self::ENOUGH;
            // Deux signalements simultanés : l'auteur n'est prévenu qu'une fois.
            if ($removed && $this->store->run('UPDATE bottles SET suspended = 1, motif = ? WHERE id = ? AND suspended = 0', [$kind, $b['id']]) === 1) {
                $this->tell($b['user_id'], ['Ta bouteille est retirée en attendant une vérification', 'Your bottle is removed while it is being reviewed'], [
                    self::named($b)[0] . " a été signalée. Elle est retirée automatiquement, le temps qu'une personne la vérifie.\n\nMotif du signalement : " . self::MOTIFS[$kind],
                    self::named($b)[1] . " has been reported. It is removed automatically until a person has reviewed it.\n\nReason for the report: " . self::MOTIFS_EN[$kind]], true);
            }
        }
        [$what, $e] = $find === null ? ['Une bouteille', 'e'] : ["Le mot laissé dans une bouteille", ''];
        $this->tellModerator($find === null ? 'Bouteille signalée' : 'Mot signalé dans une bouteille',
            "$what a été signalé$e" . ($removed ? " et retiré$e en attendant ta décision" : ', toujours visible') . ".\n\nMotif : " . self::MOTIFS[$kind] . ($reason === '' ? '' : "\n$reason"));
        return ['ok' => true, 'removed' => $removed];
    }

    /** @return array{string, string} en français, puis en anglais */
    private static function named(array $b): array
    {
        return $b['title'] !== '' ? ["Ta bouteille « {$b['title']} »", "Your bottle “{$b['title']}”"] : ["Ta bouteille n° {$b['num']}", "Your bottle no. {$b['num']}"];
    }

    /**
     * E-mail à un compte sur une mesure qui le concerne, dans sa langue. Avec $appeal, il explique comment la contester.
     * @param array{string, string} $subject en français, puis en anglais
     * @param array{string, string} $text de même
     */
    private function tell(?string $userId, array $subject, array $text, bool $appeal = false): bool
    {
        $u = $userId === null ? null : $this->store->one('SELECT email, lang FROM users WHERE id = ?', [$userId]);
        if ($u === null || self::isPhone($u['email'])) return false;
        $i = $u['lang'] === 'en' ? 1 : 0;
        $more = !$appeal ? '' : [
            "\n\nTu n'es pas d'accord ? Écris à {$this->contact} en expliquant pourquoi : une personne relira ta demande. Tu peux aussi saisir la justice.\nRègles : {$this->site}/conditions",
            "\n\nDon't agree? Write to {$this->contact} and explain why: a person will review your request. You can also go to court.\nRules: {$this->site}/conditions"][$i];
        return ($this->mail)($u['email'], $subject[$i], "{$text[$i]}$more\n");
    }

    private function tellModerator(string $subject, string $text): void
    {
        if ($this->contact !== '') ($this->mail)($this->contact, $subject, "$text\n\nPour décider : {$this->site}/moderation\n");
    }

    // ---------- Modération : réservée aux adresses choisies dans les secrets ----------

    private function isAdmin(array $user): bool { return in_array($user['email'], $this->adminEmails, true); }

    private function moderate(array $user, string $method, string $path, array $in): array
    {
        // Même réponse que pour une adresse inconnue : la page n'existe pas pour les autres.
        if (!$this->isAdmin($user)) throw new ApiError(404, 'introuvable', 'Adresse inconnue.');
        if ($method === 'GET' && $path === '/moderation') return $this->toModerate();
        if ($method === 'GET' && $path === '/moderation/bouteilles') return $this->allPublic();
        if ($path === '/moderation/invitation' && in_array($method, ['GET', 'POST'], true)) return $this->shareInvitation($method === 'POST');
        if ($path === '/moderation/invitation' && $method === 'PUT') return $this->setInstall($in);
        if ($path === '/moderation/voyage') {
            if ($method === 'PUT') $this->publishTrip($user, $in);
            if ($method === 'DELETE') $this->store->remember('voyage', '');
            if (in_array($method, ['GET', 'PUT', 'DELETE'], true)) return $this->tripDates($user);
        }
        if ($method === 'POST' && preg_match('#^/moderation/(bouteilles|mots)/([A-Za-z0-9-]{8,64})$#', $path, $m)) {
            $this->decide($user, $m[1] === 'mots', $m[2], $in);
            return ['ok' => true];
        }
        if ($method === 'POST' && preg_match('#^/moderation/comptes/([a-f0-9]{32})$#', $path, $m) && is_bool($in['blocked'] ?? null)) {
            $who = $this->store->one('SELECT * FROM users WHERE id = ?', [$m[1]]) ?? throw new ApiError(404, 'introuvable', "Ce compte n'existe plus.");
            if ($this->isAdmin($who)) throw new ApiError(409, 'moderateur', 'Un compte de modération ne se bloque pas.');
            $this->store->run('UPDATE users SET blocked = ? WHERE id = ?', [(int)$in['blocked'], $who['id']]);
            $this->trail($user, $in['blocked'] ? 'bloquer' : 'debloquer', 'compte', '', $who['id'], $in['blocked'] ? $this->motif($in) : '');
            if ($in['blocked']) {
                $this->store->run('DELETE FROM sessions WHERE user_id = ?', [$who['id']]);
                $this->tell($who['id'], ['Ton compte est bloqué', 'Your account is blocked'], [
                    "Ton compte Bottle Earth est bloqué par décision de la modération : tes bouteilles ne sont plus visibles et tu ne peux plus te connecter.\n\nMotif : " . self::DECISIONS[$this->motif($in)] . "\n\nPour faire effacer ce compte et ses données, écris à la même adresse.",
                    "Your Bottle Earth account has been blocked by the moderators: your bottles are no longer visible and you can no longer sign in.\n\nReason: " . self::DECISIONS_EN[$this->motif($in)] . "\n\nTo have this account and its data erased, write to the same address."], true);
            } elseif ($who['blocked']) $this->tell($who['id'], ['Ton compte est débloqué', 'Your account is unblocked'], ['Tu peux de nouveau te connecter à Bottle Earth, et tes bouteilles sont de retour.', 'You can sign in to Bottle Earth again, and your bottles are back.']);
            return ['ok' => true];
        }
        throw new ApiError(404, 'introuvable', 'Adresse inconnue.');
    }

    private function motif(array $in, string $else = 'autre'): string { return isset(self::DECISIONS[$in['motif'] ?? '']) ? $in['motif'] : ($else === '' ? 'autre' : $else); }

    /** Note qui a décidé quoi, sans recopier le contenu supprimé. */
    private function trail(array $by, string $action, string $item, string $label, ?string $author, string $motif): void
    {
        $this->insert('decisions', ['id' => bin2hex(random_bytes(16)), 'at' => self::iso(($this->clock)()), 'by_id' => $by['id'], 'action' => $action, 'item' => $item, 'label' => $label, 'author_id' => $author, 'motif' => $motif]);
    }

    /** Garde ou supprime une bouteille ou un mot, puis prévient son auteur et les comptes qui l'avaient signalé. */
    private function decide(array $by, bool $note, string $id, array $in): void
    {
        $x = $this->store->one($note ? 'SELECT f.*, b.title, b.num FROM finds f JOIN bottles b ON b.id = f.bottle_id WHERE f.id = ?' : 'SELECT * FROM bottles WHERE id = ?', [$id]) ?? throw new ApiError(404, 'introuvable', "Ce contenu n'existe plus.");
        $keep = match ($in['action'] ?? null) { 'garder' => true, 'supprimer' => false, default => throw new ApiError(422, 'action', 'Décision inconnue.') };
        $now = self::iso(($this->clock)());
        $open = 'closed_at IS NULL AND ' . ($note ? 'find_id = ?' : 'bottle_id = ? AND find_id IS NULL');
        $reports = $this->store->all("SELECT kind, user_id FROM reports WHERE $open ORDER BY created_at, id", [$id]);
        // Une bouteille privée que personne n'a signalée, ou un brouillon, reste hors de portée de la modération.
        if (!$note && !$reports && !$x['suspended'] && !$x['held'] && ($x['visibility'] !== 'publique' || $x['thrown_at'] === null)) throw new ApiError(404, 'introuvable', "Ce contenu n'existe plus.");
        $motif = $this->motif($in, ($x['motif'] ?? '') ?: ($reports[0]['kind'] ?? ''));
        [$why, $whyEn] = ["\n\nMotif : " . self::DECISIONS[$motif], "\n\nReason: " . self::DECISIONS_EN[$motif]];
        // La décision est écrite avant les e-mails : un envoi raté ne la défait pas.
        $this->store->transaction(function () use ($by, $x, $motif, $note, $keep, $id, $now, $open) {
            if ($keep) $this->store->run($note ? 'UPDATE finds SET suspended = 0 WHERE id = ?' : "UPDATE bottles SET suspended = 0, held = 0, motif = '', reviewed_at = ? WHERE id = ?", $note ? [$id] : [$now, $id]);
            $this->store->run("UPDATE reports SET closed_at = ? WHERE $open", [$now, $id]);
            $this->trail($by, $keep ? 'garder' : 'supprimer', $note ? 'mot' : 'bouteille', $x['title'] !== '' ? $x['title'] : "n° {$x['num']}", $x['user_id'], $keep ? '' : $motif);
        });
        [$name, $nameEn] = self::named($x);
        if (!$keep) $note ? $this->eraseNote($id) : $this->eraseBottle($id);
        if ($note) {
            if (!$keep) $this->tell($x['user_id'], ['Ton mot a été supprimé', 'Your note has been deleted'], [
                "Le mot que tu avais laissé dans une bouteille a été signalé, vérifié par une personne, puis supprimé.$why",
                "The note you left in a bottle was reported, reviewed by a person, then deleted.$whyEn"], true);
        } elseif (!$keep) {
            $this->tell($x['user_id'], ['Ta bouteille a été supprimée', 'Your bottle has been deleted'], $x['held'] && !$reports ? [
                "$name n'a pas été acceptée sur la carte : une personne l'a vérifiée avant sa parution, puis supprimée.$why",
                "$nameEn was not accepted on the map: a person reviewed it before it appeared, then deleted it.$whyEn"] : [
                "$name a été vérifiée par une personne, puis supprimée.$why", "$nameEn was reviewed by a person, then deleted.$whyEn"], true);
        } elseif ($x['suspended']) {
            $this->tell($x['user_id'], ['Ta bouteille est de retour', 'Your bottle is back'], ["$name a été vérifiée. Elle respecte les règles : elle est de nouveau visible.", "$nameEn has been reviewed. It follows the rules: it is visible again."]);
        } elseif ($x['held']) {
            $this->tell($x['user_id'], ['Ta bouteille est sur la carte', 'Your bottle is on the map'], ["$name a été vérifiée. Elle est maintenant sur la carte.\n\n{$this->site}/carte/$id", "$nameEn has been reviewed. It is now on the map.\n\n{$this->site}/carte/$id"]);
        }
        foreach (array_unique(array_filter(array_column($reports, 'user_id'))) as $who) {
            $this->tell($who, ['Ton signalement a été traité', 'Your report has been handled'], [
                ($note ? 'Le mot que tu avais signalé a été vérifié' : 'La bouteille que tu avais signalée a été vérifiée') . ' par une personne. ' . ($keep ? 'Le contenu respecte les règles : il reste en ligne.' : 'Le contenu a été supprimé.') . "\n\nMerci de ton aide.",
                'The ' . ($note ? 'note' : 'bottle') . ' you reported has been reviewed by a person. ' . ($keep ? 'The content follows the rules: it stays online.' : 'The content has been deleted.') . "\n\nThank you for your help."], $keep);
        }
    }

    /**
     * Écrit aux auteurs qui l'ont demandé, au plus une fois par jour et par bouteille. À appeler aussi souvent qu'on veut.
     * L'e-mail attend dix minutes : la personne qui vient d'ouvrir a le temps de laisser un mot.
     */
    public function news(): void
    {
        $now = ($this->clock)();
        if (!$this->store->first('nouvelles', (string)intdiv($now, 600))) return;
        foreach ($this->store->all('SELECT b.* FROM bottles b JOIN users u ON u.id = b.user_id WHERE b.news < ? AND (b.news_at IS NULL OR b.news_at < ?) AND b.suspended = 0 AND u.mail_news = 1 AND u.blocked = 0 ORDER BY b.news LIMIT 20', [self::iso($now - 600), self::iso($now - 86400)]) as $b) {
            // Noté avant l'envoi : deux demandes simultanées n'écrivent pas deux fois.
            if ($this->store->run('UPDATE bottles SET news = NULL, news_at = ? WHERE id = ? AND news = ?', [self::iso($now), $b['id'], $b['news']]) !== 1) continue;
            $word = $this->store->one("SELECT id FROM finds WHERE bottle_id = ? AND suspended = 0 AND (note <> '' OR name <> '') LIMIT 1", [$b['id']]) !== null;
            [$what, $whatEn] = $b['visibility'] === 'privee' ? ['a été ouverte avec son lien.', 'was opened with its link.'] : ((int)$b['found'] === 1 ? ['a été trouvée.', 'was found.'] : ["a été trouvée {$b['found']} fois.", "was found {$b['found']} times."]);
            [$name, $nameEn] = self::named($b);
            $this->tell($b['user_id'], ['Des nouvelles de ta bouteille', 'News from your bottle'], [
                "$name $what" . ($word ? "\n\nAu moins une personne y a laissé un mot." : '') . "\n\nLa voir : {$this->site}/ecrire/{$b['id']}\n\nPour ne plus recevoir ces e-mails : {$this->site}/mes-bouteilles",
                "$nameEn $whatEn" . ($word ? "\n\nAt least one person left a note in it." : '') . "\n\nSee it: {$this->site}/ecrire/{$b['id']}\n\nTo stop these emails: {$this->site}/mes-bouteilles"]);
        }
    }

    // ---------- Chaque jour : durées de conservation et bilan de la semaine ----------

    /** À appeler aussi souvent qu'on veut : le travail se fait une fois par jour. */
    public function daily(): void
    {
        $now = ($this->clock)();
        if (!$this->store->first('jour', gmdate('Y-m-d', $now))) return;
        $before = fn(int $days): string => self::iso($now - $days * 86400);
        foreach (['sessions', 'login_codes'] as $t) $this->store->run("DELETE FROM $t WHERE expires_at < ?", [self::iso($now)]);
        $this->store->run('DELETE FROM phones WHERE session NOT IN (SELECT token_hash FROM sessions)');
        $this->store->run('DELETE FROM reports WHERE closed_at < ?', [$before(self::KEEP_REPORTS)]);
        $this->store->run('DELETE FROM decisions WHERE at < ?', [$before(self::KEEP_REPORTS)]);
        foreach ($this->store->all('SELECT id FROM bottles WHERE expires_at < ? AND thrown_at IS NOT NULL AND suspended = 0 LIMIT 200', [$before(self::KEEP_ENDED)]) as $b) $this->eraseBottle($b['id']);
        $idle = 'SELECT * FROM users WHERE COALESCE(seen_at, created_at) < ?';
        // Effacé seulement après un e-mail parti depuis un mois. Revenir, même une fois, annule tout.
        foreach ($this->store->all("$idle AND warned_at < ? LIMIT 50", [$before(self::KEEP_IDLE), $before(self::WARN_BEFORE)]) as $u) $this->deleteAccount($u);
        foreach ($this->store->all("$idle AND warned_at IS NULL LIMIT 50", [$before(self::KEEP_IDLE - self::WARN_BEFORE)]) as $u) {
            // Un numéro ne reçoit rien : le même mois passe avant l'effacement.
            if (self::isPhone($u['email']) || $this->tell($u['id'], ['Ton compte Bottle Earth va être effacé', 'Your Bottle Earth account is about to be erased'], [
                "Tu n'as pas ouvert Bottle Earth depuis presque trois ans. Sans nouvelle de toi, ton compte et tes bouteilles seront effacés dans un mois.\n\nPour les garder, connecte-toi une fois : {$this->site}/connexion",
                "You haven't opened Bottle Earth for almost three years. If we don't hear from you, your account and your bottles will be erased in one month.\n\nTo keep them, sign in once: {$this->site}/connexion"])) {
                $this->store->run('UPDATE users SET warned_at = ? WHERE id = ?', [self::iso($now), $u['id']]);
            }
        }
        if ($this->contact !== '' && $this->store->first('semaine', gmdate('o-W', $now))) {
            ($this->mail)($this->contact, 'Bottle Earth, la semaine', implode("\n", array_map(fn(array $s): string => "{$s['label']} : {$s['week']}" . ($s['total'] === null ? '' : " (total {$s['total']})"), $this->stats())) . "\n\nChiffres des sept derniers jours, tirés de la base. Aucun traceur.\n");
        }
    }

    /** @return array{label: string, week: int, total: ?int}[] totaux seulement, rien sur une personne */
    private function stats(): array
    {
        $since = self::iso(($this->clock)() - 7 * 86400);
        $n = fn(string $sql, array $args = []): int => (int)$this->store->one("SELECT COUNT(*) AS n FROM $sql", $args)['n'];
        $row = fn(string $label, string $from, string $date): array => ['label' => $label, 'week' => $n($from . (str_contains($from, 'WHERE') ? ' AND ' : ' WHERE ') . "$date > ?", [$since]), 'total' => $n($from)];
        return [
            $row('Nouveaux comptes', 'users', 'created_at'),
            ['label' => 'Comptes actifs', 'week' => $n('users WHERE seen_at > ?', [$since]), 'total' => null],
            $row('Bouteilles publiques jetées', "bottles WHERE visibility = 'publique' AND thrown_at IS NOT NULL", 'thrown_at'),
            $row('Bouteilles privées jetées', "bottles WHERE visibility = 'privee' AND thrown_at IS NOT NULL", 'thrown_at'),
            $row('Bouteilles trouvées', "finds WHERE bottle_id NOT IN (SELECT id FROM bottles WHERE visibility = 'privee')", 'found_at'),
            $row('Mots laissés', "finds WHERE (note <> '' OR name <> '')", 'found_at'),
            $row('Signalements', 'reports', 'created_at'),
        ];
    }

    /** Tout ce qui attend une décision, du plus ancien au plus récent, et les comptes bloqués. */
    private function toModerate(): array
    {
        $why = [];
        foreach ($this->store->all('SELECT bottle_id, find_id, kind, reason, created_at FROM reports WHERE closed_at IS NULL ORDER BY created_at, id') as $r) $why[$r['find_id'] ?? $r['bottle_id']][] = ['reason' => $r['reason'], 'kind' => $r['kind'], 'created_at' => $r['created_at']];
        $bottles = $this->store->all('SELECT b.*, u.name, u.blocked, ' . self::COVER . ' FROM bottles b JOIN users u ON u.id = b.user_id
            WHERE b.suspended = 1 OR b.held = 1 OR b.id IN (SELECT bottle_id FROM reports WHERE closed_at IS NULL AND find_id IS NULL) ORDER BY b.thrown_at, b.id LIMIT 200');
        $notes = $this->store->all('SELECT f.*, u.blocked, b.title, b.num FROM finds f JOIN bottles b ON b.id = f.bottle_id LEFT JOIN users u ON u.id = f.user_id WHERE f.suspended = 1 ORDER BY f.found_at, f.id LIMIT 200');
        return [
            'stats' => $this->stats(),
            'bottles' => array_map(fn(array $b): array => $this->toCheck($b, $why[$b['id']] ?? []), $bottles),
            'notes' => array_map(function (array $f) use ($why): array {
                $p = $this->store->one('SELECT id FROM media WHERE find_id = ? AND ready = 1', [$f['id']]);
                return ['id' => $f['id'], 'name' => $f['name'], 'note' => $f['note'], 'photo' => $p === null ? null : $this->url($p['id']), 'found_at' => $f['found_at'], 'bottle' => $f['title'] ?: "Bouteille n° {$f['num']}",
                    'account' => $f['user_id'], 'blocked' => (bool)$f['blocked'], 'reports' => $why[$f['id']] ?? []];
            }, $notes),
            'blocked' => $this->store->all('SELECT id, name, email FROM users WHERE blocked = 1 ORDER BY email LIMIT 200'),
            'decisions' => $this->store->all('SELECT d.at, d.action, d.item, d.label, d.motif, m.email AS moderator, a.name AS author FROM decisions d LEFT JOIN users m ON m.id = d.by_id LEFT JOIN users a ON a.id = d.author_id ORDER BY d.at DESC, d.id LIMIT 50'),
        ];
    }

    /** Ce que la modération voit d'une bouteille : tout son contenu. */
    private function toCheck(array $b, array $reports): array
    {
        return ['id' => $b['id'], 'num' => (int)$b['num'], 'title' => $b['title'], 'body' => $b['body'], 'preview' => $b['preview'], 'phrase' => self::phraseText($b), 'hints' => array_column(json_decode($b['hints'], true), 'text'),
            'from' => $b['name'], 'lat' => (float)$b['lat'], 'lon' => (float)$b['lon'], 'thrown_at' => $b['thrown_at'], 'visibility' => $b['visibility'], 'suspended' => (bool)$b['suspended'], 'held' => (bool)$b['held'],
            'account' => $b['user_id'], 'blocked' => (bool)$b['blocked'], 'files' => $this->files($b['id']), 'legs' => $this->legs($b, null), ...$this->wholePlace($b), 'reports' => $reports];
    }

    /** Bouteilles publiques de tous les membres, les plus récentes d'abord. Celles qui attendent une décision sont dans la file, les privées n'y sont jamais. */
    private function allPublic(): array
    {
        $list = $this->store->all('SELECT b.*, u.name, u.blocked, ' . self::COVER . " FROM bottles b JOIN users u ON u.id = b.user_id
            WHERE b.visibility = 'publique' AND b.thrown_at IS NOT NULL AND b.suspended = 0 AND b.held = 0 ORDER BY b.thrown_at DESC, b.id LIMIT 200");
        return ['bottles' => array_map(fn(array $b): array => $this->toCheck($b, []), $list), 'partial' => count($list) === 200];
    }

    /** Efface une bouteille, ses fichiers et ses signalements. */
    private function eraseBottle(string $id): void
    {
        $b = $this->store->one('SELECT after_id FROM bottles WHERE id = ?', [$id]);
        if ($b === null) return;
        $this->store->run('DELETE FROM reports WHERE bottle_id = ?', [$id]);
        $this->dropMedia('bottle_id = ?', [$id]);
        // Dans un parcours, l'étape suivante prend la place de celle qui disparaît : elle ne devient jamais introuvable.
        $this->store->run('UPDATE bottles SET after_id = ? WHERE after_id = ?', [$b['after_id'], $id]);
        $this->unlink($id);
        // Son carnet part avec elle ; les passeports gardent seulement le lieu et la date.
        $this->store->run('DELETE FROM finds WHERE bottle_id = ? AND user_id IS NULL', [$id]);
        $this->store->run("UPDATE finds SET name = '', note = '', suspended = 0 WHERE bottle_id = ?", [$id]);
        $this->store->run('UPDATE finds SET trail = NULL WHERE bottle_id = ?', [$id]);
        $this->store->run('DELETE FROM plans WHERE bottle_id = ?', [$id]);
        $this->store->run('DELETE FROM bottles WHERE id = ?', [$id]);
    }

    /** Retire un mot et sa photo ; la découverte, elle, reste comptée. */
    private function eraseNote(string $find): void
    {
        $this->dropMedia('find_id = ?', [$find]);
        $this->store->run("UPDATE finds SET name = '', note = '', suspended = 0 WHERE id = ?", [$find]);
    }

    /** Bloque l'auteur d'une bouteille de la carte, ou l'auteur d'un mot reçu dans son propre carnet. */
    private function block(array $user, array $in): array
    {
        $find = self::text($in, 'find_id', 32);
        if ($find !== '') {
            $f = $this->store->one('SELECT f.user_id, f.name FROM finds f JOIN bottles b ON b.id = f.bottle_id WHERE f.id = ? AND b.user_id = ?', [$find, $user['id']]) ?? throw new ApiError(404, 'introuvable', "Ce mot n'est plus dans ta bouteille.");
            if ($f['user_id'] === null) throw new ApiError(409, 'sans_compte', "Cette personne n'a pas de compte : tu peux retirer ou signaler son mot.");
            [$who, $label] = [$f['user_id'], $f['name'] ?: 'Une personne qui a trouvé une bouteille'];
        } else {
            $b = $this->onMap(self::text($in, 'bottle_id', 64), $user);
            $c = $this->card($b);
            [$who, $label] = [$b['user_id'], $c['from'] ?: 'Auteur de ' . ($c['title'] !== '' ? $c['title'] : "la bouteille n° {$c['num']}")];
        }
        if ($who === $user['id']) throw new ApiError(422, 'soi', 'Tu ne peux pas te bloquer toi-même.');
        if ($this->store->one('SELECT id FROM blocks WHERE user_id = ? AND blocked_id = ?', [$user['id'], $who]) === null) {
            $this->store->run('INSERT INTO blocks (id, user_id, blocked_id, label, created_at) VALUES (?, ?, ?, ?, ?)', [bin2hex(random_bytes(16)), $user['id'], $who, mb_substr($label, 0, 120), self::iso(($this->clock)())]);
        }
        // Bouteilles de cette personne déjà ouvertes ici : l'appareil efface les copies qu'il en gardait.
        return ['ok' => true, 'hidden' => array_column($this->store->all('SELECT DISTINCT b.id FROM bottles b JOIN finds f ON f.bottle_id = b.id WHERE f.user_id = ? AND b.user_id = ? ORDER BY b.id', [$user['id'], $who]), 'id')];
    }

    /** Refuse un texte visible des autres s'il contient un lien ou un mot de la liste. */
    private static function refuse(string ...$texts): void
    {
        foreach ($texts as $t) if (($why = Filtre::why($t)) !== null) throw new ApiError(422, 'refuse', $why);
    }

    /** Code d'un lien privé : 12 signes au hasard, soit 59 bits, sans lettres qui se confondent. Lui seul protège la bouteille. */
    private static function linkCode(): string
    {
        $code = '';
        for ($i = 0; $i < 12; $i++) $code .= self::LINK_ABC[random_int(0, strlen(self::LINK_ABC) - 1)];
        return $code;
    }

    /** Fin de l'adresse d'une bouteille privée : des mots lisibles, puis le code. Un lien d'avant ces mots garde son ancienne forme. */
    private static function linkOf(array $b): ?string
    {
        if ($b['secret'] === null || strlen($b['secret']) !== 12) return $b['secret'];
        $name = trim(explode('@', $b['recipient'])[0]);
        $plain = strtr(mb_strtolower($name), ['à' => 'a', 'á' => 'a', 'â' => 'a', 'ä' => 'a', 'ã' => 'a', 'å' => 'a', 'æ' => 'ae', 'ç' => 'c', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i', 'ñ' => 'n', 'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'ö' => 'o', 'õ' => 'o', 'ø' => 'o', 'œ' => 'oe', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'ý' => 'y', 'ÿ' => 'y']);
        $slug = trim(substr(trim((string)preg_replace('/[^a-z0-9]+/', '-', $plain), '-'), 0, 30), '-');
        // Les apps 11 et 12 n'acceptent de coller qu'une fin d'adresse de 20 à 64 signes.
        return (strlen($slug) < 2 ? 'une-bouteille-pour-toi' : "pour-$slug") . "-{$b['secret']}";
    }

    /** Les mots devant le code ne comptent pas : ils se changent sans couper un lien déjà envoyé. */
    private function bySecret(string $link): array
    {
        return $this->letter($link) ?? (preg_match('/-([a-z0-9]{12})$/i', $link, $m) ? $this->letter(strtolower($m[1])) : null)
            ?? throw new ApiError(404, 'introuvable', "Cette bouteille n'existe pas ou n'est plus disponible.");
    }

    // ---------- Copie d'une bouteille à garder, envoyée à l'adresse de son choix ----------

    /**
     * Trois personnes peuvent la demander : l'auteur, qui a trouvé la bouteille (compte ou reçu), et qui a reçu son lien une fois la date passée.
     * L'adresse n'est pas gardée. L'e-mail ne contient aucun texte de la bouteille, qui est dans le fichier : il ne peut pas servir à écrire à des inconnus.
     */
    private function sendCopy(array $in, string $ip, ?array $user): array
    {
        $now = ($this->clock)();
        $to = $this->email($in);
        $format = $in['format'] ?? 'pdf';
        if (!in_array($format, ['pdf', 'epub'], true)) throw new ApiError(422, 'format', 'Format inconnu.');
        // Le recueil entier, dans le style choisi, ou une seule bouteille.
        $style = $in['style'] ?? Carnet::NAMES[0];
        if (!in_array($style, Carnet::NAMES, true)) throw new ApiError(422, 'style', 'Style inconnu.');
        $book = ($in['book'] ?? false) === true ? $this->toBind($user) : null;
        [$who, $title] = $book === null ? ['', ''] : $this->onCover($in, $user);
        [$b, $find, $mine] = $book === null ? $this->toCopy($in, $user) : [['id' => 'carnet'], null, true];

        // L'appareil redemande la même copie s'il n'a pas reçu la réponse : elle ne part qu'une fois.
        $ref = self::text($in, 'ref', 64);
        $once = 'copieref:' . $this->hash('copie', "$ref:{$b['id']}:$to:$format:$style:$who:$title");
        if ($ref !== '' && !$this->store->allow($once, 1, 86400, $now)) return ['ok' => true];
        try {
            $full = 'Trop de copies demandées aujourd\'hui. Réessaie demain.';
            foreach ([['de:' . $this->hash('copie', $user === null ? "ip:$ip" : "compte:{$user['id']}"), self::COPIES_ASKED], ['a:' . $this->hash('copie', $to), self::COPIES_RECEIVED], ['jour', self::COPIES_A_DAY]] as [$whose, $max]) {
                if (!$this->store->allow("copie-$whose", $max, 86400, $now)) throw new ApiError(429, 'trop_de_copies', $full);
            }
            $en = self::lang($in) === 'en';
            $file = $book !== null ? Carnet::make(array_map(fn(array $q): array => $this->copyOf($q[0], $q[1], $q[2], $en), $book), $who, substr($this->hash('carnet', $user['id']), 0, 32), $en ? 'en' : 'fr', $now, $style, $title) : Souvenir::make($format, $this->copyOf($b, $find, $mine, $en), ($en ? 'bottle-' : 'bouteille-') . $b['num'], $now);
            $sent = $en
                ? ($this->mail)($to, $book !== null ? 'Your collection of bottles' : 'A copy of your bottle', ($book !== null ? 'Here is a collection of bottles, as' : 'Here is the copy of a bottle, as') . " requested on Bottle Earth. It is attached.\n\nYou didn't ask for it? Someone typed your address: we haven't kept it, and you have nothing to do.\n\n{$this->site}\n", $file)
                : ($this->mail)($to, $book !== null ? 'Ton recueil de bouteilles' : 'La copie de ta bouteille', ($book !== null ? "Voici un recueil de bouteilles, demandé sur Bottle Earth. Il est en pièce jointe et s'ouvre dans une application de livres." : "Voici la copie d'une bouteille, demandée sur Bottle Earth. Elle est en pièce jointe.") . "\n\nTu n'as rien demandé ? Quelqu'un a écrit ton adresse : elle n'est pas gardée, et tu n'as rien à faire.\n\n{$this->site}\n", $file);
            if (!$sent) throw new ApiError(502, 'envoi', "La copie n'est pas partie. Réessaie plus tard.");
        } catch (Throwable $e) {
            if ($ref !== '') $this->store->run('DELETE FROM hits WHERE k = ?', [$once]);
            throw $e;
        }
        return ['ok' => true];
    }

    /**
     * Bouteilles du recueil, dans l'ordre du voyage : jetées et trouvées par ce compte. Il demande un compte avec un mot de passe (choix de Ben : « compte sécurisé »).
     * Une bouteille retirée, supprimée ou d'une personne bloquée n'y est plus.
     * @return array<int, array{array, ?array, bool}>
     */
    private function toBind(?array $user): array
    {
        if ($user === null) throw new ApiError(401, 'session', 'Connecte-toi pour continuer.');
        if (!str_starts_with($user['password'], '$')) throw new ApiError(403, 'mot_de_passe', "Le recueil demande un compte avec un mot de passe. Choisis-en un dans ton compte.");
        $all = [];
        foreach ($this->store->all('SELECT b.*, u.name, ' . self::COVER . ' FROM bottles b JOIN users u ON u.id = b.user_id WHERE b.user_id = ? AND b.thrown_at IS NOT NULL AND b.suspended = 0', [$user['id']]) as $b) $all[] = [$b['thrown_at'], [$b, null, true]];
        $finds = array_column($this->store->all('SELECT * FROM finds WHERE user_id = ? ORDER BY found_at DESC', [$user['id']]), null, 'bottle_id');
        foreach (array_chunk(array_keys($finds), 200) as $ids) {
            foreach ($this->seen($user, 'AND b.id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids) as $b) if ($b['user_id'] !== $user['id']) $all[] = [$finds[$b['id']]['found_at'], [$b, $finds[$b['id']], false]];
        }
        usort($all, static fn(array $a, array $b): int => $a[0] <=> $b[0]);
        return array_column(array_slice($all, -self::BOOK_MAX), 1);
    }

    /** Prénom et titre de la couverture : ceux que la personne a écrits, sinon ceux de son compte et du style. @return array{string, string} */
    private function onCover(array $in, array $user): array
    {
        $line = static fn(string $t): string => trim((string)preg_replace('/\s+/u', ' ', $t));
        return [$line(array_key_exists('name', $in) ? self::text($in, 'name', 60) : $user['name']), $line(self::text($in, 'title', 60))];
    }

    /** Couvertures du recueil dans les trois styles, avec le vrai nombre de bouteilles. */
    private function covers(array $in, ?array $user): array
    {
        $n = count($this->toBind($user));
        if (!$this->store->allow('couvertures:' . $this->hash('copie', $user['id']), 300, 3600, ($this->clock)())) throw new ApiError(429, 'trop_de_demandes', 'Trop d\'essais. Réessaie dans une heure.');
        return ['covers' => array_map(static fn(string $jpeg): string => 'data:image/jpeg;base64,' . base64_encode($jpeg), Carnet::covers(...[...$this->onCover($in, $user), $n, self::lang($in)]))];
    }

    /** @return array{array, ?array, bool} la bouteille, la découverte de la personne, et vrai si elle en est l'auteur */
    private function toCopy(array $in, ?array $user): array
    {
        $receipt = self::text($in, 'receipt', 64);
        $secret = self::text($in, 'secret', 120);
        if ($secret !== '') {
            $b = $this->bySecret($secret);
            $find = $this->findOf($b['id'], $receipt, $user);
            // Une bouteille à ouvrir sur place ne se copie qu'une fois ouverte.
            if ($b['arrives_at'] > self::iso(($this->clock)()) || (($b['onsite'] ?? 0) && $find === null)) throw new ApiError(403, 'pas_ouverte', "Ouvre d'abord la bouteille.");
            return [$b, $find, false];
        }
        $id = self::text($in, 'id', 64);
        $b = $user === null ? null : $this->store->one('SELECT b.*, u.name, ' . self::COVER . ' FROM bottles b JOIN users u ON u.id = b.user_id WHERE b.id = ? AND b.user_id = ?', [$id, $user['id']]);
        if ($b !== null) {
            if ($b['thrown_at'] === null) throw new ApiError(409, 'brouillon', 'Cette bouteille est encore un brouillon.');
            if ($b['suspended']) throw new ApiError(409, 'signalee', 'Cette bouteille est retirée en attendant une vérification.');
            return [$b, null, true];
        }
        $find = $this->findOf($id, $receipt, $user) ?? throw new ApiError(403, 'pas_trouvee', "Ouvre d'abord la bouteille.");
        return [$this->onMap($id, $user ?? ($find['user_id'] === null ? null : ['id' => $find['user_id']])), $find, false];
    }

    /**
     * Contenu de la copie. Pour l'auteur, tout y est. Pour qui a trouvé une bouteille publique, le lieu reste celui que la carte montre :
     * la copie peut finir chez quelqu'un qui la cherche encore.
     */
    private function copyOf(array $b, ?array $find, bool $mine, bool $en): array
    {
        $day = static function (string $iso) use ($en): string {
            [$y, $m, $d] = array_map(intval(...), explode('-', substr($iso, 0, 10)));
            return $d . ' ' . ($en ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] : ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'])[$m - 1] . " $y";
        };
        $at = $mine ? ['lat' => (float)$b['lat'], 'lon' => (float)$b['lon']] : self::shownPosition($b);
        $zone = $mine ? 0 : self::ZONE[$b['place']];
        $spot = $mine || $b['visibility'] === 'privee' ? ['spot' => $b['spot'], 'city' => $b['city'], 'cover' => $b['cover']] : self::shownPlace($b);
        $digits = $mine ? 4 : self::PLACE[$b['place']];
        $axis = static fn(float $v, string $plus, string $minus): string => number_format(abs($v), $digits, $en ? '.' : ',', '') . '° ' . ($v < 0 ? $minus : $plus);
        $position = $axis($at['lat'], 'N', 'S') . ', ' . $axis($at['lon'], 'E', $en ? 'W' : 'O');
        if ($zone > 0) $position = ($en ? 'Somewhere around ' : 'Quelque part vers ') . $position;
        $all = $this->store->all('SELECT id, kind FROM media WHERE bottle_id = ? AND find_id IS NULL AND cover = 0 AND ready = 1 ORDER BY rank_no, id', [$b['id']]);
        $photos = array_map(fn(array $m): array => ['path' => $this->media->path($m['id']), 'alt' => $en ? 'Photo from the bottle' : 'Photo de la bouteille'], array_values(array_filter($all, static fn(array $m): bool => $m['kind'] === 'photo')));
        if ($b['cover'] !== null && $spot['cover'] !== null) $photos[] = ['path' => $this->media->path($b['cover']), 'alt' => $en ? 'Photo of the place' : 'Photo du lieu'];
        $n = array_count_values(array_column($all, 'kind')) + ['voix' => 0, 'video' => 0];
        $more = array_filter([
            $n['voix'] === 0 ? '' : ($en ? ($n['voix'] > 1 ? "{$n['voix']} voice messages" : 'a voice message') : ($n['voix'] > 1 ? "{$n['voix']} messages vocaux" : 'un message vocal')),
            $n['video'] === 0 ? '' : ($en ? ($n['video'] > 1 ? "{$n['video']} videos" : 'a video') : ($n['video'] > 1 ? "{$n['video']} vidéos" : 'une vidéo'))]);
        $lines = [$en ? "Bottle no. {$b['num']}, thrown on {$day($b['thrown_at'])}." : "Bouteille n° {$b['num']}, jetée le {$day($b['thrown_at'])}."];
        if ($find !== null) $lines[] = $en ? "Found on {$day($find['found_at'])}." : "Trouvée le {$day($find['found_at'])}.";
        $date = $find !== null ? ($en ? 'Found on ' : 'Trouvée le ') . $day($find['found_at']) : ($en ? 'Thrown on ' : 'Jetée le ') . $day($b['thrown_at']);
        return ['num' => (int)$b['num'], 'date' => $date, 'lang' => $en ? 'en' : 'fr', 'title' => $b['title'] !== '' ? $b['title'] : ($en ? "Bottle no. {$b['num']}" : "Bouteille n° {$b['num']}"), 'body' => trim((self::phraseOf($b)['text'] ?? '') . "\n\n" . $b['body']), 'from' => $b['name'],
            'place' => implode(', ', array_filter([$spot['spot'], $spot['city']], static fn(string $t): bool => $t !== '')), ...array_intersect_key($at, ['lat' => 1, 'lon' => 1]), 'zone' => $zone, 'position' => $position, 'lines' => $lines, 'photos' => $photos,
            'extra' => $more === [] ? '' : ($en ? 'Also in the bottle, on Bottle Earth: ' . implode(' and ', $more) . '.' : 'Aussi dans la bouteille, sur Bottle Earth : ' . implode(' et ', $more) . '.')];
    }

    private function letter(string $secret): ?array
    {
        return $this->store->one('SELECT b.*, u.name, ' . self::COVER . ' FROM bottles b JOIN users u ON u.id = b.user_id WHERE b.secret = ? AND b.suspended = 0 AND u.blocked = 0 AND (b.expires_at IS NULL OR b.expires_at > ?)', [$secret, self::iso(($this->clock)())]);
    }

    // ---------- Photos, voix et vidéos ----------

    /** Annonce un fichier avant son envoi. Refaire la demande indique où reprendre un envoi interrompu. */
    private function announce(array $b, string $owner, array $in, ?string $find, int $max): array
    {
        $id = self::text($in, 'id', 64);
        $kind = self::text($in, 'kind', 5);
        $size = $in['size'] ?? 0;
        if (!preg_match('/^[A-Za-z0-9-]{8,64}$/', $id) || !isset(Media::MAX[$kind]) || !is_int($size) || $size < 12) throw new ApiError(422, 'fichier', 'Fichier illisible.');
        if ($size > Media::MAX[$kind]) throw new ApiError(413, 'trop_gros', 'Fichier trop gros : ' . intdiv(Media::MAX[$kind], 1_000_000) . ' Mo au plus.');
        $cover = $find === null && ($in['cover'] ?? false) === true;
        if ($cover && $kind !== 'photo') throw new ApiError(422, 'fichier', 'Pour le lieu, choisis une photo.');
        $cur = $this->store->one('SELECT * FROM media WHERE id = ?', [$id]);
        if ($cur !== null && ($cur['bottle_id'] !== $b['id'] || $cur['find_id'] !== $find)) throw new ApiError(409, 'fichier', 'Fichier déjà utilisé.');
        if ($cur === null) {
            // Une seule photo du lieu : la nouvelle remplace l'ancienne, mais seulement une fois reçue en entier.
            if ($cover) $this->dropMedia('bottle_id = ? AND cover = 1 AND ready = 0', [$b['id']]);
            $n = $cover ? 0 : (int)$this->store->one('SELECT COUNT(*) AS n FROM media WHERE bottle_id = ? AND ' . ($find === null ? 'find_id IS NULL AND cover = 0' : 'find_id = ?'), $find === null ? [$b['id']] : [$b['id'], $find])['n'];
            if ($n >= $max) throw new ApiError(422, 'fichier', $max === 1 ? 'Une seule photo par mot.' : "$max fichiers au plus par bouteille.");
            $used = (int)$this->store->one('SELECT COALESCE(SUM(size), 0) AS n FROM media WHERE user_id = ?', [$b['user_id']])['n'];
            if ($used + $size > self::ROOM) throw new ApiError(413, 'place', 'Plus de place : ' . intdiv(self::ROOM, 1_000_000) . ' Mo par compte. Supprime d\'anciennes bouteilles.');
            $this->store->run('INSERT INTO media (id, bottle_id, find_id, user_id, kind, mime, size, received, ready, rank_no, cover) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)', [$id, $b['id'], $find, $owner, $kind, '', $size, $n, (int)$cover]);
        }
        return ['key' => substr($this->hash('envoi', $id), 0, 32), 'received' => (int)($cur['received'] ?? 0), 'ready' => (bool)($cur['ready'] ?? 0), 'chunk' => Media::CHUNK];
    }

    private function announceForLog(string $id, array $in): array
    {
        [$b, $f] = $this->foundBy($id, $in);
        return $this->announceWord($b, $f, $in);
    }

    private function announceWord(array $b, array $f, array $in): array
    {
        if (($in['kind'] ?? '') !== 'photo') throw new ApiError(422, 'fichier', 'Avec un mot, tu peux joindre seulement une photo.');
        // Le fichier compte dans la place de l'auteur de la bouteille, qui peut l'effacer.
        return $this->announce($b, $b['user_id'], $in, $f['id'], 1);
    }

    private function receive(string $id, string $key, int $offset, string $bytes): array
    {
        if (!hash_equals(substr($this->hash('envoi', $id), 0, 32), $key)) throw new ApiError(403, 'fichier', 'Envoi refusé.');
        $m = $this->store->one('SELECT * FROM media WHERE id = ?', [$id]) ?? throw new ApiError(404, 'fichier', 'Fichier inconnu.');
        $size = (int)$m['size'];
        if ($m['ready']) return ['received' => $size, 'ready' => true];
        if ($offset !== (int)$m['received']) return ['received' => (int)$m['received'], 'ready' => false];
        if ($bytes === '' || strlen($bytes) > Media::CHUNK || $offset + strlen($bytes) > $size) throw new ApiError(422, 'fichier', 'Morceau de fichier invalide.');
        $this->media->write($id, $offset, $bytes);
        $end = $offset + strlen($bytes);
        // Si deux envois du même morceau se croisent, un seul fait avancer le fichier.
        if ($this->store->run('UPDATE media SET received = ? WHERE id = ? AND received = ?', [$end, $id, $offset]) !== 1 || $end < $size) return ['received' => $end, 'ready' => false];
        $mime = $this->media->accept($id, $m['kind']);
        if ($mime === null) {
            $this->dropMedia('id = ?', [$id]);
            throw new ApiError(422, 'fichier', $m['kind'] === 'video' ? 'Vidéo refusée : format inconnu, ou trace GPS impossible à retirer. Utilise une vidéo MP4 ou MOV de téléphone.' : 'Format de fichier refusé.');
        }
        $this->store->run('UPDATE media SET mime = ?, ready = 1 WHERE id = ?', [$mime, $id]);
        if ($m['cover']) $this->coverChanged($m);
        return ['received' => $size, 'ready' => true];
    }

    /** Nouvelle photo du lieu : l'ancienne s'efface. Sur une bouteille déjà publique, elle suit la même règle qu'au jet : vue avant de paraître, une fois l'inscription ouverte. */
    private function coverChanged(array $m): void
    {
        $this->dropMedia('bottle_id = ? AND cover = 1 AND id <> ?', [$m['bottle_id'], $m['id']]);
        $b = $this->store->one('SELECT b.visibility, b.thrown_at, u.email FROM bottles b JOIN users u ON u.id = b.user_id WHERE b.id = ?', [$m['bottle_id']]);
        if ($b === null || $b['thrown_at'] === null || $b['visibility'] !== 'publique') return;
        $held = $this->betaEmails === [] && !$this->isAdmin($b);
        $this->store->run('UPDATE bottles SET ' . ($held ? 'held = 1, ' : '') . 'reviewed_at = NULL WHERE id = ?', [$m['bottle_id']]);
        if ($held) $this->tellModerator('Bouteille à vérifier', 'La photo du lieu d\'une bouteille a changé. La bouteille attend ton accord avant de revenir sur la carte.');
    }

    /** Adresse signée valable de 6 à 12 heures, donnée seulement avec le contenu ouvert. Elle change peu, ce qui laisse le navigateur garder le fichier. */
    private function url(string $id): string
    {
        $exp = (intdiv(($this->clock)(), 21600) + 2) * 21600;
        return "/api/media/$id/$exp-" . substr($this->hash('fichier', "$id:$exp"), 0, 32);
    }

    private function file(array $m): array { return ['id' => $m['id'], 'kind' => $m['kind'], 'mime' => $m['mime'], 'url' => $this->url($m['id'])]; }

    private function files(string $bottleId): array
    {
        return array_map($this->file(...), $this->store->all('SELECT id, kind, mime FROM media WHERE bottle_id = ? AND find_id IS NULL AND cover = 0 AND ready = 1 ORDER BY rank_no, id', [$bottleId]));
    }

    /** Photo du lieu, à une adresse fixe pour Google Earth. Elle n'existe que tant que la carte montre la bouteille et son point exact. */
    private function servePlacePhoto(string $id, string $range): array
    {
        $b = $this->onMap($id, null);
        if ($this->shownPlace($b)['cover'] === null) throw new ApiError(404, 'introuvable', "Cette photo n'est pas disponible.");
        preg_match('#/(\d{10})-([a-f0-9]{32})$#', $this->url($b['cover']), $m);
        return $this->serve($b['cover'], (int)$m[1], $m[2], $range);
    }

    private function serve(string $id, int $exp, string $sig, string $range): array
    {
        $m = hash_equals(substr($this->hash('fichier', "$id:$exp"), 0, 32), $sig) && $exp > ($this->clock)() ? $this->store->one('SELECT mime FROM media WHERE id = ? AND ready = 1', [$id]) : null;
        $path = $this->media->path($id);
        if ($m === null || !is_file($path)) throw new ApiError(404, 'introuvable', "Ce fichier n'est plus disponible.");
        $size = (int)filesize($path);
        $from = 0; $to = $size - 1; $partial = false;
        // Lecture par morceaux de 2 Mo : le relais coupe les réponses trop longues, et l'iPhone lit les vidéos ainsi.
        if (preg_match('/^bytes=(\d+)-(\d*)$/', $range, $r)) {
            $from = (int)$r[1];
            if ($from >= $size) throw new ApiError(416, 'plage', 'Plage invalide.');
            $to = min($r[2] === '' ? $size - 1 : (int)$r[2], $size - 1, $from + 2_000_000 - 1);
            if ($to < $from) throw new ApiError(416, 'plage', 'Plage invalide.');
            $partial = true;
        }
        return ['__file' => $path, '__type' => $m['mime'], 'from' => $from, 'to' => $to, 'size' => $size, 'partial' => $partial];
    }

    /** Efface des fichiers et leurs fiches. $where vient du code, jamais d'une demande. */
    private function dropMedia(string $where, array $args): void
    {
        foreach ($this->store->all("SELECT id FROM media WHERE $where", $args) as $m) {
            $this->media->delete($m['id']);
            $this->store->run('DELETE FROM media WHERE id = ?', [$m['id']]);
        }
    }

    // ---------- Outils ----------

    private function hash(string $use, string $value): string { return hash_hmac('sha256', "$use:$value", $this->key); }

    private function bearer(array $headers): string
    {
        return preg_match('/^Bearer ([A-Za-z0-9_-]{20,64})$/', (string)($headers['authorization'] ?? ''), $m) ? $m[1] : '';
    }

    /** Clé de connexion : l'en-tête de l'app, ou le cookie du site. Le cookie ne compte qu'avec l'en-tête x-bo, qu'un autre site ne peut pas envoyer. */
    private function token(array $headers): string
    {
        $t = $this->bearer($headers);
        if ($t !== '' || !isset($headers['x-bo'])) return $t;
        return preg_match('/(?:^|;\s*)' . self::COOKIE . '=([A-Za-z0-9_-]{20,64})(?:;|$)/', (string)($headers['cookie'] ?? ''), $m) ? $m[1] : '';
    }

    private static function secret(): string { return rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '='); }

    private static function iso(int $ts): string { return gmdate('Y-m-d\TH:i:s\Z', $ts); }

    private function email(array $in): string
    {
        $e = strtolower(self::text($in, 'email', 190));
        if (!filter_var($e, FILTER_VALIDATE_EMAIL)) throw new ApiError(422, 'email', 'Adresse e-mail invalide.');
        return $e;
    }

    private static function text(array $in, string $k, int $max): string
    {
        $v = $in[$k] ?? '';
        if (!is_string($v) || !mb_check_encoding($v, 'UTF-8')) throw new ApiError(422, $k, "Champ illisible : $k.");
        $v = trim($v);
        if (mb_strlen($v) > $max) throw new ApiError(422, $k, "Texte trop long : $max caractères au plus.");
        return $v;
    }

    /** Date future facultative, en heure Unix. */
    private static function date(array $in, string $k, int $now): ?int
    {
        $v = $in[$k] ?? null;
        if ($v === null) return null;
        $t = is_string($v) && preg_match('/^\d{4}-\d\d-\d\dT/', $v) ? strtotime($v) : false;
        if ($t === false || $t > $now + self::MAX_WAIT) throw new ApiError(422, $k, 'Date invalide : dix ans au plus.');
        return $t;
    }

    private static function coord(array $in, string $k, int $max): ?float
    {
        $v = $in[$k] ?? null;
        if ($v === null) return null;
        if ((!is_int($v) && !is_float($v)) || abs($v) > $max) throw new ApiError(422, 'position', 'Position invalide.');
        return (float)$v;
    }
}
