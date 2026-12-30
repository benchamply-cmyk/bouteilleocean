<?php
declare(strict_types=1);

/** Itinéraire calculé par Google (Routes API). La clé reste sur le serveur. Rien n'est gardé : Google l'interdit, et la position de la personne ne regarde qu'elle. */
final class Trajet
{
    private const URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';

    public function __construct(private string $key) {}

    /**
     * @param array{lat: float, lon: float} $from
     * @param array{lat: float, lon: float} $to
     * @return array{line: string, m: int, s: int}|null null : aucun chemin entre les deux
     */
    public function find(array $from, array $to, bool $walk): ?array
    {
        $at = fn(array $p): array => ['location' => ['latLng' => ['latitude' => $p['lat'], 'longitude' => $p['lon']]]];
        // Sans trafic ni étapes : le calcul le moins cher. Le masque limite la réponse à ce qui s'affiche.
        $ask = ['origin' => $at($from), 'destination' => $at($to), 'travelMode' => $walk ? 'WALK' : 'DRIVE'] + ($walk ? [] : ['routingPreference' => 'TRAFFIC_UNAWARE']);
        $r = @file_get_contents(self::URL, false, stream_context_create(['http' => ['method' => 'POST', 'timeout' => 10, 'ignore_errors' => true, 'content' => json_encode($ask),
            'header' => "Content-Type: application/json\r\nX-Goog-Api-Key: {$this->key}\r\nX-Goog-FieldMask: routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline"]]));
        return self::parse($r === false ? '' : $r);
    }

    public static function parse(string $answer): ?array
    {
        $out = json_decode($answer, true);
        // Le message de Google dit pourquoi (clé refusée, API éteinte) : il va dans le journal du serveur, jamais à la personne.
        if (!is_array($out) || isset($out['error'])) throw new RuntimeException('Routes API : ' . (is_array($out) ? $out['error']['message'] ?? 'refus' : 'pas de réponse'));
        $r = $out['routes'][0] ?? null;
        if (!isset($r['polyline']['encodedPolyline'])) return null;
        return ['line' => $r['polyline']['encodedPolyline'], 'm' => (int)($r['distanceMeters'] ?? 0), 's' => (int)rtrim((string)($r['duration'] ?? '0'), 's')];
    }
}
