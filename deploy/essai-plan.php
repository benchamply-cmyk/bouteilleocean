<?php
// Dessine la carte des environs avec les vraies tuiles d'OpenFreeMap, autour de lieux publics : php deploy/essai-plan.php. Le premier dessin est écrit en entier, pour le regarder.
declare(strict_types=1);
require __DIR__ . '/../server/lib/Plan.php';
$bad = 0;
// Lieu, position, rayon en mètres, ce qui doit s'y trouver.
foreach ([
    ['Port-Navalo', 47.5480, -2.9180, 1000, ['water', 'roads', 'buildings']], ['Brest', 48.3850, -4.4890, 2000, ['water', 'roads', 'buildings']],
    ['Paris', 48.8530, 2.3499, 2000, ['water', 'roads', 'buildings']], ['Mexico', 19.4326, -99.1332, 2000, ['roads', 'buildings']],
    ['Pointe-à-Pitre', 16.2411, -61.5331, 500, ['roads', 'buildings']], ['Plein océan', 30.0, -40.0, 2000, ['water']],
] as [$name, $lat, $lon, $r, $want]) {
    $t = microtime(true);
    try {
        $p = (new Plan())->draw($lat, $lon, $r, ['chemins', 'batiments', 'noms']);
        if ($name === 'Port-Navalo') echo 'DESSIN ', base64_encode(gzencode(json_encode($p), 9)), "\n";
        $counts = array_map(count(...), array_filter($p, is_array(...)));
        $miss = array_filter($want, static fn(string $k): bool => empty($p[$k]));
        printf("%s %s %d m : %s, %d ko, %.1f s%s\n", $miss ? 'VIDE' : 'ok  ', $name, $r, json_encode($counts), strlen(json_encode($p)) / 1000, microtime(true) - $t, $miss ? ', manque ' . implode(', ', $miss) : '');
        $bad += $miss ? 1 : 0;
    } catch (Throwable $e) { $bad++; echo "NON  $name : ", $e->getMessage(), "\n"; }
    sleep(1);
}
// À relire pour voir le dessin : base64 -d | gunzip.
exit($bad ? 1 : 0);
