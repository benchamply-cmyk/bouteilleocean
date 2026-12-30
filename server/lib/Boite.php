<?php
declare(strict_types=1);

/**
 * Envoi des e-mails : par la boîte authentifiée, signés ; si elle ne marche pas, par l'envoi simple de l'hébergement.
 * Ce repli arrive plus souvent dans les indésirables et ne se voit pas : l'état de la boîte est donc noté, et lu par la surveillance.
 */
final class Boite
{
    /** @param Closure(string $to, string $subject, string $body, ?array $file): bool $plain envoi simple de l'hébergement */
    public function __construct(private Store $store, private ?Smtp $smtp, private Closure $plain, private Closure $clock) {}

    public function send(string $to, string $subject, string $body, ?array $file = null): bool
    {
        $sent = $this->smtp?->send($to, $subject, $body, $file) ?? false;
        $this->note();
        return $sent || ($this->plain)($to, $subject, $body, $file);
    }

    /** Contrôle sans envoyer de message : une fois par jour, après chaque mise en ligne ($mark change), et toutes les 30 minutes pendant une panne. */
    public function verify(string $mark): void
    {
        $now = ($this->clock)();
        [$at, $seen] = explode('|', (string)$this->store->recall('boite-vue'), 2) + ['', ''];
        if ($seen === $mark && (int)$at > $now - (self::works($this->store) === false ? 1800 : 86400)) return;
        $this->store->remember('boite-vue', "$now|$mark");
        $this->smtp?->check();
        $this->note();
    }

    /** Vrai si les e-mails partent signés, faux si la boîte est refusée, injoignable ou sans mot de passe, null si elle n'a pas encore été essayée. */
    public static function works(Store $store): ?bool
    {
        $v = $store->recall('boite');
        return $v === null ? null : $v === 'oui';
    }

    private function note(): void
    {
        $v = $this->smtp?->opened ? 'oui' : 'non';
        if ($this->store->recall('boite') !== $v) $this->store->remember('boite', $v);
    }
}
