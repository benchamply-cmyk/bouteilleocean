<?php
declare(strict_types=1);

/**
 * Recherche d'une adresse avec Photon (komoot, Allemagne), sur les données d'OpenStreetMap. Sans clé ni compte.
 * Pas Google : ses conditions interdisent de garder une position trouvée plus de 30 jours, ou de la montrer à d'autres. Une bouteille fait les deux.
 * Seuls les mots cherchés partent : ni compte, ni adresse IP de la personne. Rien n'est gardé, ni écrit dans le journal.
 */
final class Lieux
{
    private const URL = 'https://photon.komoot.io/api/';
    private const MAX = 6;
    /** Pays où le numéro s'écrit avant la rue. */
    private const NUMBER_FIRST = ['FR', 'BE', 'LU', 'MC', 'GB', 'IE', 'US', 'CA', 'AU', 'NZ', 'ZA', 'IN', 'MA', 'TN', 'DZ', 'SN', 'CI', 'RE', 'GP', 'MQ', 'GF', 'YT', 'NC', 'PF'];
    /** Liens courts de Google Maps : les seules adresses que ce serveur accepte d'ouvrir. */
    private const SHORT = '#^https://(maps\.app\.goo\.gl/[A-Za-z0-9_-]{4,80}|goo\.gl/maps/[A-Za-z0-9_-]{4,80})(\?[^\s]{0,300})?$#';
    private const LONG = '#^https://(www\.|maps\.)?google\.[a-z.]{2,6}/#';

    /** @param ?Closure(string $url): array{0: string|false, 1: string[]} $fetch corps et en-têtes (remplacé dans les tests) */
    public function __construct(private ?Closure $fetch = null) {}

    /** @return array{lat: float, lon: float, label: string, detail: string, km: float}[] */
    public function find(string $q, string $lang): array
    {
        $ask = self::URL . '?' . http_build_query(['q' => $q, 'limit' => 15, 'lang' => $lang === 'fr' ? 'fr' : 'en']);
        $all = self::parse((string)$this->get($ask)[0]);
        // Avec un numéro, les commerces de la rue passent souvent devant la rue elle-même : elle est aussi cherchée à part.
        if (preg_match('/\d/', $q)) $all = array_merge(self::parse((string)$this->get("$ask&layer=house&layer=street")[0]), $all);
        return self::best($all, $q);
    }

    /** Photon devine les mots mal écrits et classe parfois un lieu inconnu devant celui demandé : ceux qui portent le plus de mots tapés d'abord. */
    private static function best(array $all, string $q): array
    {
        $words = array_unique(self::words($q));
        $score = [];
        foreach ($all as $i => $p) {
            $name = self::words($p['label']);
            $here = [...$name, ...self::words($p['detail'])];
            $score[$i] = count(array_intersect($words, $here)) + count(array_intersect($words, $name)) / 2 - count(array_diff($name, $words)) / 4;
        }
        arsort($score);
        $list = [];
        foreach (array_keys($score) as $i) $list["{$all[$i]['label']}|{$all[$i]['detail']}"] ??= $all[$i];
        return array_slice(array_values($list), 0, self::MAX);
    }

    /** Mots en minuscules, sans accents. */
    private static function words(string $t): array
    {
        $t = strtr(mb_strtolower($t), ['à' => 'a', 'á' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'å' => 'a', 'ç' => 'c', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i', 'ñ' => 'n', 'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ö' => 'o', 'ø' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'ý' => 'y', 'œ' => 'oe', 'æ' => 'ae', 'ß' => 'ss']);
        return preg_split('/[^\p{L}\p{N}]+/u', $t, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    }

    public static function parse(string $answer): array
    {
        $out = json_decode($answer, true);
        if (!is_array($out) || !is_array($out['features'] ?? null)) throw new RuntimeException('Photon : pas de réponse lisible');
        $list = [];
        foreach ($out['features'] as $f) {
            $p = is_array($f['properties'] ?? null) ? $f['properties'] : [];
            [$lon, $lat] = ($f['geometry']['coordinates'] ?? []) + [null, null];
            if (!is_numeric($lat) || !is_numeric($lon) || abs($lat) > 90 || abs($lon) > 180) continue;
            $s = static fn(string $k): string => is_scalar($p[$k] ?? null) ? trim((string)$p[$k]) : '';
            $first = in_array(strtoupper($s('countrycode')), self::NUMBER_FIRST, true);
            $street = trim($first ? "{$s('housenumber')} {$s('street')}" : "{$s('street')} {$s('housenumber')}");
            $label = $s('name') ?: $street ?: $s('city') ?: $s('country');
            if ($label === '') continue;
            $rest = array_filter([$street, $s('district'), trim("{$s('postcode')} {$s('city')}"), $s('state'), $s('country')], static fn(string $t): bool => $t !== '' && $t !== $label);
            $place = ['lat' => round((float)$lat, 6), 'lon' => round((float)$lon, 6), 'label' => $label, 'detail' => implode(', ', array_unique($rest)), 'km' => self::width($p)];
            $list["{$place['label']}|{$place['detail']}"] ??= $place;
        }
        return array_values($list);
    }

    /** Largeur à montrer : l'étendue du lieu si elle est connue, sinon selon sa nature. */
    private static function width(array $p): float
    {
        $e = $p['extent'] ?? null;
        if (is_array($e) && count(array_filter($e, is_numeric(...))) === 4) return round(max(0.6, min(2000, abs($e[1] - $e[3]) * 111)), 1);
        return ['house' => 0.6, 'street' => 1.0, 'locality' => 2.0, 'district' => 4.0, 'city' => 12.0][$p['type'] ?? ''] ?? 2.0;
    }

    public static function isShort(string $link): bool { return preg_match(self::SHORT, $link) === 1; }

    /** Adresse complète derrière un lien court : lue dans la redirection, sans ouvrir Google Maps. Null : lien mort ou qui mène ailleurs. */
    public function open(string $link): ?string
    {
        for ($i = 0; $i < 3 && self::isShort($link); $i++) {
            $next = '';
            foreach ($this->get($link)[1] as $h) if (stripos($h, 'location:') === 0) $next = trim(substr($h, 9));
            // Depuis l'Europe, Google peut passer d'abord par sa page de cookies.
            if (preg_match('#^https://consent\.google\.[a-z.]{2,6}/#', $next)) { parse_str((string)parse_url($next, PHP_URL_QUERY), $q); $next = is_string($q['continue'] ?? null) ? $q['continue'] : ''; }
            $link = $next;
        }
        return preg_match(self::LONG, $link) && strlen($link) < 4000 ? $link : null;
    }

    /** @return array{0: string|false, 1: string[]} */
    private function get(string $url): array
    {
        if ($this->fetch) return ($this->fetch)($url);
        $body = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 8, 'ignore_errors' => true, 'follow_location' => 0, 'header' => "User-Agent: geocoding-client/1.0\r\nAccept: */*"]]));
        return [$body, $http_response_header ?? []];
    }
}
