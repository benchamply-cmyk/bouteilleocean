<?php
declare(strict_types=1);

/**
 * Carte des environs d'une bouteille, gardée avec elle pour servir sans réseau. Données OpenStreetMap, servies en tuiles par OpenFreeMap
 * (schéma OpenMapTiles), dont les règles permettent ce téléchargement : https://openfreemap.org/tos/. Google, lui, l'interdit.
 * Le résultat est un dessin léger, en mètres depuis le centre : x vers l'est, y vers le sud.
 */
final class Plan
{
    private const INDEX = 'https://tiles.openfreemap.org/planet';
    /** Tuiles lues au plus pour une carte, et temps total laissé à la lecture, en secondes. */
    private const TILES = 16;
    private const PATIENCE = 24;
    private const ROADS = ['motorway' => 1, 'trunk' => 1, 'primary' => 1, 'secondary' => 1, 'tertiary' => 1, 'minor' => 2, 'service' => 2, 'busway' => 2, 'raceway' => 2, 'track' => 3, 'path' => 3, 'pier' => 3, 'rail' => 4, 'transit' => 4, 'ferry' => 5];
    private const GREEN = ['wood', 'grass', 'wetland', 'farmland'];
    /** Poids visé, en octets, et part toujours laissée aux maisons : en ville, seules les plus proches de la bouteille sont gardées. */
    private const HEAVY = 700_000;
    private const HOUSES = 200_000;

    /** @param ?Closure(string $url): string $get lecture d'une adresse (remplacée dans les tests) ; '' : rien à cette adresse */
    public function __construct(private ?Closure $get = null) {}

    /**
     * @param float $r rayon en mètres
     * @param string[] $show ce que l'auteur a choisi de montrer, en plus de l'eau et de la verdure : chemins, batiments, noms
     */
    public function draw(float $lat, float $lon, float $r, array $show): array
    {
        $end = time() + self::PATIENCE;
        $index = json_decode($this->read(self::INDEX), true);
        $url = $index['tiles'][0] ?? '';
        if (!is_string($url) || !str_starts_with($url, 'https://tiles.openfreemap.org/')) throw new RuntimeException('Carte : sommaire des tuiles illisible');
        $kx = 111320 * max(0.01, cos(deg2rad($lat)));
        $ky = 110574;
        for ($z = 14; ; $z--) {
            $n = 2 ** $z;
            [$x0, $y0] = self::tile($lat + $r / $ky, $lon - $r / $kx, $n);
            [$x1, $y1] = self::tile($lat - $r / $ky, $lon + $r / $kx, $n);
            if (($x1 - $x0 + 1) * ($y1 - $y0 + 1) <= self::TILES || $z === 0) break;
        }
        $out = ['water' => [], 'sand' => [], 'green' => [], 'streams' => [], 'roads' => [], 'buildings' => [], 'names' => []];
        $said = $houses = [];
        $only = ['water', 'landcover', 'waterway'];
        foreach (['chemins' => ['transportation'], 'batiments' => ['building'], 'noms' => ['place', 'mountain_peak', 'water_name', 'transportation_name']] as $k => $names) if (in_array($k, $show, true)) array_push($only, ...$names);
        // Détail utile : plus la carte est large, moins elle en a besoin.
        $step = $z >= 13 ? max(1.5, $r / 600) : 12;
        for ($x = $x0; $x <= $x1; $x++) for ($y = max(0, $y0); $y <= min($n - 1, $y1); $y++) {
            if (time() > $end) throw new RuntimeException('Carte : trop long');
            $data = $this->read(str_replace(['{z}', '{x}', '{y}'], [(string)$z, (string)((($x % $n) + $n) % $n), (string)$y], $url));
            if (str_starts_with($data, "\x1f\x8b")) $data = (string)gzdecode($data);
            // Du coin de la tuile vers les mètres. x peut dépasser le bord du monde : la carte reste d'un seul tenant.
            $at = fn(float $px, float $py): array => [(int)round((($x + $px) / $n * 360 - 180 - $lon) * $kx), (int)round(($lat - rad2deg(atan(sinh(M_PI * (1 - 2 * ($y + $py) / $n))))) * $ky)];
            foreach (self::layers($data, $only) as $name => $features) foreach ($features as [$type, $p, $lines]) {
                $class = $p['class'] ?? '';
                $kind = match (true) {
                    $name === 'water' && $type === 3 => 'water',
                    $name === 'landcover' && $type === 3 && $class === 'sand' => 'sand',
                    $name === 'landcover' && $type === 3 && in_array($class, self::GREEN, true) => 'green',
                    $name === 'waterway' && $type === 2 => 'streams',
                    $name === 'transportation' && $type === 2 && isset(self::ROADS[$class]) && in_array('chemins', $show, true) => 'roads',
                    $name === 'building' && $type === 3 && in_array('batiments', $show, true) => 'buildings',
                    in_array($name, ['place', 'mountain_peak', 'water_name', 'transportation_name'], true) && in_array('noms', $show, true) => 'names',
                    default => null,
                };
                if ($kind === null) continue;
                $shape = [];
                foreach ($lines as $line) {
                    $pts = array_map(fn(array $q): array => $at(...$q), $line);
                    if (!self::near($pts, $r) || $type === 3 && self::tiny($pts, $r / 200)) continue;
                    $pts = self::thin($pts, $step);
                    if ($type === 1 || count($pts) > ($type === 3 ? 2 : 1)) $shape[] = $pts;
                }
                if (!$shape) continue;
                if ($kind === 'names') {
                    $text = trim((string)($p['name:fr'] ?? $p['name'] ?? ''));
                    // Une rue coupée en morceaux, ou à cheval sur deux tuiles, ne se nomme qu'une fois.
                    if ($text === '' || isset($said[$text])) continue;
                    $pts = $shape[0];
                    [$px, $py] = $pts[intdiv(count($pts), 2)];
                    if (max(abs($px), abs($py)) > $r) continue;
                    $said[$text] = true;
                    $out['names'][] = ['t' => mb_substr($text, 0, 60), 'x' => $px, 'y' => $py, 'k' => ['place' => 1, 'mountain_peak' => 2, 'water_name' => 3, 'transportation_name' => 4][$name]];
                } elseif ($kind === 'roads') $out['roads'][] = ['c' => self::ROADS[$class], 'd' => array_map(self::flat(...), $shape)];
                elseif ($kind === 'buildings') foreach ($shape as $pts) $houses[] = [min(array_map(fn(array $q): float => hypot(...$q), $pts)), self::flat($pts)];
                else $out[$kind][] = array_map(self::flat(...), $shape);
            }
        }
        usort($out['names'], fn(array $a, array $b): int => $a['k'] <=> $b['k']);
        $out['names'] = array_slice($out['names'], 0, 150);
        usort($houses, fn(array $a, array $b): int => $a[0] <=> $b[0]);
        $left = max(self::HOUSES, self::HEAVY - strlen((string)json_encode($out)));
        foreach ($houses as [, $flat]) {
            if (($left -= strlen((string)json_encode($flat)) + 3) < 0) break;
            $out['buildings'][] = [$flat];
        }
        return ['lat' => $lat, 'lon' => $lon, 'r' => (int)round($r)] + $out;
    }

    private function read(string $url): string
    {
        if ($this->get) return ($this->get)($url);
        $r = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 8, 'ignore_errors' => true, 'header' => 'User-Agent: BouteilleOcean/1.0 (+https://bouteilleocean.com)']]));
        $code = (int)(explode(' ', $http_response_header[0] ?? '')[1] ?? 0);
        // Au large, une tuile vide peut manquer.
        if ($code === 204 || $code === 404) return '';
        if ($r === false || $code !== 200) throw new RuntimeException("Carte : réponse $code");
        return $r;
    }

    /** @return array{int, int} tuile qui contient ce point */
    private static function tile(float $lat, float $lon, int $n): array
    {
        $s = sin(deg2rad(max(-85.05, min(85.05, $lat))));
        return [(int)floor(($lon + 180) / 360 * $n), (int)floor((0.5 - log((1 + $s) / (1 - $s)) / (4 * M_PI)) * $n)];
    }

    /** Le tracé passe-t-il dans le carré de la carte ? */
    private static function near(array $pts, float $r): bool
    {
        $x = array_column($pts, 0);
        $y = array_column($pts, 1);
        return $pts && min($x) <= $r && max($x) >= -$r && min($y) <= $r && max($y) >= -$r;
    }

    /** Surface trop petite pour se voir sur cette carte. */
    private static function tiny(array $pts, float $size): bool
    {
        $x = array_column($pts, 0);
        $y = array_column($pts, 1);
        return max($x) - min($x) < $size && max($y) - min($y) < $size;
    }

    /** Retire les points trop proches du précédent : invisibles, ils pèseraient pour rien. */
    private static function thin(array $pts, float $step): array
    {
        $out = [];
        $last = count($pts) - 1;
        foreach ($pts as $i => $p) if (!$out || $i === $last || hypot($p[0] - $out[count($out) - 1][0], $p[1] - $out[count($out) - 1][1]) >= $step) $out[] = $p;
        return $out;
    }

    /** Points en une seule liste : le premier, puis l'écart avec le précédent. */
    private static function flat(array $pts): array
    {
        $out = [];
        $px = $py = 0;
        foreach ($pts as [$x, $y]) { array_push($out, $x - $px, $y - $py); $px = $x; $py = $y; }
        return $out;
    }

    /**
     * Lit une tuile « Mapbox Vector Tile » : https://github.com/mapbox/vector-tile-spec.
     * @param ?string[] $only couches utiles, toutes si null : les numéros et les commerces d'une grande ville font l'essentiel du travail
     * @return array<string, list<array{int, array<string, mixed>, list<list<array{float, float}>>}>> par couche : type, propriétés, tracés en fraction de tuile
     */
    public static function layers(string $data, ?array $only = null): array
    {
        $out = [];
        foreach (self::fields($data) as [$k, $layer]) {
            if ($k !== 3) continue;
            $name = '';
            $extent = 4096;
            $keys = $values = $features = [];
            foreach (self::fields($layer) as [$k, $v]) {
                match ($k) { 1 => $name = $v, 2 => $features[] = $v, 3 => $keys[] = $v, 4 => $values[] = self::value($v), 5 => $extent = $v, default => null };
                if ($only !== null && $name !== '' && !in_array($name, $only, true)) continue 2;
            }
            foreach ($features as $f) {
                $type = 0;
                $tags = $geo = [];
                foreach (self::fields($f) as [$k, $v]) match ($k) { 2 => $tags = self::ints($v), 3 => $type = $v, 4 => $geo = self::ints($v), default => null };
                $p = [];
                for ($i = 0; $i + 1 < count($tags); $i += 2) $p[$keys[$tags[$i]] ?? ''] = $values[$tags[$i + 1]] ?? null;
                $out[$name][] = [$type, $p, self::lines($geo, $extent)];
            }
        }
        return $out;
    }

    /** @return list<list<array{float, float}>> */
    private static function lines(array $geo, int $extent): array
    {
        $out = [];
        $x = $y = 0;
        for ($i = 0; $i < count($geo);) {
            $cmd = $geo[$i] & 7;
            $n = $geo[$i++] >> 3;
            if ($cmd === 7) { if ($out) $out[count($out) - 1][] = $out[count($out) - 1][0]; continue; }
            for (; $n > 0 && $i + 1 < count($geo); $n--) {
                $x += ($geo[$i] >> 1) ^ -($geo[$i] & 1);
                $y += ($geo[$i + 1] >> 1) ^ -($geo[$i + 1] & 1);
                $i += 2;
                if ($cmd === 1) $out[] = [];
                if ($out) $out[count($out) - 1][] = [$x / $extent, $y / $extent];
            }
        }
        return $out;
    }

    /** Champs d'un message protobuf : numéro et valeur brute. */
    private static function fields(string $s): Generator
    {
        for ($i = 0, $end = strlen($s); $i < $end;) {
            $tag = self::varint($s, $i);
            $wire = $tag & 7;
            if ($wire === 0) $v = self::varint($s, $i);
            else {
                $len = match ($wire) { 1 => 8, 5 => 4, 2 => self::varint($s, $i), default => throw new RuntimeException('Carte : tuile illisible') };
                $v = substr($s, $i, $len);
                $i += $len;
            }
            yield [$tag >> 3, $v];
        }
    }

    private static function varint(string $s, int &$i): int
    {
        for ($n = 0, $shift = 0; $shift < 64; $shift += 7) {
            if (!isset($s[$i])) throw new RuntimeException('Carte : tuile coupée');
            $c = ord($s[$i++]);
            $n |= ($c & 127) << $shift;
            if ($c < 128) return $n;
        }
        throw new RuntimeException('Carte : tuile illisible');
    }

    /** @return int[] */
    private static function ints(string $s): array
    {
        $out = [];
        for ($i = 0; $i < strlen($s);) $out[] = self::varint($s, $i);
        return $out;
    }

    private static function value(string $s): mixed
    {
        foreach (self::fields($s) as [$k, $v]) return match ($k) { 2 => unpack('g', $v)[1], 3 => unpack('e', $v)[1], default => $v };
        return null;
    }
}
