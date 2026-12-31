<?php
declare(strict_types=1);

/** Page publique d'un voyage en bateau : escales tirées du trajet, et relief autour de la position montrée. */
final class Voyage
{
    /** Un bateau reste à l'escale tant qu'il ne s'éloigne pas de plus de 4 km, et au moins 6 heures. */
    private const STAY_KM = 4;
    private const STAY_S = 6 * 3600;
    /** Tuiles « Terrain Tiles » de Mapzen, données ouvertes. Deux niveaux : la côte de près, et ses montagnes au loin. */
    private const TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
    private const ZOOMS = [10, 13];

    /** @param ?Closure(string $url): (string|false) $fetch remplacé dans les tests */
    public function __construct(private ?Closure $fetch = null) {}

    /**
     * @param array{0: float, 1: float, 2: int}[] $points latitude, longitude, heure Unix, dans l'ordre
     * @return array{lat: float, lon: float, from: int, to: int}[] le premier est le départ
     */
    public static function stops(array $points): array
    {
        $stops = [];
        $close = static function (array $a, array $b) use (&$stops): void {
            if ($stops && $b[2] - $a[2] < self::STAY_S) return;
            $n = count($stops) - 1;
            if ($n >= 0 && self::km([$stops[$n]['lat'], $stops[$n]['lon']], $a) <= 2 * self::STAY_KM) { $stops[$n]['to'] = $b[2]; return; }
            $stops[] = ['lat' => $a[0], 'lon' => $a[1], 'from' => $a[2], 'to' => $b[2]];
        };
        $a = $last = null;
        foreach ($points as $p) {
            if ($a !== null && self::km($a, $p) > self::STAY_KM) { $close($a, $last); $a = null; }
            $a ??= $p;
            $last = $p;
        }
        if ($a !== null) $close($a, $last);
        return $stops;
    }

    public static function km(array $a, array $b): float
    {
        [$la, $lb] = [deg2rad($a[0]), deg2rad($b[0])];
        $h = sin(($lb - $la) / 2) ** 2 + cos($la) * cos($lb) * sin(deg2rad($b[1] - $a[1]) / 2) ** 2;
        return 12742 * asin(min(1, sqrt($h)));
    }

    /** Vrai si la tuile touche les environs de la position montrée : ce serveur ne relaie rien d'autre. */
    public static function around(int $z, int $x, int $y, float $lat, float $lon): bool
    {
        if (!in_array($z, self::ZOOMS, true) || abs($lat) > 85) return false;
        $n = 1 << $z;
        $dx = abs($x - (int)floor(($lon + 180) / 360 * $n));
        $cy = (int)floor((1 - asinh(tan(deg2rad($lat))) / M_PI) / 2 * $n);
        return $x < $n && $y < $n && min($dx, $n - $dx) <= 1 && abs($y - $cy) <= 1;
    }

    public function tile(int $z, int $x, int $y): ?string
    {
        $url = self::TILES . "/$z/$x/$y.png";
        $png = $this->fetch ? ($this->fetch)($url) : @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 8]]));
        return is_string($png) && str_starts_with($png, "\x89PNG") ? $png : null;
    }
}
