<?php
declare(strict_types=1);

/** Fichiers des bouteilles, hors du dossier public. Chacun est contrôlé et débarrassé de ses données de lieu avant d'être lisible. */
final class Media
{
    /** Taille maximale en octets, par type. */
    public const MAX = ['photo' => 15_000_000, 'voix' => 6_000_000, 'video' => 80_000_000];
    public const CHUNK = 1_000_000;

    public function __construct(private string $dir)
    {
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) throw new RuntimeException('Dossier des fichiers impossible à créer');
    }

    public function path(string $id): string { return "$this->dir/$id"; }

    public function write(string $id, int $offset, string $bytes): void
    {
        $f = fopen($this->path($id), 'c+b');
        if ($f === false || fseek($f, $offset) !== 0 || fwrite($f, $bytes) !== strlen($bytes) || !fclose($f)) throw new RuntimeException('Écriture impossible');
    }

    public function delete(string $id): void { if (is_file($this->path($id))) unlink($this->path($id)); }

    public function copy(string $from, string $to): void { if (!copy($this->path($from), $this->path($to))) throw new RuntimeException('Copie impossible'); }

    /** Contrôle le fichier reçu et le nettoie. Renvoie son type, ou null s'il n'est pas accepté. */
    public function accept(string $id, string $kind): ?string
    {
        $path = $this->path($id);
        if ($kind === 'photo') return $this->photo($path);
        $head = (string)file_get_contents($path, false, null, 0, 12);
        if (substr($head, 4, 4) === 'ftyp') return Mp4::scrub($path) ? ($kind === 'voix' ? 'audio/mp4' : 'video/mp4') : null;
        // Seul l'enregistreur de voix du navigateur produit ces formats ; ils ne portent pas de lieu.
        if ($kind === 'voix' && str_starts_with($head, "\x1A\x45\xDF\xA3")) return 'audio/webm';
        if ($kind === 'voix' && str_starts_with($head, 'OggS')) return 'audio/ogg';
        if ($kind === 'voix' && str_starts_with($head, 'RIFF') && substr($head, 8, 4) === 'WAVE') return Wav::scrub($path) ? 'audio/wav' : null;
        return null;
    }

    /** Une photo est toujours redessinée : ses métadonnées (lieu, appareil, date) disparaissent. */
    private function photo(string $path): ?string
    {
        $info = @getimagesize($path);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true) || $info[0] * $info[1] > 16_000_000) return null;
        $img = @imagecreatefromstring((string)file_get_contents($path));
        if ($img === false) return null;
        $scale = min(1, 2000 / max($info[0], $info[1]));
        $w = max(1, (int)round($info[0] * $scale));
        $h = max(1, (int)round($info[1] * $scale));
        $out = imagecreatetruecolor($w, $h);
        imagefill($out, 0, 0, (int)imagecolorallocate($out, 255, 255, 255));
        imagecopyresampled($out, $img, 0, 0, 0, 0, $w, $h, $info[0], $info[1]);
        return imagejpeg($out, $path, 84) ? 'image/jpeg' : null;
    }
}

/** Nettoyage d'un son WAV, sur place : seuls le format et le son restent. Titre, appareil, date et lieu éventuels sont effacés. */
final class Wav
{
    /** Faux si le fichier est illisible, abîmé ou sans son. */
    public static function scrub(string $path): bool
    {
        $f = fopen($path, 'r+b');
        if ($f === false) return false;
        try {
            $end = (int)fstat($f)['size'];
            $seen = [];
            for ($at = 12, $n = 0; $at < $end; $at += $size + $size % 2, $n++) {
                fseek($f, $at);
                $head = (string)fread($f, 8);
                if (strlen($head) < 8 || $n > 500) return false;
                [$type, $size] = [substr($head, 0, 4), unpack('V', $head, 4)[1]];
                if ($at + 8 + $size > $end) return false;
                $at += 8;
                if ($type === 'fmt ' || $type === 'data') { $seen[$type] = $size; continue; }
                fseek($f, $at - 8);
                fwrite($f, 'JUNK');
                fseek($f, $at);
                for ($left = $size; $left > 0; $left -= 65536) fwrite($f, str_repeat("\0", min($left, 65536)));
            }
            return ($seen['fmt '] ?? 0) >= 16 && ($seen['data'] ?? 0) > 0;
        } finally {
            fclose($f);
        }
    }
}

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
