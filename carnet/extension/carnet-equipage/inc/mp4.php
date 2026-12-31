<?php
declare(strict_types=1);
namespace Carnet;

/** Nettoyage des vidéos MP4 et MOV, sur place : le fichier garde sa taille, donc ses adresses internes restent justes. */
final class Mp4
{
    /** Efface les blocs de métadonnées et les pistes qui ne sont ni image ni son. Faux si le fichier est illisible ou contient une trace GPS. */
    public static function scrub(string $path): bool
    {
        $f = fopen($path, 'r+b');
        if ($f === false) return false;
        try {
            $end = (int)fstat($f)['size'];
            $top = self::boxes($f, 0, $end);
            if ($top === null) return false;
            $moov = array_values(array_filter($top, fn(array $b): bool => $b['type'] === 'moov'));
            if (count($moov) !== 1) return false;
            foreach ($top as $b) if (in_array($b['type'], ['meta', 'udta', 'uuid'], true)) self::blank($f, $b);
            $inner = self::boxes($f, $moov[0]['body'], $moov[0]['end']);
            if ($inner === null) return false;
            $kept = 0;
            foreach ($inner as $b) {
                if (in_array($b['type'], ['meta', 'udta', 'uuid'], true)) self::blank($f, $b);
                if ($b['type'] !== 'trak') continue;
                $trak = self::boxes($f, $b['body'], $b['end']);
                if ($trak === null) return false;
                $mdia = null;
                foreach ($trak as $t) {
                    if ($t['type'] === 'mdia') $mdia = $t;
                    if (in_array($t['type'], ['meta', 'udta', 'uuid'], true)) self::blank($f, $t);
                }
                $handler = '';
                foreach ($mdia === null ? [] : (self::boxes($f, $mdia['body'], $mdia['end']) ?? []) as $m) if ($m['type'] === 'hdlr') $handler = self::read($f, $m['body'] + 8, 4);
                if ($handler === 'vide' || $handler === 'soun') { $kept++; continue; }
                // Les caméras d'action rangent leur trace GPS avec les images : l'effacer du sommaire ne suffirait pas.
                $raw = self::read($f, $b['body'], min($b['end'] - $b['body'], 200_000));
                if (str_contains($raw, 'gpmd') || str_contains($raw, 'camm') || stripos($raw, 'location') !== false) return false;
                self::blank($f, $b);
            }
            return $kept > 0;
        } finally {
            fclose($f);
        }
    }

    /** @return array{type: string, start: int, body: int, end: int}[]|null */
    private static function boxes($f, int $at, int $end): ?array
    {
        $out = [];
        while ($at + 8 <= $end) {
            $head = self::read($f, $at, 16);
            if (strlen($head) < 8) return null;
            $size = unpack('N', $head)[1];
            $body = $at + 8;
            if ($size === 1) {
                if (strlen($head) < 16) return null;
                $size = unpack('J', substr($head, 8))[1];
                $body = $at + 16;
            } elseif ($size === 0) {
                // Zéro : jusqu'au bout du fichier. Dans udta, c'est aussi une fin de liste admise.
                $size = $end - $at;
            }
            if ($size < $body - $at || $at + $size > $end || count($out) > 500) return null;
            $out[] = ['type' => substr($head, 4, 4), 'start' => $at, 'body' => $body, 'end' => $at + $size];
            $at += $size;
        }
        return $out;
    }

    private static function read($f, int $at, int $n): string { fseek($f, $at); return (string)fread($f, $n); }

    /** Remplace un bloc par un bloc vide de même taille. */
    private static function blank($f, array $b): void
    {
        fseek($f, $b['start'] + 4);
        fwrite($f, 'free');
        fseek($f, $b['body']);
        for ($left = $b['end'] - $b['body']; $left > 0; $left -= 65536) fwrite($f, str_repeat("\0", min($left, 65536)));
    }
}
