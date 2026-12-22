<?php
declare(strict_types=1);

/** Demandes relayées par Netlify, signées en HS256 dans l'en-tête x-nf-sign. */
final class Relay
{
    /**
     * Adresse IP du visiteur, ou null si la demande ne vient pas de notre site.
     * L'adresse annoncée n'est crue qu'avec une signature valable, sinon elle permettrait de contourner les limites d'usage.
     */
    public static function clientIp(string $key, array $headers, string $remote, int $now): ?string
    {
        if ($key === '') return $remote;
        $p = explode('.', (string)($headers['x-nf-sign'] ?? ''));
        if (count($p) !== 3 || !hash_equals(hash_hmac('sha256', "$p[0].$p[1]", $key, true), self::decode($p[2]))) return null;
        $head = json_decode(self::decode($p[0]), true);
        $claims = json_decode(self::decode($p[1]), true);
        if (($head['alg'] ?? '') !== 'HS256' || ($claims['iss'] ?? '') !== 'netlify' || (int)($claims['exp'] ?? 0) < $now) return null;
        return filter_var($headers['x-nf-client-connection-ip'] ?? '', FILTER_VALIDATE_IP) ?: $remote;
    }

    private static function decode(string $s): string { return (string)base64_decode(strtr($s, '-_', '+/')); }
}
