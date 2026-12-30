<?php
declare(strict_types=1);

/**
 * Connexion avec Google ou Apple : la personne s'identifie chez eux, puis le serveur échange lui-même le code reçu contre son identité.
 * Le jeton d'identité vient directement de Google ou d'Apple en HTTPS : sa signature n'a pas à être vérifiée en plus (OpenID Connect, 3.1.3.7).
 */
final class Externe
{
    private const URLS = [
        'google' => ['https://accounts.google.com/o/oauth2/v2/auth', 'https://oauth2.googleapis.com/token', ['https://accounts.google.com', 'accounts.google.com']],
        'apple' => ['https://appleid.apple.com/auth/authorize', 'https://appleid.apple.com/auth/token', ['https://appleid.apple.com']],
    ];

    /**
     * @param array{google?: array{id: string, secret: string}, apple?: array{id: string, team: string, key_id: string, key: string}} $keys
     * @param ?Closure(string $url, array $form): ?array $http remplacé dans les tests
     */
    public function __construct(private array $keys, private string $site, private ?Closure $http = null) {}

    /** Vrai seulement si tous les réglages y sont : sinon, ni bouton ni adresse. */
    public function has(string $who): bool
    {
        foreach (['google' => ['id', 'secret'], 'apple' => ['id', 'team', 'key_id', 'key']][$who] ?? ['?'] as $f) if (($this->keys[$who][$f] ?? '') === '') return false;
        return true;
    }

    public function url(string $who, string $state, string $nonce, string $lang): string
    {
        $q = ['client_id' => $this->keys[$who]['id'], 'redirect_uri' => $this->back($who), 'response_type' => 'code', 'state' => $state, 'nonce' => $nonce];
        // Apple ne renvoie l'adresse que par un formulaire.
        $q += $who === 'google' ? ['scope' => 'openid email', 'prompt' => 'select_account', 'hl' => $lang] : ['scope' => 'email', 'response_mode' => 'form_post'];
        return self::URLS[$who][0] . '?' . http_build_query($q, '', '&', PHP_QUERY_RFC3986);
    }

    /**
     * sure : Google ou Apple répond de l'adresse aujourd'hui. Google ne le fait que pour gmail.com et ses domaines d'entreprise.
     * @return ?array{sub: string, email: string, sure: bool, masked: bool, refresh: string}
     */
    public function identity(string $who, string $code, string $nonce, int $now): ?array
    {
        $r = $this->post(self::URLS[$who][1], ['grant_type' => 'authorization_code', 'code' => $code, 'redirect_uri' => $this->back($who), 'client_id' => $this->keys[$who]['id'], 'client_secret' => $this->secret($who, $now)]);
        $p = explode('.', is_string($r['id_token'] ?? null) ? $r['id_token'] : '');
        $c = count($p) === 3 ? json_decode((string)base64_decode(strtr($p[1], '-_', '+/')), true) : null;
        if (!is_array($c) || !in_array($c['iss'] ?? null, self::URLS[$who][2], true) || ($c['aud'] ?? null) !== $this->keys[$who]['id'] || (int)($c['exp'] ?? 0) < $now
            || !is_string($c['nonce'] ?? null) || !hash_equals($nonce, $c['nonce']) || !is_string($c['sub'] ?? null) || $c['sub'] === '' || strlen($c['sub']) > 190) return null;
        $yes = fn(string $k): bool => in_array($c[$k] ?? null, [true, 'true'], true);
        $email = strtolower(is_string($c['email'] ?? null) ? $c['email'] : '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) $email = '';
        return ['sub' => $c['sub'], 'email' => $email,
            'sure' => $email !== '' && $yes('email_verified') && ($who === 'apple' || str_ends_with($email, '@gmail.com') || is_string($c['hd'] ?? null)),
            'masked' => $who === 'apple' && ($yes('is_private_email') || str_ends_with($email, '@privaterelay.appleid.com')),
            'refresh' => $who === 'apple' && is_string($r['refresh_token'] ?? null) ? $r['refresh_token'] : ''];
    }

    /** Apple demande que la suppression du compte retire aussi l'autorisation donnée chez lui. */
    public function revoke(string $refresh, int $now): void
    {
        if ($refresh !== '' && $this->has('apple')) $this->post('https://appleid.apple.com/auth/revoke', ['client_id' => $this->keys['apple']['id'], 'client_secret' => $this->secret('apple', $now), 'token' => $refresh, 'token_type_hint' => 'refresh_token']);
    }

    private function back(string $who): string { return "{$this->site}/api/auth/retour/$who"; }

    /** Google donne un secret fixe. Apple attend un jeton signé avec la clé du compte développeur, refait à chaque demande. */
    private function secret(string $who, int $now): string
    {
        $k = $this->keys[$who];
        if ($who === 'google') return $k['secret'];
        $b64 = fn(string $s): string => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
        $text = $b64((string)json_encode(['alg' => 'ES256', 'kid' => $k['key_id']])) . '.' . $b64((string)json_encode(['iss' => $k['team'], 'iat' => $now, 'exp' => $now + 300, 'aud' => 'https://appleid.apple.com', 'sub' => $k['id']], JSON_UNESCAPED_SLASHES));
        $pem = openssl_pkey_get_private($k['key']);
        if ($pem === false || !openssl_sign($text, $der, $pem, OPENSSL_ALGO_SHA256)) throw new RuntimeException('Clé Apple illisible');
        // OpenSSL écrit la signature en DER ; un jeton attend les deux nombres de 32 octets à la suite.
        $at = 3; $raw = '';
        for ($i = 0; $i < 2; $i++) { $n = ord($der[$at]); $raw .= str_pad(ltrim(substr($der, $at + 1, $n), "\0"), 32, "\0", STR_PAD_LEFT); $at += $n + 2; }
        return "$text." . $b64($raw);
    }

    private function post(string $url, array $form): ?array
    {
        if ($this->http !== null) return ($this->http)($url, $form);
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query($form), CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS]);
        $body = curl_exec($c);
        $code = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        $out = is_string($body) ? json_decode($body, true) : null;
        // Le motif seulement (« invalid_client »…), jamais un jeton.
        if ($code !== 200) error_log("bouteille-ocean, connexion externe : $code " . (is_string($out['error'] ?? null) ? substr($out['error'], 0, 40) : curl_error($c)));
        return $code === 200 && is_array($out) ? $out : null;
    }
}
