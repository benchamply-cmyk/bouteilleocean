<?php
// Interroge le vrai service d'adresses, avec des lieux publics : php deploy/essai-lieux.php [lien court Google Maps…]
declare(strict_types=1);
require __DIR__ . '/../server/lib/Lieux.php';
$near = static fn(array $a, float $lat, float $lon): float => 6371 * 2 * asin(sqrt(sin(deg2rad($lat - $a['lat']) / 2) ** 2 + cos(deg2rad($lat)) * cos(deg2rad($a['lat'])) * sin(deg2rad($lon - $a['lon']) / 2) ** 2));
$l = new Lieux();
$bad = 0;
// Texte tapé, position attendue, écart admis en km.
foreach ([
    ['Avenida Francisco I. Madero 17, Ciudad de México', 19.4336, -99.1395, 2], ['Paseo de la Reforma 222, Juárez, Cuauhtémoc, 06600 Ciudad de México, CDMX, Mexique', 19.4290, -99.1625, 3],
    ['Calle 60 480, Centro, Mérida, Yucatán', 20.9690, -89.6230, 3], ['Quinta Avenida, Playa del Carmen', 20.6270, -87.0740, 4], ['Zócalo Mexico', 19.4326, -99.1332, 2], ['Cancun', 21.1619, -86.8515, 20],
    ['12 rue de Siam, Brest', 48.3850, -4.4890, 1.5], ['Vieux-Port Marseille', 43.2950, 5.3740, 2], ['10 Downing Street London', 51.5034, -0.1276, 1],
] as [$q, $lat, $lon, $max]) {
    try { $r = $l->find($q, 'fr'); } catch (RuntimeException $e) { $r = []; echo $e->getMessage(), "\n"; }
    $d = $r ? $near($r[0], $lat, $lon) : INF;
    if ($d > $max) $bad++;
    printf("%s %s\n", $d > $max ? 'LOIN' : 'ok  ', $q);
    foreach (array_slice($r, 0, 3) as $p) printf("       %.1f km : %s | %s | vue %s km\n", $near($p, $lat, $lon), $p['label'], $p['detail'], $p['km']);
    sleep(1);
}
foreach (array_slice($argv, 1) as $link) { $u = $l->open($link); echo $u === null ? 'lien sans réponse' : 'lien ouvert : ' . $u, "\n"; }
exit($bad > 2 ? 1 : 0);
