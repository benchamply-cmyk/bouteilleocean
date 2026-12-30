<?php
declare(strict_types=1);

require_once __DIR__ . '/Externe.php';
require_once __DIR__ . '/Sms.php';

/**
 * Autres identités d'un compte : téléphone, Google, Apple. Chacune mène au même compte, et le code (e-mail ou SMS) marche toujours.
 * Un compte créé avec un téléphone n'a pas d'adresse : son numéro (+33…) tient la place de l'adresse dans users.email, et aucun e-mail ne lui est envoyé.
 */
trait Acces
{
    /** Modes que le serveur sait proposer, donc ceux dont tous les réglages sont là. @return string[] */
    private function offered(): array
    {
        return array_values(array_filter(['telephone', 'apple', 'google'], fn(string $w): bool => $w === 'telephone' ? ($this->login['sms'] ?? null) !== null : $this->externe()->has($w)));
    }

    private function externe(): Externe { return new Externe($this->login, $this->site, $this->login['http'] ?? null); }

    // ---------- Téléphone ----------

    /** « 06 12 34 56 78 » devient « +33612345678 ». Null si ce n'est pas un numéro d'un pays admis : un SMS lointain coûte cher, et les fraudeurs en vivent. */
    private function phone(string $s): ?string
    {
        if (($this->login['sms'] ?? null) === null) return null;
        $n = (string)preg_replace(['/[\s.()-]+/', '/^00/', '/^0(?=[1-9]\d{8}$)/'], ['', '+', '+33'], $s);
        if (!preg_match('/^\+[1-9]\d{7,14}$/', $n)) return null;
        foreach ($this->login['sms_prefixes'] ?? ['+33'] as $p) if (str_starts_with($n, $p)) return $n;
        return null;
    }

    private static function isPhone(string $id): bool { return str_starts_with($id, '+'); }

    private function sendSms(string $phone, string $code, string $lang, string $ip): bool
    {
        $now = ($this->clock)();
        // Un SMS est payant : limites plus basses que pour un e-mail, et un plafond pour tout le service.
        if (!$this->store->allow('sms:' . $this->hash('email', $phone), 5, 86400, $now) || !$this->store->allow('sms-ip:' . $this->hash('ip', $ip), 10, 86400, $now) || !$this->store->allow('sms-tous', $this->login['sms_a_day'] ?? 100, 86400, $now)) {
            throw new ApiError(429, 'trop_de_demandes', 'Trop de SMS demandés. Réessaie demain, ou utilise une autre façon de te connecter.');
        }
        return ($this->login['sms'])($phone, $lang === 'en' ? "Your Bouteille Ocean code: $code" : "Ton code Bouteille Ocean : $code");
    }

    /** Avant l'effacement d'un compte inutilisé qui n'a qu'un téléphone. */
    private function warnBySms(array $user): bool
    {
        return self::isPhone($user['email']) && ($this->login['sms'] ?? null) !== null && ($this->login['sms'])($user['email'], $user['lang'] === 'en'
            ? "Bouteille Ocean: unused for almost 3 years, your account will be erased in one month. To keep it, sign in once."
            : "Bouteille Ocean : inutilisé depuis presque 3 ans, ton compte sera effacé dans un mois. Pour le garder, connecte-toi une fois.");
    }

    /** Compte relié à une adresse ou à un numéro prouvé. */
    private function find(string $id): ?array
    {
        return self::isPhone($id) ? $this->owner('telephone', $id) : $this->store->one('SELECT * FROM users WHERE email = ?', [$id]);
    }

    private function owner(string $provider, string $sub): ?array
    {
        return $this->store->one('SELECT u.* FROM identites i JOIN users u ON u.id = i.user_id WHERE i.provider = ? AND i.sub = ?', [$provider, $sub]);
    }

    // ---------- Google et Apple ----------

    private function keep(string $kind, string $secret, array $data): void
    {
        $now = ($this->clock)();
        $this->store->run('DELETE FROM epreuves WHERE expires_at < ?', [self::iso($now)]);
        $this->store->run('INSERT INTO epreuves (k, data, expires_at) VALUES (?, ?, ?)', [$this->hash($kind, $secret), json_encode($data), self::iso($now + 900)]);
    }

    private function kept(string $kind, string $secret): ?array
    {
        $r = $this->store->one('SELECT data FROM epreuves WHERE k = ? AND expires_at > ?', [$this->hash($kind, $secret), self::iso(($this->clock)())]);
        return $r === null ? null : json_decode($r['data'], true);
    }

    /** Lit et retire : de deux demandes simultanées, une seule réussit. */
    private function take(string $kind, string $secret): ?array
    {
        $data = $this->kept($kind, $secret);
        return $data !== null && $this->store->run('DELETE FROM epreuves WHERE k = ?', [$this->hash($kind, $secret)]) === 1 ? $data : null;
    }

    private function calm(string $ip): void
    {
        if (!$this->store->allow('acces:' . $this->hash('ip', $ip), 60, 3600, ($this->clock)())) throw new ApiError(429, 'trop_de_demandes', 'Trop de demandes. Réessaie dans quelques minutes.');
    }

    private static function late(): ApiError { return new ApiError(401, 'billet', 'La demande a expiré. Réessaie.'); }

    /** Départ. La preuve reste dans la page ou l'app : sans elle, le billet du retour ne sert à rien. */
    private function depart(array $in, ?array $user, string $ip): array
    {
        $this->calm($ip);
        $who = self::text($in, 'with', 10);
        if (!$this->externe()->has($who)) throw new ApiError(404, 'introuvable', 'Adresse inconnue.');
        $link = ($in['link'] ?? false) === true;
        if ($link && $user === null) throw new ApiError(401, 'connexion', 'Connecte-toi.');
        [$state, $nonce, $proof] = [self::secret(), self::secret(), self::secret()];
        $this->keep('depart', $state, ['with' => $who, 'nonce' => $nonce, 'proof' => $this->hash('preuve', $proof), 'app' => ($in['app'] ?? false) === true, 'link' => $link ? $user['id'] : null]);
        return ['url' => $this->externe()->url($who, $state, $nonce, self::lang($in)), 'proof' => $proof];
    }

    /** Retour de Google ou d'Apple dans le navigateur. Rien n'est ouvert ici : la page échange le billet avec sa preuve. */
    private function comeBack(string $who, string $form): array
    {
        parse_str($form, $in);
        $get = fn(string $k): string => is_string($in[$k] ?? null) ? $in[$k] : '';
        $d = $get('state') === '' ? null : $this->take('depart', $get('state'));
        $to = ($d['app'] ?? false) ? 'bouteilleocean://connexion?' : "{$this->site}/connexion#";
        if ($d === null || $d['with'] !== $who || $get('code') === '') return ['__redirect' => $to . 'refus=1'];
        try { $id = $this->externe()->identity($who, $get('code'), $d['nonce'], ($this->clock)()); }
        catch (RuntimeException $e) { error_log('bouteille-ocean : ' . $e->getMessage()); $id = null; }
        if ($id === null) return ['__redirect' => "{$to}refus=1"];
        $ticket = self::secret();
        $this->keep('billet', $ticket, ['refresh' => $this->seal($id['refresh'])] + $id + $d);
        return ['__redirect' => "{$to}billet=$ticket"];
    }

    /**
     * Échange le billet. Réponse : une connexion, ou « need » quand il faut d'abord prouver son adresse (code) ou choisir (choix).
     * Un compte existant n'est jamais rattaché sur la seule foi d'une adresse dont Google ne répond plus.
     */
    private function ticket(array $in, ?array $me, string $ip, array $headers): array
    {
        $this->calm($ip);
        $ticket = self::text($in, 'billet', 64);
        $t = $this->kept('billet', $ticket);
        if ($t === null || !hash_equals($t['proof'], $this->hash('preuve', self::text($in, 'proof', 64)))) throw self::late();
        $known = $this->owner($t['with'], $t['sub']);
        if ($t['link'] !== null) {
            if ($me === null || $me['id'] !== $t['link']) throw self::late();
            $this->spend($ticket, $me['id'], $t);
            return ['linked' => true];
        }
        if ($known !== null) {
            if ($this->take('billet', $ticket) === null) throw self::late();
            return $this->enter($known, $in, $headers);
        }
        // Le code prouve l'adresse ou le numéro du compte à relier : il peut être différent de l'adresse de Google ou d'Apple.
        if (isset($in['code'])) $user = $this->account($this->proved($in, $ip));
        else {
            if (!$t['sure']) return ['need' => 'code', 'email' => $t['email']];
            $user = $this->find($t['email']);
            // Adresse masquée et inconnue : la personne a peut-être déjà un compte sous sa vraie adresse.
            if ($user === null && $t['masked'] && ($in['create'] ?? false) !== true) return ['need' => 'choix', 'email' => ''];
            if ($user === null) {
                if (!$this->admitted($t['email'])) throw new ApiError(403, 'beta', 'Pendant la bêta, un compte se crée avec une adresse invitée. Si tu as déjà un compte, relie-le avec son adresse e-mail.');
                $user = $this->account($t['email']);
            }
        }
        if ($user['blocked']) throw new ApiError(403, 'bloque', 'Ce compte est bloqué.');
        $this->spend($ticket, $user['id'], $t);
        return $this->enter($user, $in, $headers);
    }

    private function spend(string $ticket, string $userId, array $t): void
    {
        if ($this->take('billet', $ticket) === null) throw self::late();
        $this->attach($userId, $t['with'], $t['sub'], $t['refresh']);
    }

    // ---------- Relier et retirer ----------

    /** Une seule identité de chaque sorte par compte : en relier une autre remplace l'ancienne. */
    private function attach(string $userId, string $who, string $sub, string $refresh = ''): void
    {
        $owner = $this->owner($who, $sub);
        if ($owner !== null && $owner['id'] !== $userId) throw new ApiError(409, 'autre_compte', 'Déjà relié à un autre compte Bouteille Ocean.');
        $this->detach($userId, $who, $owner === null);
        $this->store->run('INSERT INTO identites (provider, sub, user_id, refresh, created_at) VALUES (?, ?, ?, ?, ?)', [$who, $sub, $userId, $refresh, self::iso(($this->clock)())]);
        if ($owner !== null) return;
        [$fr, $en] = ['telephone' => ['un numéro de téléphone', 'a phone number'], 'google' => ['un compte Google', 'a Google account'], 'apple' => ['un compte Apple', 'an Apple account']][$who];
        // Un accès ajouté par quelqu'un d'autre se remarque ainsi tout de suite.
        $this->tell($userId, ['Nouvel accès à ton compte', 'New way into your account'], [
            "Ton compte Bouteille Ocean s'ouvre maintenant aussi avec $fr.\n\nSi ce n'est pas toi : {$this->site}/mes-bouteilles, « Mon compte », retire cet accès et déconnecte les autres appareils.",
            "Your Bouteille Ocean account can now also be opened with $en.\n\nIf this wasn't you: {$this->site}/mes-bouteilles, “My account”, remove it and sign out the other devices."]);
    }

    private function detach(string $userId, string $who, bool $revoke = true): void
    {
        $i = $this->store->one('SELECT refresh FROM identites WHERE user_id = ? AND provider = ?', [$userId, $who]);
        if ($i === null) return;
        $this->store->run('DELETE FROM identites WHERE user_id = ? AND provider = ?', [$userId, $who]);
        if ($revoke && $who === 'apple') $this->forgetApple($i['refresh']);
    }

    /** Sans réponse d'Apple, l'effacement chez nous a lieu quand même. */
    private function forgetApple(string $sealed): void
    {
        try { $this->externe()->revoke($this->unseal($sealed), ($this->clock)()); } catch (Throwable $e) { error_log('bouteille-ocean, retrait chez Apple : ' . $e->getMessage()); }
    }

    private function access(array $user, string $method, string $rest, array $in, string $ip): array
    {
        if ($method === 'GET' && $rest === '') return ['linked' => array_column($this->store->all('SELECT provider FROM identites WHERE user_id = ? ORDER BY provider', [$user['id']]), 'provider'), 'offered' => $this->offered()];
        if ($method === 'POST' && $rest === '/telephone/code') {
            if (!self::isPhone($this->email($in))) throw new ApiError(422, 'telephone', 'Numéro de téléphone invalide.');
            return $this->sendCode($in, $ip, member: true);
        }
        // Relier un numéro : le code reçu par SMS prouve qu'il est à la personne.
        if ($method === 'POST' && $rest === '/telephone') {
            $phone = $this->proved($in, $ip);
            if (!self::isPhone($phone)) throw new ApiError(422, 'telephone', 'Numéro de téléphone invalide.');
            $this->attach($user['id'], 'telephone', $phone);
            if (self::isPhone($user['email'])) $this->store->run('UPDATE users SET email = ? WHERE id = ?', [$phone, $user['id']]);
            return ['ok' => true];
        }
        if ($method === 'DELETE' && preg_match('#^/(telephone|google|apple)$#', $rest, $m)) {
            // Un compte sans adresse e-mail garde son numéro : sans lui, plus personne n'y entrerait.
            if ($m[1] === 'telephone' && self::isPhone($user['email'])) throw new ApiError(409, 'dernier', 'Ce numéro est la seule adresse de ton compte.');
            $this->detach($user['id'], $m[1]);
            return ['ok' => true];
        }
        throw new ApiError(404, 'introuvable', 'Adresse inconnue.');
    }

    /** Le jeton d'Apple, utile seulement pour retirer l'autorisation, est gardé chiffré. */
    private function seal(string $s): string
    {
        if ($s === '') return '';
        $iv = random_bytes(12);
        $out = openssl_encrypt($s, 'aes-256-gcm', hash_hmac('sha256', 'chiffre', $this->key, true), OPENSSL_RAW_DATA, $iv, $tag);
        return base64_encode($iv . $out . $tag);
    }

    private function unseal(string $s): string
    {
        $b = (string)base64_decode($s);
        return strlen($b) < 29 ? '' : (string)openssl_decrypt(substr($b, 12, -16), 'aes-256-gcm', hash_hmac('sha256', 'chiffre', $this->key, true), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, -16));
    }
}
