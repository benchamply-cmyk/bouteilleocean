<?php
declare(strict_types=1);

/** Envoi d'un e-mail en texte, avec un fichier joint au besoin, par une boîte authentifiée. Un message par connexion : le site en envoie peu. */
final class Smtp
{
    public function __construct(private string $server, private string $from, #[SensitiveParameter] private string $password) {}

    /** Vrai si la boîte a accepté le mot de passe au dernier appel : un destinataire refusé n'est pas une panne de la boîte. */
    public bool $opened = false;

    /**
     * Faux si le message n'a pas été accepté.
     * @param ?array{name: string, type: string, data: string} $file fichier joint
     */
    public function send(string $to, string $subject, string $body, ?array $file = null): bool
    {
        if (preg_match('/[\s<>]/', $to)) return false;
        $domain = substr((string)strrchr($this->from, '@'), 1);
        return $this->talk([["MAIL FROM:<{$this->from}>", '250'], ["RCPT TO:<$to>", '25'], ['DATA', '354'], [$this->message($to, $subject, $body, $domain, $file) . "\r\n.", '250']], $file === null ? 10 : 25);
    }

    /** Vrai si la boîte répond et accepte le mot de passe. N'envoie aucun message. */
    public function check(): bool { return $this->talk([]); }

    /** Ouvre la boîte, puis déroule les étapes. Le journal ne reçoit que l'étape, jamais une adresse ni le mot de passe. */
    private function talk(array $steps, int $patience = 10): bool
    {
        $this->opened = false;
        $s = @stream_socket_client($this->server, $no, $why, 8);
        if ($s === false) { error_log('bouteille-ocean, e-mail : boîte injoignable'); return false; }
        stream_set_timeout($s, $patience);
        $domain = substr((string)strrchr($this->from, '@'), 1);
        $open = [['', '220'], ["EHLO $domain", '250'], ['AUTH LOGIN', '334'], [base64_encode($this->from), '334'], [base64_encode($this->password), '235']];
        $ok = true;
        foreach ([...$open, ...$steps] as $i => [$line, $expect]) {
            if ($line !== '' && !self::write($s, "$line\r\n")) { error_log("bouteille-ocean, e-mail : coupé à l'étape $i"); $ok = false; break; }
            if (!str_starts_with(self::answer($s), $expect)) { error_log("bouteille-ocean, e-mail : refusé à l'étape $i"); $ok = false; break; }
            if ($i === count($open) - 1) $this->opened = true;
        }
        @fwrite($s, "QUIT\r\n");
        fclose($s);
        return $ok;
    }

    /** Un message avec un fichier ne part pas toujours en une fois. */
    private static function write($s, string $data): bool
    {
        for ($at = 0; $at < strlen($data); $at += $n) if (!($n = @fwrite($s, substr($data, $at, 65536)))) return false;
        return true;
    }

    /** Dernière ligne d'une réponse, qui peut en compter plusieurs : « 250-… » continue, « 250 … » termine. */
    private static function answer($s): string
    {
        do { $l = (string)fgets($s, 1000); } while (($l[3] ?? '') === '-');
        return $l;
    }

    private function message(string $to, string $subject, string $body, string $domain, ?array $file): string
    {
        [$headers, $content] = self::content($body, $file);
        return implode("\r\n", [
            'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000', "From: Bouteille Ocean <{$this->from}>", "To: <$to>", 'Subject: ' . mb_encode_mimeheader($subject, 'UTF-8'),
            'Message-ID: <' . bin2hex(random_bytes(16)) . "@$domain>", ...$headers, '', $content,
        ]);
    }

    /**
     * En-têtes et corps d'un message, communs à la boîte et à l'envoi simple de l'hébergement.
     * @return array{string[], string}
     */
    public static function content(string $body, ?array $file = null): array
    {
        $code = static fn(string $t): string => rtrim(chunk_split(base64_encode($t), 76, "\r\n"));
        $text = ['Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64'];
        if ($file === null) return [['MIME-Version: 1.0', ...$text], $code($body)];
        $cut = 'bo-' . bin2hex(random_bytes(16));
        return [['MIME-Version: 1.0', "Content-Type: multipart/mixed; boundary=\"$cut\""], implode("\r\n", [
            "--$cut", ...$text, '', $code($body),
            "--$cut", "Content-Type: {$file['type']}; name=\"{$file['name']}\"", 'Content-Transfer-Encoding: base64', "Content-Disposition: attachment; filename=\"{$file['name']}\"", '', $code($file['data']),
            "--$cut--"])];
    }
}
