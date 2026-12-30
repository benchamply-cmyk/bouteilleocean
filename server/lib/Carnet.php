<?php
declare(strict_types=1);

require_once __DIR__ . '/Souvenir.php';

/**
 * Le carnet d'une personne, « Atlas de nuit » : toutes ses bouteilles, jetées et trouvées, dans un seul ePub à pages fixes.
 * Une carte par page ; un long message continue sur la suivante, et une photo a la sienne.
 * Les lignes sont coupées ici, avec les mesures des polices jointes : chaque liseuse montre la même page.
 *
 * Fiche : celle de Souvenir, plus `num` et `date` (« Jetée le… » ou « Trouvée le… »).
 */
final class Carnet
{
    private const DIR = __DIR__ . '/carnet/';
    private const W = 900, H = 1200;
    /** Côté du cadre de la carte, largeur du texte, et bas permis pour lui. */
    private const MAP = 600, TEXT = 750, END = 1045;
    /** Un carnet doit passer dans une boîte aux lettres : au-delà, les photos suivantes restent sur Bouteille Ocean. */
    private const PHOTOS = 30, WEIGHT = 9_000_000;

    /** @param array<int, array> $fiches dans l'ordre du voyage. @return array{name: string, type: string, data: string} */
    public static function make(array $fiches, string $who, string $id, string $lang, int $now): array
    {
        $en = $lang === 'en';
        $x = Souvenir::xml(...);
        [$roman, $italic] = [new Police(self::DIR . 'fell.ttf'), new Police(self::DIR . 'fell-italique.ttf')];
        // En pleine mer, le cadre serait vide : la carte prend alors du champ.
        $points = array_map(static fn(array $f): array => [$f['lat'], $f['lon'], $f['zone']], $fiches);
        $maps = Souvenir::charts($points, self::MAP, self::MAP, 2.4);
        $sea = array_filter($maps, static fn(array $m): bool => $m['land'] === []);
        $maps = Souvenir::charts(array_intersect_key($points, $sea), self::MAP, self::MAP, 36) + $maps;

        $photos = self::photos($fiches);
        $pages = $files = $toc = [];
        foreach ($fiches as $i => $f) {
            $toc[] = [count($pages), $f['title']];
            $place = $roman->wrap($f['place'], 23, 370, true);
            $foot = "<p class=\"g bas\">{$x($f['date'])}<br/>{$x($en ? "Bottle no. {$f['num']}" : "Bouteille n° {$f['num']}")}</p><p class=\"d bas\">{$x($place[0] . (count($place) > 1 ? '…' : ''))}<br/>{$x($f['position'])}</p>";
            // Titre : une ligne en grand, sinon trois au plus en petit.
            $title = $roman->wrap($f['title'], 52, self::TEXT, true);
            $size = 52;
            if (count($title) > 1) [$title, $size] = [$roman->wrap($f['title'], 36, self::TEXT, true), 36];
            if (count($title) > 3) $title = [$title[0], $title[1], $title[2] . '…'];
            $y = 748 + count($title) * ($size + 4);
            $head = self::map($maps[$i], $f, $en) . "<h1 style=\"top:744px;font-size:{$size}px;line-height:" . ($size + 4) . 'px">' . implode('<br/>', array_map($x, $title)) . "</h1><div class=\"filet\" style=\"top:{$y}px\">" . self::STAR . '</div>';
            $lines = trim($f['body']) === '' ? [] : $italic->wrap(trim($f['body']), 32, self::TEXT, true);
            if ($f['extra'] !== '') $lines = [...$lines, ...($lines === [] ? [] : ['']), ...$italic->wrap($f['extra'], 32, self::TEXT, true)];
            $y += 38;
            for ($first = true; $first || $lines !== []; $first = false) {
                if (!$first) { $head = "<p class=\"suite\">{$x($title[0] . (count($title) > 1 ? '…' : ''))}</p>"; $y = 170; }
                $room = max(1, intdiv(self::END - $y, 41));
                $part = array_splice($lines, 0, $room);
                while ($lines !== [] && $lines[0] === '') array_shift($lines);
                // La signature suit la dernière ligne ; faute de place, elle emporte cette ligne sur la page suivante.
                if ($lines === [] && $f['from'] !== '' && $y + count($part) * 41 + 58 > self::END + 41 && count($part) > 1) $lines = array_splice($part, -1);
                $sign = $lines === [] && $f['from'] !== '' ? '<p class="signature" style="top:' . ($y + count($part) * 41 + 6) . "px" . self::small($f['from']) . "\">{$x($f['from'])}</p>" : '';
                $pages[] = [$f['title'], $head . ($part === [] ? '' : "<p class=\"texte\" style=\"top:{$y}px\">" . implode('<br/>', array_map($x, $part)) . '</p>') . $sign . $foot];
            }
            foreach ($photos[$i] ?? [] as $n => [$jpeg, $w, $h, $alt]) {
                $s = min(self::TEXT / $w, 860 / $h);
                [$w, $h] = [(int)($w * $s), (int)($h * $s)];
                $files["OEBPS/photo-$i-$n.jpg"] = $jpeg;
                $pages[] = [$f['title'], "<p class=\"suite\">{$x($title[0] . (count($title) > 1 ? '…' : ''))}</p>" . sprintf('<img class="photo" src="photo-%s.jpg" alt="%s" style="left:%dpx;top:%dpx;width:%dpx;height:%dpx"/>', "$i-$n", $x($alt), intdiv(self::W - $w, 2) - 8, 170 + intdiv(860 - $h, 2) - 8, $w, $h) . $foot];
            }
        }
        return ['name' => ($en ? 'my-atlas' : 'mon-atlas') . '.epub', 'type' => 'application/epub+zip', 'data' => self::book($pages, $toc, $files, $who, count($fiches), $id, $lang, $now)];
    }

    /** Photos du carnet : d'abord une par bouteille, puis les autres, tant qu'il reste de la place. @return array<int, array> */
    private static function photos(array $fiches): array
    {
        $out = [];
        $n = $weight = 0;
        for ($rank = 0, $more = true; $more; $rank++) {
            $more = false;
            foreach ($fiches as $i => $f) {
                if (!isset($f['photos'][$rank])) continue;
                if ($n >= self::PHOTOS || $weight >= self::WEIGHT) return $out;
                $more = true;
                $photo = Souvenir::jpeg($f['photos'][$rank]['path'], 1100);
                $out[$i][$rank] = [...$photo, $f['photos'][$rank]['alt']];
                $n++;
                $weight += strlen($photo[0]);
            }
        }
        return $out;
    }

    private const STAR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 24" aria-hidden="true"><path d="M0 12h130M190 12h130" stroke="#f2cf6a"/><path d="M160 0l5 9l9 3l-9 4l-5 9l-5 -9l-9 -4l9 -3z" fill="#f2cf6a"/></svg>';

    /** La carte ronde, sa couronne graduée et l'étoile de la bouteille. */
    private static function map(array $m, array $f, bool $en): string
    {
        $d = implode('', array_map(static fn(array $r): string => 'M' . implode('L', array_map(static fn(array $p): string => "$p[0] $p[1]", $r)) . 'Z', $m['land']));
        $ticks = $rays = '';
        for ($i = 0; $i < 72; $i++) $ticks .= self::ray($i * 5, 306, $i % 6 ? 314 : 324);
        for ($i = 0; $i < 16; $i++) $rays .= self::ray($i * 22.5, 0, 300);
        $points = '';
        foreach (['N', 'E', 'S', $en ? 'W' : 'O'] as $i => $l) {
            [$px, $py] = [300 + [0, 328, 0, -328][$i], 300 + [-328, 0, 328, 0][$i]];
            $points .= "<circle cx=\"$px\" cy=\"$py\" r=\"20\" fill=\"#083648\" stroke=\"#f2cf6a\" stroke-width=\"1.6\"/><text x=\"$px\" y=\"" . ($py + 9) . "\" text-anchor=\"middle\" font-family=\"Fell, serif\" font-size=\"26\" fill=\"#f2cf6a\">$l</text>";
        }
        // Une zone se montre par un disque : le carnet ne dit pas plus que la carte.
        $halo = $f['zone'] > 0 ? sprintf('<circle cx="300" cy="300" r="%.1F" fill="#f2cf6a" fill-opacity=".22" stroke="#f2cf6a" stroke-width="1.6" stroke-dasharray="7 5"/>', max(30, $m['zone']))
            : '<circle cx="300" cy="300" r="26" fill="#f2cf6a" fill-opacity=".18"/><path d="M300 270L306 294L330 300L306 306L300 330L294 306L270 300L294 294Z" fill="#ffd447"/>';
        $label = Souvenir::xml(($en ? 'Map: ' : 'Carte : ') . ($f['place'] ?: $f['position']));
        return '<svg class="carte" xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 700 700" role="img" aria-label="' . $label . '"><defs><clipPath id="rond"><circle cx="300" cy="300" r="300"/></clipPath></defs>'
            . '<circle cx="300" cy="300" r="300" fill="#052a39" fill-opacity=".75"/><g clip-path="url(#rond)"><g fill="none" stroke="#f2cf6a"><path d="' . $rays . '" stroke-width=".8" stroke-opacity=".22"/><g stroke-width=".7" stroke-opacity=".35"><circle cx="300" cy="300" r="90"/><circle cx="300" cy="300" r="170"/><circle cx="300" cy="300" r="240"/></g></g>'
            . ($d === '' ? '' : "<path d=\"$d\" fill=\"#1c5468\" fill-rule=\"evenodd\" stroke=\"#f2cf6a\" stroke-width=\"9\" stroke-opacity=\".14\" stroke-linejoin=\"round\"/><path d=\"$d\" fill=\"none\" stroke=\"#f2cf6a\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/>") . $halo . '</g>'
            . '<g fill="none" stroke="#f2cf6a"><circle cx="300" cy="300" r="303" stroke-width="2.4"/><circle cx="300" cy="300" r="327" stroke-width="1.2"/><path d="' . $ticks . '" stroke-width="1.3"/></g>' . $points . '</svg>';
    }

    /** Une longue signature s'écrit plus petit, pour rester dans le cadre. */
    private static function small(string $name): string { return mb_strlen($name) > 32 ? ';font-size:27px' : ''; }

    private static function ray(float $deg, float $from, float $to): string
    {
        [$c, $s] = [cos(deg2rad($deg)), sin(deg2rad($deg))];
        return sprintf('M%.1F %.1FL%.1F %.1F', 300 + $from * $c, 300 + $from * $s, 300 + $to * $c, 300 + $to * $s);
    }

    private static function book(array $pages, array $toc, array $files, string $who, int $n, string $id, string $lang, int $now): string
    {
        $en = $lang === 'en';
        $x = Souvenir::xml(...);
        $title = $en ? 'Atlas of my bottles' : 'Atlas de mes bouteilles';
        $count = $en ? ($n > 1 ? "$n bottles, thrown and found" : '1 bottle') : ($n > 1 ? "$n bouteilles, jetées et trouvées" : '1 bouteille');
        $page = static fn(string $name, string $in, string $head = '<link rel="stylesheet" type="text/css" href="style.css"/>'): string => "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" lang=\"$lang\" xml:lang=\"$lang\"><head><title>{$x($name)}</title><meta name=\"viewport\" content=\"width=" . self::W . ', height=' . self::H . "\"/>$head</head><body>$in</body></html>";
        $manifest = $spine = '';
        $out = [];
        foreach ($pages as $i => [$name, $in]) {
            $out["OEBPS/page-$i.xhtml"] = $page($name, "<img class=\"fond\" src=\"fond.jpg\" alt=\"\"/>$in");
            $manifest .= "<item id=\"page-$i\" href=\"page-$i.xhtml\" media-type=\"application/xhtml+xml\"" . (str_contains($in, '<svg') ? ' properties="svg"' : '') . '/>';
            $spine .= "<itemref idref=\"page-$i\"/>";
        }
        foreach (array_keys($files) as $i => $f) $manifest .= "<item id=\"photo-$i\" href=\"" . basename($f) . '" media-type="image/jpeg"/>';
        $list = implode('', array_map(static fn(array $t): string => "<li><a href=\"page-$t[0].xhtml\">{$x($t[1])}</a></li>", $toc));
        $css = '';
        foreach (['Fell' => 'fell', 'Fell Italique' => 'fell-italique', 'Nightshade' => 'nightshade'] as $family => $file) {
            $files["OEBPS/$file.ttf"] = (string)file_get_contents(self::DIR . "$file.ttf");
            $manifest .= "<item id=\"$file\" href=\"$file.ttf\" media-type=\"font/ttf\"/>";
            $css .= "@font-face{font-family:\"$family\";src:url($file.ttf)}";
        }
        $css .= 'html,body{margin:0;padding:0;width:900px;height:1200px;background:#063a4f}body{position:relative;overflow:hidden;color:#f7e6b4;font-family:Fell,serif}.fond{position:absolute;left:0;top:0;width:900px;height:1200px}.carte{position:absolute;left:100px;top:20px;width:700px;height:700px}'
            . 'h1,p{position:absolute;margin:0;left:40px;width:820px;text-align:center;font-weight:normal;white-space:nowrap}h1{color:#f2cf6a}.filet{position:absolute;left:290px;width:320px;height:24px}.filet svg{display:block;width:320px;height:24px}'
            . '.texte{font-family:"Fell Italique",Fell,serif;font-size:32px;line-height:41px;color:#fbf3dc}.signature{font-family:Nightshade,"Fell Italique",serif;font-size:46px;line-height:52px;color:#f2cf6a}.suite{top:84px;font-size:34px;line-height:44px;color:#f2cf6a}'
            . '.bas{top:1090px;font-size:23px;line-height:31px;width:370px}.g{left:80px;text-align:left}.d{left:450px;text-align:right}.photo{position:absolute;border:8px solid #f7e6b4}.nom{top:1012px;font-family:Nightshade,"Fell Italique",serif;font-size:54px;line-height:60px;color:#f2cf6a}.nombre{top:1074px;font-size:26px;line-height:34px}';
        return Souvenir::zip([
            'mimetype' => 'application/epub+zip',
            'META-INF/container.xml' => '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/livre.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
            // Même personne, même identifiant : le carnet reçu plus tard remplace le précédent dans la bibliothèque.
            'OEBPS/livre.opf' => "<?xml version=\"1.0\" encoding=\"UTF-8\"?><package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"id\" xml:lang=\"$lang\" prefix=\"rendition: http://www.idpf.org/vocab/rendition/#\"><metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\"><dc:identifier id=\"id\">urn:bouteille-ocean:carnet:$id</dc:identifier><dc:title>$title</dc:title><dc:language>$lang</dc:language><dc:creator>" . ($x($who) ?: 'Bouteille Ocean') . '</dc:creator><meta property="dcterms:modified">' . gmdate('Y-m-d\TH:i:s\Z', $now) . '</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">auto</meta></metadata>'
                . "<manifest><item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/><item id=\"style\" href=\"style.css\" media-type=\"text/css\"/><item id=\"image\" href=\"couverture.jpg\" media-type=\"image/jpeg\" properties=\"cover-image\"/><item id=\"fond\" href=\"fond.jpg\" media-type=\"image/jpeg\"/><item id=\"couverture\" href=\"couverture.xhtml\" media-type=\"application/xhtml+xml\"/>$manifest</manifest><spine><itemref idref=\"couverture\"/>$spine</spine></package>",
            'OEBPS/nav.xhtml' => $page($title, '<nav epub:type="toc"><h1>' . ($en ? 'Contents' : 'Sommaire') . "</h1><ol><li><a href=\"couverture.xhtml\">$title</a></li>$list</ol></nav>", ''),
            'OEBPS/style.css' => $css,
            'OEBPS/couverture.xhtml' => $page($title, "<img class=\"fond\" src=\"couverture.jpg\" alt=\"$title\"/><p class=\"nom\" style=\"" . ltrim(self::small($who), ';') . "\">{$x($who)}</p><p class=\"nombre\">$count</p>"),
            'OEBPS/couverture.jpg' => (string)file_get_contents(self::DIR . 'couverture-' . ($en ? 'en' : 'fr') . '.jpg'),
            'OEBPS/fond.jpg' => (string)file_get_contents(self::DIR . 'fond.jpg'),
        ] + $out + $files);
    }
}
