<?php
declare(strict_types=1);

/** Notification immédiate sur iPhone, envoyée directement à Apple (APNs), sans autre intermédiaire. */
final class Push
{
    private const URL = 'https://api.push.apple.com/3/device/';
    /** Apple refuse un jeton de plus d'une heure, et n'en veut pas un nouveau plus d'une fois toutes les 20 minutes. */
    private const RENEW = 2400;

    /** @param Closure(): int $clock */
    public function __construct(private Store $store, #[SensitiveParameter] private string $pem, private string $keyId, private string $team, private string $app, private Closure $clock) {}

    /** Apple n'accepte que HTTP/2. */
    public static function possible(): bool { return function_exists('curl_version') && (curl_version()['features'] & CURL_VERSION_HTTP2) !== 0; }

    /**
     * @param array<string, string> $data page à ouvrir quand la notification est touchée
     * @return ?bool vrai : acceptée ; faux : cet appareil n'en reçoit plus ; null : panne
     */
    public function send(string $device, string $title, string $text, array $data, string $group): ?bool
    {
        // expo-notifications lit la page à ouvrir sous « body ».
        $body = json_encode(['aps' => ['alert' => ['title' => $title, 'body' => $text], 'sound' => 'default', 'thread-id' => $group], 'body' => $data], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        $c = curl_init(self::URL . $device);
        curl_setopt_array($c, [CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_2TLS, CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ['authorization: bearer ' . $this->token(), "apns-topic: {$this->app}", 'apns-push-type: alert', 'apns-priority: 10', 'apns-expiration: ' . (($this->clock)() + 7 * 86400), 'content-type: application/json']]);
        $answer = curl_exec($c);
        $status = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        $why = is_string($answer) ? (string)(json_decode($answer, true)['reason'] ?? '') : curl_error($c);
        $ok = self::verdict($status, $why);
        // Le journal ne reçoit que la raison, jamais l'appareil ni le texte.
        if ($ok === null) error_log("bouteille-ocean, notification : $status $why");
        return $ok;
    }

    public static function verdict(int $status, string $why): ?bool
    {
        if ($status === 200) return true;
        return $status === 410 || in_array($why, ['BadDeviceToken', 'DeviceTokenNotForTopic'], true) ? false : null;
    }

    /** Jeton signé avec la clé d'Apple, gardé d'une demande à l'autre. */
    public function token(): string
    {
        $now = ($this->clock)();
        [$made, $kept] = explode(' ', $this->store->recall('apns') ?? '') + [1 => ''];
        // Une nouvelle clé rend l'ancien jeton inutile.
        $head = self::b64((string)json_encode(['alg' => 'ES256', 'kid' => $this->keyId]));
        if (str_starts_with($kept, "$head.") && (int)$made > $now - self::RENEW && (int)$made <= $now) return $kept;
        $signed = $head . '.' . self::b64((string)json_encode(['iss' => $this->team, 'iat' => $now]));
        if (!openssl_sign($signed, $der, $this->pem, OPENSSL_ALGO_SHA256)) throw new RuntimeException('Clé de notification illisible');
        $token = $signed . '.' . self::b64(self::raw($der));
        $this->store->remember('apns', "$now $token");
        return $token;
    }

    /** OpenSSL emballe la signature (DER) ; Apple attend ses deux nombres de 32 octets à la suite. */
    private static function raw(string $der): string
    {
        $r = substr($der, 4, ord($der[3]));
        $s = substr($der, 6 + strlen($r));
        return implode('', array_map(fn(string $n): string => str_pad(ltrim($n, "\0"), 32, "\0", STR_PAD_LEFT), [$r, $s]));
    }

    private static function b64(string $v): string { return rtrim(strtr(base64_encode($v), '+/', '-_'), '='); }
}
