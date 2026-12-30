<?php
declare(strict_types=1);

/**
 * Copie d'une bouteille à garder : un PDF, ou un ePub lisible dans une application de livres.
 * La carte est dessinée ici, avec les côtes de Natural Earth (domaine public) : Google interdit de sortir ses cartes de ses services.
 *
 * @phpstan-type Fiche array{lang: string, title: string, body: string, from: string, place: string, lat: float, lon: float, zone: int, position: string, lines: string[], extra: string, photos: array<array{path: string, alt: string}>}
 */
final class Souvenir
{
    private const DIR = __DIR__ . '/copie/';
    /** Page A5 en points, marge, et haut de page occupé par la carte. */
    private const W = 419.53, H = 595.28, M = 40, MAP = 250;
    private const TYPES = ['pdf' => 'application/pdf', 'epub' => 'application/epub+zip'];

    /** @return array{name: string, type: string, data: string} fichier à joindre */
    public static function make(string $format, array $f, string $name, int $now): array
    {
        return ['name' => "$name.$format", 'type' => self::TYPES[$format], 'data' => $format === 'pdf' ? self::pdf($f) : self::epub($f, $name, $now)];
    }

    // ---------- Carte ----------

    /**
     * Terres autour d'un point, coupées au cadre, en coordonnées du cadre (0, 0 en haut à gauche).
     * @return array{land: float[][][], x: float, y: float, zone: float} contours, puis centre et rayon de la zone montrée
     */
    public static function chart(float $lat, float $lon, float $w, float $h, int $zone): array { return self::charts([[$lat, $lon, $zone]], $w, $h, 2.4)[0]; }

    /**
     * Plusieurs cartes, en lisant les côtes une seule fois. $deg : largeur montrée, en degrés.
     * @param array<int, array{float, float, int}> $points latitude, longitude, rayon de la zone en mètres
     */
    public static function charts(array $points, float $w, float $h, float $deg): array
    {
        $s = $w / $deg;
        $frames = $out = [];
        foreach ($points as $i => [$lat, $lon, $zone]) {
            $k = 1 / max(0.05, cos(deg2rad($lat)));
            // Un peu plus large tout autour : le trait de coupe reste hors du cadre.
            $frames[$i] = [$lat, $lon, $k, $deg * .54, $h / $s / $k / 2 + $deg * .04];
            $out[$i] = ['land' => [], 'x' => $w / 2, 'y' => $h / 2, 'zone' => $zone / 111_320 * $s * $k];
        }
        if ($points === []) return [];
        $file = gzopen(self::DIR . 'cotes.gz', 'rb');
        while (($line = gzgets($file, 4_000_000)) !== false) {
            $bar = (int)strpos($line, '|');
            [$x1, $y1, $x2, $y2] = array_map(floatval(...), explode(' ', substr($line, 0, $bar)));
            // Une île plus petite que le trait ne se voit pas.
            if (max($x2 - $x1, $y2 - $y1) * $s < 1) continue;
            $all = null;
            foreach ($frames as $i => [$lat, $lon, $k, $dx, $dy]) {
                if ($y1 > $lat + $dy || $y2 < $lat - $dy) continue;
                // De part et d'autre du 180e méridien, la même terre se lit à 360 degrés près.
                foreach ([-360, 0, 360] as $turn) {
                    if ($x1 + $turn > $lon + $dx || $x2 + $turn < $lon - $dx) continue;
                    $all ??= array_map(static fn(string $p): array => array_map(floatval(...), explode(',', $p)), explode(' ', rtrim(substr($line, $bar + 1))));
                    $land = [];
                    foreach (self::cut($all, $lon - $turn - $dx, $lon - $turn + $dx, $lat - $dy, $lat + $dy) as [$a, $b]) {
                        $p = [round($w / 2 + ($a + $turn - $lon) * $s, 1), round($h / 2 - ($b - $lat) * $s * $k, 1)];
                        // Deux points au même pixel n'en font qu'un.
                        if ($land === [] || abs($p[0] - $last[0]) + abs($p[1] - $last[1]) >= .8) $land[] = $last = $p;
                    }
                    if (count($land) > 2) $out[$i]['land'][] = $land;
                }
            }
        }
        gzclose($file);
        return $out;
    }

    /** Coupe un contour à un rectangle, un bord après l'autre (Sutherland et Hodgman). */
    private static function cut(array $ring, float $west, float $east, float $south, float $north): array
    {
        foreach ([[0, 1, $east], [0, -1, -$west], [1, 1, $north], [1, -1, -$south]] as [$axis, $sign, $max]) {
            $out = [];
            $before = end($ring);
            foreach ($ring as $p) {
                [$in, $was] = [$sign * $p[$axis] <= $max, $sign * $before[$axis] <= $max];
                if ($in !== $was) {
                    $t = ($sign * $max - $before[$axis]) / ($p[$axis] - $before[$axis]);
                    $cross = [$before[0] + $t * ($p[0] - $before[0]), $before[1] + $t * ($p[1] - $before[1])];
                    $cross[$axis] = $sign * $max;
                    $out[] = $cross;
                }
                if ($in) $out[] = $p;
                $before = $p;
            }
            if ($out === []) return [];
            $ring = $out;
        }
        return $ring;
    }

    // ---------- ePub ----------

    private static function epub(array $f, string $name, int $now): string
    {
        $en = $f['lang'] === 'en';
        $x = self::xml(...);
        $m = self::chart($f['lat'], $f['lon'], 600, 360, $f['zone']);
        $d = implode('', array_map(static fn(array $r): string => 'M' . implode('L', array_map(static fn(array $p): string => "$p[0] $p[1]", $r)) . 'Z', $m['land']));
        $mark = $f['zone'] > 0 ? sprintf('<circle cx="%.1F" cy="%.1F" r="%.1F" fill="#ffd447" fill-opacity=".35" stroke="#ffd447" stroke-width="2"/>', $m['x'], $m['y'], max(9, $m['zone']))
            : sprintf('<circle cx="%.1F" cy="%.1F" r="9" fill="#ffd447" stroke="#063a4f" stroke-width="3"/>', $m['x'], $m['y']);
        $label = $x(($en ? 'Map: ' : 'Carte : ') . ($f['place'] ?: $f['position']));
        $svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 600 360\" role=\"img\" aria-label=\"$label\"><rect width=\"600\" height=\"360\" fill=\"#1c5468\"/><path d=\"$d\" fill=\"#f3e3b3\" stroke=\"#063a4f\" stroke-width=\"1.5\" fill-rule=\"evenodd\"/>$mark</svg>";
        $files = [];
        $pics = $items = '';
        foreach ($f['photos'] as $i => $p) {
            $files["OEBPS/photo-$i.jpg"] = self::jpeg($p['path'])[0];
            $pics .= "<p class=\"photo\"><img src=\"photo-$i.jpg\" alt=\"{$x($p['alt'])}\"/></p>";
            $items .= "<item id=\"photo-$i\" href=\"photo-$i.jpg\" media-type=\"image/jpeg\"/>";
        }
        $body = implode('', array_map(static fn(string $p): string => '<p>' . str_replace("\n", '<br/>', $x($p)) . '</p>', preg_split('/\n{2,}/', trim($f['body']), -1, PREG_SPLIT_NO_EMPTY) ?: []));
        $foot = implode('', array_map(static fn(string $l): string => "<p>{$x($l)}</p>", array_filter([$f['place'], $f['position'], ...$f['lines'], $f['extra']], static fn(string $l): bool => $l !== '')));
        [$lang, $title, $from] = [$f['lang'], $x($f['title']), $f['from'] === '' ? '' : "<p class=\"signature\">{$x($f['from'])}</p>"];
        $page = static fn(string $head, string $in): string => "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" lang=\"$lang\" xml:lang=\"$lang\"><head><title>$title</title>$head</head><body>$in</body></html>";
        $contents = $en ? 'Contents' : 'Sommaire';
        // Même bouteille, même identifiant : une copie plus récente remplace l'ancienne dans la bibliothèque.
        $id = 'urn:bouteille-ocean:' . hash('sha256', $name . $f['title'] . $f['position'] . implode('', $f['lines']));
        return self::zip([
            'mimetype' => self::TYPES['epub'],
            'META-INF/container.xml' => '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/livre.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
            'OEBPS/livre.opf' => "<?xml version=\"1.0\" encoding=\"UTF-8\"?><package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"id\" xml:lang=\"$lang\"><metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\"><dc:identifier id=\"id\">$id</dc:identifier><dc:title>$title</dc:title><dc:language>$lang</dc:language><dc:creator>" . ($x($f['from']) ?: 'Bouteille Ocean') . '</dc:creator><meta property="dcterms:modified">' . gmdate('Y-m-d\TH:i:s\Z', $now) . "</meta></metadata><manifest><item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/><item id=\"page\" href=\"page.xhtml\" media-type=\"application/xhtml+xml\" properties=\"svg\"/><item id=\"style\" href=\"style.css\" media-type=\"text/css\"/>$items</manifest><spine><itemref idref=\"page\"/></spine></package>",
            'OEBPS/nav.xhtml' => $page('', "<nav epub:type=\"toc\"><h1>$contents</h1><ol><li><a href=\"page.xhtml\">$title</a></li></ol></nav>"),
            'OEBPS/style.css' => 'body{margin:5%;line-height:1.5}h1{font-size:1.7em;line-height:1.15;margin:.8em 0 .5em}svg{display:block;width:100%;height:auto}.signature{font-weight:bold;margin-top:1.2em}.photo{margin:1.2em 0;text-align:center}img{max-width:100%;max-height:90vh}.pied{margin-top:1.6em;border-top:2px solid;padding-top:.6em;font-size:.85em}.pied p{margin:.2em 0}',
            'OEBPS/page.xhtml' => $page('<link rel="stylesheet" type="text/css" href="style.css"/>', "<div>$svg</div><h1>$title</h1>$body$from$pics<div class=\"pied\">$foot</div>"),
        ] + $files);
    }

    /** Texte sûr dans une page de livre : balises neutralisées, signes interdits retirés. */
    public static function xml(string $t): string
    {
        return htmlspecialchars((string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $t), ENT_QUOTES | ENT_XML1 | ENT_SUBSTITUTE, 'UTF-8');
    }

    /** Archive ZIP. Le premier fichier n'est pas compressé : la norme ePub le demande pour « mimetype ». */
    public static function zip(array $files): string
    {
        $out = $index = '';
        foreach ($files as $name => $data) {
            $method = $out === '' ? 0 : 8;
            $packed = $method === 0 ? $data : (string)gzdeflate($data);
            // Noms en UTF-8, date fixe : 1er janvier 1980, la plus ancienne qu'une archive sache écrire.
            $head = pack('vvvvvVVVvv', 20, 0x800, $method, 0, 33, crc32($data), strlen($packed), strlen($data), strlen($name), 0);
            $index .= "PK\x01\x02" . pack('v', 20) . $head . pack('vvvVV', 0, 0, 0, 0, strlen($out)) . $name;
            $out .= "PK\x03\x04$head$name$packed";
        }
        return $out . $index . "PK\x05\x06" . pack('vvvvVVv', 0, 0, count($files), count($files), strlen($index), strlen($out), 0);
    }

    // ---------- PDF ----------

    private static function pdf(array $f): string
    {
        $text = new Police(self::DIR . 'Archivo-Medium.ttf');
        $big = new Police(self::DIR . 'ArchivoExpanded-Black.ttf');
        $pages = [];
        $ink = '0.024 0.227 0.31 rg';
        $grey = '0.09 0.282 0.357 rg';
        // Ordonnée comptée depuis le haut de la page, comme à l'écran.
        $y = 0.0;
        $new = static function () use (&$pages, &$y): void { $pages[] = ''; $y = self::M; };
        $new();
        $write = static function (Police $font, string $name, float $size, float $lead, string $t, string $color) use (&$pages, &$y, $new): void {
            foreach ($font->wrap($t, $size, self::W - 2 * self::M) as $line) {
                if ($y + $lead > self::H - self::M) $new();
                $y += $lead;
                if ($line !== '') $pages[array_key_last($pages)] .= sprintf("BT %s /%s %.1F Tf %.2F %.2F Td <%s> Tj ET\n", $color, $name, $size, self::M, self::H - $y, $font->hex($line));
            }
        };

        $m = self::chart($f['lat'], $f['lon'], self::W, self::MAP, $f['zone']);
        $at = static fn(array $p): string => sprintf('%.1F %.1F', $p[0], self::H - $p[1]);
        $land = '';
        foreach ($m['land'] as $r) $land .= implode(' ', array_map(static fn(array $p, int $i): string => $at($p) . ($i === 0 ? ' m' : ' l'), $r, array_keys($r))) . " h\n";
        $circle = static function (float $x, float $y, float $r): string {
            [$y, $c] = [self::H - $y, $r * .5523];
            return sprintf('%1$.2F %5$.2F m %1$.2F %8$.2F %7$.2F %4$.2F %2$.2F %4$.2F c %9$.2F %4$.2F %3$.2F %8$.2F %3$.2F %5$.2F c %3$.2F %10$.2F %9$.2F %6$.2F %2$.2F %6$.2F c %7$.2F %6$.2F %1$.2F %10$.2F %1$.2F %5$.2F c h', $x - $r, $x, $x + $r, $y + $r, $y, $y - $r, $x - $c, $y + $c, $x + $c, $y - $c);
        };
        $pages[0] = sprintf("q 0 %.2F %.2F %d re W n 0.11 0.329 0.408 rg 0 %.2F %.2F %d re f\n", self::H - self::MAP, self::W, self::MAP, self::H - self::MAP, self::W, self::MAP)
            . ($land === '' ? '' : "0.953 0.89 0.702 rg 0.024 0.227 0.31 RG 1 w 1 j {$land}B*\n")
            . ($f['zone'] > 0 ? '1 0.831 0.278 RG 2.5 w ' . $circle($m['x'], $m['y'], max(7, $m['zone'])) . " S\n" : '1 0.831 0.278 rg 0.024 0.227 0.31 RG 2.5 w ' . $circle($m['x'], $m['y'], 7) . " B\n") . "Q\n";
        $y = self::MAP + 14.0;
        $write($big, 'G', 21, 25, $f['title'], $ink);
        $y += 8;
        if (trim($f['body']) !== '') $write($text, 'T', 12.5, 19, trim($f['body']), $ink);
        if ($f['from'] !== '') { $y += 6; $write($big, 'G', 11, 18, $f['from'], $ink); }

        $images = [];
        foreach ($f['photos'] as $p) {
            [$jpeg, $w, $h] = self::jpeg($p['path']);
            $scale = min((self::W - 2 * self::M) / $w, (self::H - 2 * self::M) / $h);
            // Une photo se serre un peu pour tenir dans la page en cours, sinon elle passe à la suivante.
            $left = self::H - self::M - $y - 14;
            if ($h * $scale > $left) { if ($left >= $h * $scale * .6) $scale = $left / $h; else { $new(); $y -= 14; } }
            $pages[array_key_last($pages)] .= sprintf("q %.2F 0 0 %.2F %.2F %.2F cm /I%d Do Q\n", $w * $scale, $h * $scale, (self::W - $w * $scale) / 2, self::H - $y - 14 - $h * $scale, count($images));
            $y += 14 + $h * $scale;
            $images[] = [$jpeg, $w, $h, array_key_last($pages)];
        }
        $y += 14;
        $lost = $text->lost || $big->lost;
        $foot = array_filter([$f['place'], $f['position'], ...$f['lines'], $f['extra'],
            !$lost ? '' : ($f['lang'] === 'en' ? 'Some characters, such as emoji, are missing here. The ePub version keeps them.' : 'Certains signes, comme les émojis, manquent ici. La version ePub les garde.')], static fn(string $l): bool => $l !== '');
        foreach ($foot as $l) $write($text, 'T', 9.5, 14, $l, $grey);

        // Objets : 1 catalogue, 2 liste des pages, 3 à 12 les deux polices, 13 les informations, puis images et pages.
        $o = [1 => '<< /Type /Catalog /Pages 2 0 R /Lang (' . $f['lang'] . ') /ViewerPreferences << /DisplayDocTitle true >> >>'];
        $o += $text->objects(3) + $big->objects(8);
        $o[13] = '<< /Title <FEFF' . bin2hex(mb_convert_encoding($f['title'], 'UTF-16BE', 'UTF-8')) . '> /Producer (Bouteille Ocean) >>';
        $n = 14;
        $on = [];
        foreach ($images as $i => [$jpeg, $w, $h, $page]) {
            $on[$page] = ($on[$page] ?? '') . " /I$i $n 0 R";
            $o[$n++] = "<< /Type /XObject /Subtype /Image /Width $w /Height $h /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " . strlen($jpeg) . " >>\nstream\n$jpeg\nendstream";
        }
        $kids = [];
        foreach ($pages as $i => $c) {
            $kids[] = "$n 0 R";
            $o[$n] = sprintf('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2F %.2F] /Contents %d 0 R /Resources << /Font << /T 3 0 R /G 8 0 R >> /XObject <<%s >> >> >>', self::W, self::H, $n + 1, $on[$i] ?? '');
            $o[$n + 1] = self::stream($c);
            $n += 2;
        }
        $o[2] = '<< /Type /Pages /Count ' . count($kids) . ' /Kids [' . implode(' ', $kids) . '] >>';
        ksort($o);
        $out = "%PDF-1.5\n%\xE2\xE3\xCF\xD3\n";
        $xref = "0000000000 65535 f \n";
        foreach ($o as $i => $body) { $xref .= sprintf("%010d 00000 n \n", strlen($out)); $out .= "$i 0 obj\n$body\nendobj\n"; }
        return $out . "xref\n0 $n\n$xref" . "trailer\n<< /Size $n /Root 1 0 R /Info 13 0 R >>\nstartxref\n" . strlen($out) . "\n%%EOF\n";
    }

    public static function stream(string $data, string $more = ''): string
    {
        $z = (string)gzcompress($data);
        return "<< /Filter /FlateDecode /Length " . strlen($z) . "$more >>\nstream\n$z\nendstream";
    }

    /** Photo ramenée à 1400 pixels : cinq photos tiennent dans un e-mail. @return array{string, int, int} */
    public static function jpeg(string $path, int $max = 1400): array
    {
        $img = imagecreatefromjpeg($path);
        [$w, $h] = [imagesx($img), imagesy($img)];
        if (max($w, $h) > $max) {
            $s = $max / max($w, $h);
            [$w, $h] = [max(1, (int)round($w * $s)), max(1, (int)round($h * $s))];
            $img = imagescale($img, $w, $h);
        }
        ob_start();
        imagejpeg($img, null, 80);
        return [(string)ob_get_clean(), $w, $h];
    }
}

/** Police TrueType jointe à un PDF : ses mesures, et le numéro du dessin de chaque lettre. */
final class Police
{
    /** Vrai dès qu'un signe absent de la police a été laissé de côté. */
    public bool $lost = false;
    private string $data;
    /** @var array<string, int> début de chaque table */
    private array $at = [];
    private int $em;
    private int $wide;
    /** @var array<int, array{int, int, int, int}> plages de caractères : début, fin, écart, place de la liste */
    private array $ranges = [];
    /** @var array<int, int> caractère => dessin, pour les lettres employées */
    private array $used = [];

    public function __construct(string $file)
    {
        $this->data = (string)file_get_contents($file);
        for ($i = 0; $i < $this->u16(4); $i++) $this->at[substr($this->data, 12 + $i * 16, 4)] = $this->u32(12 + $i * 16 + 8);
        $this->em = $this->u16($this->at['head'] + 18);
        $this->wide = $this->u16($this->at['hhea'] + 34);
        $cmap = $this->at['cmap'];
        for ($i = 0; $i < $this->u16($cmap + 2); $i++) {
            $t = $cmap + $this->u32($cmap + 4 + $i * 8 + 4);
            if ($this->u16($t) !== 4) continue;
            $n = $this->u16($t + 6);
            for ($q = 0; $q < $n; $q += 2) $this->ranges[] = [$this->u16($t + 16 + $n + $q), $this->u16($t + 14 + $q), $this->u16($t + 16 + 2 * $n + $q), $t + 16 + 3 * $n + $q];
            break;
        }
    }

    private function u16(int $p): int { return ord($this->data[$p]) << 8 | ord($this->data[$p + 1]); }
    private function u32(int $p): int { return $this->u16($p) << 16 | $this->u16($p + 2); }
    private function s16(int $p): int { $v = $this->u16($p); return $v > 32767 ? $v - 65536 : $v; }
    private function milli(int $v): int { return (int)round($v * 1000 / $this->em); }

    private function glyph(int $c): int
    {
        if (isset($this->used[$c])) return $this->used[$c];
        $g = 0;
        foreach ($this->ranges as [$from, $to, $delta, $p]) {
            if ($c < $from || $c > $to) continue;
            $r = $this->u16($p);
            $g = $r === 0 ? $c + $delta & 0xFFFF : $this->u16($p + $r + 2 * ($c - $from));
            if ($r !== 0 && $g !== 0) $g = $g + $delta & 0xFFFF;
            break;
        }
        if ($g !== 0) $this->used[$c] = $g;
        return $g;
    }

    private function advance(int $g): int { return $this->u16($this->at['hmtx'] + 4 * min($g, $this->wide - 1)); }

    /** Texte réduit aux signes que la police sait dessiner. */
    private function known(string $t): string
    {
        $out = '';
        foreach (mb_str_split(strtr($t, ["\t" => ' ', "\u{00A0}" => ' ', "\u{202F}" => ' ', "\u{2009}" => ' ', "\r" => '']), 1, 'UTF-8') as $c) {
            if ($c === "\n" || $this->glyph((int)mb_ord($c, 'UTF-8')) !== 0) $out .= $c;
            else $this->lost = true;
        }
        return $out;
    }

    private function width(string $t, float $size): float
    {
        $w = 0;
        // Un signe absent est compté large : il vient d'une autre police.
        foreach (mb_str_split($t, 1, 'UTF-8') as $c) $w += ($g = $this->glyph((int)mb_ord($c, 'UTF-8'))) === 0 ? $this->em : $this->advance($g);
        return $w * $size / $this->em;
    }

    /** Coupe un texte en lignes. Un mot plus large que la page est coupé lui aussi. $all garde les signes absents de la police, qu'un livre sait écrire autrement. @return string[] */
    public function wrap(string $t, float $size, float $max, bool $all = false): array
    {
        $lines = [];
        $t = class_exists(Normalizer::class) ? (Normalizer::normalize($t) ?: $t) : $t;
        foreach (explode("\n", $all ? strtr($t, ["\r" => '', "\t" => ' ']) : $this->known($t)) as $para) {
            $line = '';
            foreach (explode(' ', $para) as $word) {
                if ($this->width(ltrim("$line $word"), $size) <= $max) { $line = $line === '' ? $word : "$line $word"; continue; }
                if ($line !== '') $lines[] = $line;
                $line = '';
                foreach (mb_str_split($word, 1, 'UTF-8') as $c) {
                    if ($line !== '' && $this->width($line . $c, $size) > $max) { $lines[] = $line; $line = ''; }
                    $line .= $c;
                }
            }
            $lines[] = $line;
        }
        return $lines;
    }

    /** Ligne écrite avec les numéros des dessins, comme le PDF la demande. */
    public function hex(string $line): string
    {
        return implode('', array_map(fn(string $c): string => sprintf('%04X', $this->glyph((int)mb_ord($c, 'UTF-8'))), mb_str_split($line, 1, 'UTF-8')));
    }

    /** Les cinq objets de la police, numérotés à partir de $n. À appeler une fois tout le texte écrit. @return array<int, string> */
    public function objects(int $n): array
    {
        $head = $this->at['head'];
        $box = implode(' ', array_map(fn(int $i): int => $this->milli($this->s16($head + 36 + 2 * $i)), [0, 1, 2, 3]));
        [$up, $down] = [$this->milli($this->s16($this->at['hhea'] + 4)), $this->milli($this->s16($this->at['hhea'] + 6))];
        $name = 'Archivo' . $n;
        $wide = $map = '';
        foreach ($this->used as $c => $g) {
            $wide .= "$g [" . $this->milli($this->advance($g)) . '] ';
            $map .= sprintf("<%04X> <%s>\n", $g, strtoupper(bin2hex(mb_convert_encoding(mb_chr($c, 'UTF-8'), 'UTF-16BE', 'UTF-8'))));
        }
        $list = '';
        foreach (array_chunk(array_filter(explode("\n", $map)), 100) as $part) $list .= count($part) . " beginbfchar\n" . implode("\n", $part) . "\nendbfchar\n";
        return [
            $n => "<< /Type /Font /Subtype /Type0 /BaseFont /$name /Encoding /Identity-H /DescendantFonts [" . ($n + 1) . ' 0 R] /ToUnicode ' . ($n + 4) . ' 0 R >>',
            $n + 1 => "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /$name /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /CIDToGIDMap /Identity /W [$wide] /FontDescriptor " . ($n + 2) . ' 0 R >>',
            $n + 2 => "<< /Type /FontDescriptor /FontName /$name /Flags 32 /FontBBox [$box] /ItalicAngle 0 /Ascent $up /Descent $down /CapHeight 700 /StemV 90 /FontFile2 " . ($n + 3) . ' 0 R >>',
            $n + 3 => Souvenir::stream($this->data, ' /Length1 ' . strlen($this->data)),
            // Rend le texte copiable et lisible par un lecteur d'écran.
            $n + 4 => Souvenir::stream("/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n{$list}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend"),
        ];
    }
}
