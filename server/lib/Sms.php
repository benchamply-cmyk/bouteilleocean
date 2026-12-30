<?php
declare(strict_types=1);

/**
 * Envoi d'un SMS par l'API d'OVHcloud, avec une clé limitée à l'envoi. Chaque message est payant.
 * Sans nom d'expéditeur (OVHcloud demande un justificatif pour en créer un), il part d'un numéro court, France seulement, où un message avec un lien est bloqué : n'écrire aucun lien.
 */
final class Sms
{
    /** @param array{key: string, secret: string, consumer: string, service: string, sender: string} $c */
    public function __construct(private array $c) {}

    public static function ready(array $c): bool
    {
        foreach (['key', 'secret', 'consumer', 'service'] as $k) if (($c[$k] ?? '') === '') return false;
        return true;
    }

    public function send(string $to, string $text): bool
    {
        $url = 'https://eu.api.ovh.com/1.0/sms/' . rawurlencode($this->c['service']) . '/jobs';
        // Sans mention STOP : c'est un message de service demandé par la personne, pas une publicité.
        $body = (string)json_encode(['message' => $text, 'receivers' => [$to]] + (($this->c['sender'] ?? '') === '' ? ['senderForResponse' => true] : ['sender' => $this->c['sender']]) + [ 'noStopClause' => true, 'priority' => 'high', 'validityPeriod' => 10], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $t = (string)time();
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_HTTPHEADER => [
            'Content-Type: application/json', "X-Ovh-Application: {$this->c['key']}", "X-Ovh-Consumer: {$this->c['consumer']}", "X-Ovh-Timestamp: $t",
            'X-Ovh-Signature: $1$' . sha1("{$this->c['secret']}+{$this->c['consumer']}+POST+$url+$body+$t")]]);
        $out = json_decode((string)curl_exec($c), true);
        $code = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        $ok = $code === 200 && ($out['validReceivers'] ?? []) !== [];
        // Jamais le numéro ni le code dans les journaux.
        if (!$ok) error_log("bouteille-ocean, SMS refusé : $code");
        return $ok;
    }
}
