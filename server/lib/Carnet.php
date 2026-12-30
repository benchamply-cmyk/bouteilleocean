<?php
declare(strict_types=1);

require_once __DIR__ . '/Souvenir.php';

/**
 * Le recueil d'une personne : toutes ses bouteilles, jetées et trouvées, dans un seul ePub à pages fixes, dans le style qu'elle choisit.
 * Une carte par page ; un long message continue sur la suivante, et une photo a la sienne.
 * Les lignes sont coupées ici, avec les mesures des polices jointes : chaque liseuse montre la même page.
 *
 * Fiche : celle de Souvenir, plus `num` et `date` (« Jetée le… » ou « Trouvée le… »).
 */
final class Carnet
{
    private const DIR = __DIR__ . '/carnet/';
    private const W = 900, H = 1200;
    /** Un recueil doit passer dans une boîte aux lettres : au-delà, les photos suivantes restent sur Bouteille Ocean. */
    private const PHOTOS = 30, WEIGHT = 9_000_000;

    /**
     * Titre de chaque recueil, sur deux lignes. Il se change ici, et nulle part ailleurs : la couverture, le sommaire et la bibliothèque le suivent.
     * Un titre long s'écrit plus petit, pour rester dans son cadre.
     */
    private const TITLES = [
        'nuit' => ['fr' => ['Atlas', 'de mes bouteilles'], 'en' => ['Atlas', 'of my bottles']],
        'parchemin' => ['fr' => ['Carnet', 'de voyageur'], 'en' => ['Traveller', 'logbook']],
        'aquarelle' => ['fr' => ['Mon carnet', 'de voyage'], 'en' => ['My travel', 'journal']],
    ];

    /**
     * Mise en page. `carte` : largeur, hauteur et degrés montrés. `titre` : police, haut, grande et petite taille, interligne en plus. `texte` : police, taille, interligne.
     * `large` : largeur du titre et du texte. `apres` : du titre au texte. `nom` : hauteur de la signature. `fin` : bas du texte. `lieu` : police, taille et largeur du lieu, en bas de page.
     * `polices` : famille => fichier. `images` : jointes au livre ; `fond` sous la carte, `calque` par-dessus, `suite` pour les pages sans carte (sinon `fond`).
     * `couverture` : police, x, ligne, taille, largeur et couleur des deux lignes du titre, du nom et du nombre ; puis l'angle et son centre.
     */
    private const STYLES = [
        'nuit' => [
            'carte' => [600, 600, 2.4], 'titre' => ['fell', 744, 52, 36, 4], 'texte' => ['fell-italique', 32, 41], 'large' => 750, 'apres' => 38, 'nom' => 58, 'fin' => 1045, 'lieu' => ['fell', 23, 370],
            'polices' => ['Fell' => 'fell', 'Fell Italique' => 'fell-italique', 'Nightshade' => 'nightshade'], 'images' => ['fond' => 'jpg'],
            'couverture' => [[['Fell', 450, 226, 80, 720, '#f2cf6a'], ['Fell Italique', 450, 312, 60, 720, '#f2cf6a'], ['Nightshade', 450, 1052, 54, 700, '#f2cf6a'], ['Fell', 450, 1098, 26, 700, '#f7e6b4']], [0, 0, 0]],
            'css' => 'html,body{background:#063a4f}body{color:#f7e6b4;font-family:Fell,serif}.carte{left:100px;top:20px;width:700px;height:700px}h1,p{text-align:center}h1{color:#f2cf6a}.filet{left:290px;width:320px;height:24px}'
                . '.texte{font-family:"Fell Italique",Fell,serif;color:#fbf3dc}.signature{font-family:Nightshade,"Fell Italique",serif;font-size:46px;line-height:52px;color:#f2cf6a}.suite{color:#f2cf6a}.bas{font-size:23px;line-height:31px}.photo{border:8px solid #f7e6b4}',
        ],
        'parchemin' => [
            'carte' => [732, 548, 2.4], 'titre' => ['fell', 676, 47, 35, 4], 'texte' => ['aurore', 34, 43], 'large' => 732, 'apres' => 14, 'nom' => 56, 'fin' => 1005, 'lieu' => ['fell', 23, 310],
            'polices' => ['Fell' => 'fell', 'Aurore' => 'aurore', 'Fell Italique' => 'fell-italique'], 'images' => ['fond' => 'jpg', 'calque' => 'png'],
            'couverture' => [[['Fell', 450, 260, 86, 680, '#ecc987'], ['Fell Italique', 450, 346, 66, 680, '#ecc987'], ['Fell Italique', 450, 1010, 40, 660, '#ecc987'], ['Fell', 450, 1056, 26, 660, '#ecc987']], [0, 0, 0]],
            'css' => 'html,body{background:#e2c795}body{color:#4a2a14;font-family:Fell,serif}.carte{left:84px;top:92px;width:732px;height:548px}h1,p{left:84px;width:732px;text-align:left}.filet{display:none}'
                . '.texte{font-family:Aurore,Fell,serif;color:#33200f}.signature{font-family:Aurore,Fell,serif;font-size:42px;line-height:50px;color:#33200f;text-align:right}.bas{font-size:23px;line-height:31px}.photo{border:8px solid #f3e4c0;outline:1px solid #4a2a14}',
        ],
        'aquarelle' => [
            'carte' => [900, 650, 2.6], 'titre' => ['homemade', 664, 38, 27, 24], 'texte' => ['reenie', 43, 45], 'large' => 750, 'apres' => 16, 'nom' => 60, 'fin' => 1005, 'lieu' => ['special', 20, 370],
            'polices' => ['Homemade' => 'homemade', 'Reenie' => 'reenie', 'Special' => 'special'], 'images' => ['fond' => 'jpg', 'suite' => 'jpg', 'calque' => 'png', 'bouteille' => 'png'],
            'couverture' => [[['Homemade', 350, 194, 50, 500, '#1f4c5e'], ['Homemade', 350, 252, 36, 500, '#1f4c5e'], ['Homemade', 185, 1010, 38, 320, '#fffdf6'], ['Special', 350, 298, 22, 500, '#26343a']], [-2, 330, 200]],
            'css' => 'html,body{background:#f6f0df}body{color:#26343a;font-family:Reenie,cursive}.carte{left:0;top:0;width:900px;height:650px}h1,p{left:70px;width:760px;text-align:left}h1,.suite{font-family:Homemade,Reenie,cursive;color:#1f4c5e}.filet{left:70px;width:320px;height:14px;margin-top:-8px}'
                . '.signature{font-family:Homemade,Reenie,cursive;font-size:32px;line-height:58px;color:#1f4c5e;text-align:right}.bas{font-family:Special,monospace;font-size:20px;line-height:30px}.g{color:#b0432e;width:310px;left:66px;top:1078px;padding:8px 0;border:3px solid #b0432e;border-radius:6px;text-align:center;transform:rotate(-3deg)}.photo{border:8px solid #fffdf6;outline:1px solid #cfc6b0;transform:rotate(1.2deg)}',
        ],
    ];
    /** Noms des styles, le premier par défaut. */
    public const NAMES = ['nuit', 'parchemin', 'aquarelle'];

    /** @param array<int, array> $fiches dans l'ordre du voyage. @return array{name: string, type: string, data: string} */
    public static function make(array $fiches, string $who, string $id, string $lang, int $now, string $style = 'nuit', string $title = ''): array
    {
        $en = $lang === 'en';
        // Rien encore : une page neutre montre où viendront le titre, le message, la date et le lieu.
        $wanted = $title;
        if ($empty = $fiches === []) $fiches = [self::blank($en)];
        $s = self::STYLES[$style];
        $x = Souvenir::xml(...);
        [[$face, $top, $big, $small, $lead], [$hand, $size, $line], $max, [$type, $tiny, $side]] = [$s['titre'], $s['texte'], $s['large'], $s['lieu']];
        [$roman, $italic, $foots] = [self::font($face), self::font($hand), self::font($type)];
        // En pleine mer, le cadre serait vide : la carte prend alors du champ.
        $points = array_map(static fn(array $f): array => [$f['lat'], $f['lon'], $f['zone']], $fiches);
        $maps = Souvenir::charts($points, ...$s['carte']);
        $sea = array_filter($maps, static fn(array $m): bool => $m['land'] === []);
        $maps = Souvenir::charts(array_intersect_key($points, $sea), $s['carte'][0], $s['carte'][1], 36) + $maps;

        $photos = self::photos($fiches);
        $pages = $files = $toc = [];
        foreach ($fiches as $i => $f) {
            $toc[] = [count($pages), $f['title']];
            $place = $foots->wrap($f['place'], $tiny, $side, true);
            $foot = "<p class=\"g bas\">{$x($f['date'])}<br/>{$x($f['num'] === 0 ? ($en ? 'Bottle no. …' : 'Bouteille n° …') : ($en ? "Bottle no. {$f['num']}" : "Bouteille n° {$f['num']}"))}</p><p class=\"d bas\">{$x($place[0] . (count($place) > 1 ? '…' : ''))}<br/>{$x($f['position'])}</p>";
            // Titre : une ligne en grand, sinon trois au plus en petit.
            [$title, $high] = [$roman->wrap($f['title'], $big, $max, true), $big];
            if (count($title) > 1) [$title, $high] = [$roman->wrap($f['title'], $small, $max, true), $small];
            if (count($title) > 3) $title = [$title[0], $title[1], $title[2] . '…'];
            $y = $top + 4 + count($title) * ($high + $lead);
            $head = self::map($style, $maps[$i], $f, $en) . "<h1 style=\"top:{$top}px;font-size:{$high}px;line-height:" . ($high + $lead) . 'px">' . implode('<br/>', array_map($x, $title)) . "</h1><div class=\"filet\" style=\"top:{$y}px\">" . self::RULE[$style] . '</div>';
            $lines = trim($f['body']) === '' ? [] : $italic->wrap(trim($f['body']), $size, $max, true);
            if ($f['extra'] !== '') $lines = [...$lines, ...($lines === [] ? [] : ['']), ...$italic->wrap($f['extra'], $size, $max, true)];
            $y += $s['apres'];
            for ($first = true; $first || $lines !== []; $first = false) {
                if (!$first) { $head = "<p class=\"suite\">{$x($title[0] . (count($title) > 1 ? '…' : ''))}</p>"; $y = 170; }
                $room = max(1, intdiv($s['fin'] - $y, $line));
                $part = array_splice($lines, 0, $room);
                while ($lines !== [] && $lines[0] === '') array_shift($lines);
                // La signature suit la dernière ligne ; faute de place, elle emporte cette ligne sur la page suivante.
                if ($lines === [] && $f['from'] !== '' && $y + count($part) * $line + $s['nom'] > $s['fin'] + $line && count($part) > 1) $lines = array_splice($part, -1);
                $sign = $lines === [] && $f['from'] !== '' ? '<p class="signature" style="top:' . ($y + count($part) * $line + 6) . "px" . (mb_strlen($f['from']) > 32 ? ';font-size:27px' : '') . "\">{$x($f['from'])}</p>" : '';
                $pages[] = [$f['title'], $first, $head . ($part === [] ? '' : "<p class=\"texte\" style=\"top:{$y}px\">" . implode('<br/>', array_map($x, $part)) . '</p>') . $sign . $foot];
            }
            foreach ($photos[$i] ?? [] as $n => [$jpeg, $w, $h, $alt]) {
                $fit = min(740 / $w, 850 / $h);
                [$w, $h] = [(int)($w * $fit), (int)($h * $fit)];
                $files["OEBPS/photo-$i-$n.jpg"] = $jpeg;
                $pages[] = [$f['title'], false, "<p class=\"suite\">{$x($title[0] . (count($title) > 1 ? '…' : ''))}</p>" . sprintf('<img class="photo" src="photo-%s.jpg" alt="%s" style="left:%dpx;top:%dpx;width:%dpx;height:%dpx"/>', "$i-$n", $x($alt), intdiv(self::W - $w, 2) - 8, 170 + intdiv(860 - $h, 2) - 8, $w, $h) . $foot];
            }
        }
        return ['name' => ($en ? 'my-bottles' : 'mes-bouteilles') . '.epub', 'type' => 'application/epub+zip', 'data' => self::book($style, $pages, $toc, $files, $who, $empty ? 0 : count($fiches), $id, $lang, $now, $wanted)];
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

    /** Sous le titre : une étoile, rien, ou un trait de pinceau. */
    private const RULE = [
        'nuit' => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 24" aria-hidden="true"><path d="M0 12h130M190 12h130" stroke="#f2cf6a"/><path d="M160 0l5 9l9 3l-9 4l-5 9l-5 -9l-9 -4l9 -3z" fill="#f2cf6a"/></svg>',
        'parchemin' => '',
        'aquarelle' => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 14" aria-hidden="true"><path d="M3 6q150 9 312 -2" stroke="#d59a2d" stroke-width="5" fill="none" stroke-linecap="round"/></svg>',
    ];

    /** Page montrée tant qu'aucune bouteille n'est dans le recueil. */
    private static function blank(bool $en): array
    {
        return ['num' => 0, 'date' => 'Date', 'title' => $en ? 'Your first bottle' : 'Ta première bouteille', 'body' => $en ? 'Its message will be written here.' : 'Son message s\'écrira ici.', 'from' => '',
            'place' => $en ? 'Place' : 'Lieu', 'lat' => 0.0, 'lon' => -25.0, 'zone' => 0, 'position' => 'Position', 'photos' => [], 'extra' => ''];
    }

    private static function count(int $n, bool $en): string
    {
        if ($n < 2) return $en ? "$n bottle" . ($n ? '' : 's') : "$n bouteille";
        return $en ? "$n bottles, thrown and found" : "$n bouteilles, jetées et trouvées";
    }

    /** Titre sur deux lignes : celui du style, ou celui que la personne a écrit, coupé au plus près de son milieu. @return array{string, string} */
    private static function words(string $style, string $wanted, string $lang): array
    {
        $own = self::TITLES[$style][$lang];
        if ($wanted === '' || $wanted === implode(' ', $own)) return $own;
        $all = explode(' ', $wanted);
        if (mb_strlen($wanted) < 16 || count($all) < 2) return [$wanted, ''];
        $best = 1;
        for ($i = 2; $i < count($all); $i++) if (abs(mb_strlen(implode(' ', array_slice($all, 0, $i))) - mb_strlen($wanted) / 2) < abs(mb_strlen(implode(' ', array_slice($all, 0, $best))) - mb_strlen($wanted) / 2)) $best = $i;
        return [implode(' ', array_slice($all, 0, $best)), implode(' ', array_slice($all, $best))];
    }

    /** Petites couvertures des trois styles, au nom de la personne, pour choisir. @return array<string, string> style => image JPEG */
    public static function covers(string $who, string $title, int $n, string $lang): array
    {
        $out = [];
        foreach (self::NAMES as $style) $out[$style] = self::cover($style, [...self::words($style, $title, $lang), $who, self::count($n, $lang === 'en')], .4, true)[0];
        return $out;
    }

    private static function font(string $name): Police { return new Police(self::DIR . "$name.ttf"); }

    /** La carte de la bouteille, dans le style du recueil. Une zone se montre par un disque : le recueil ne dit pas plus que la carte. */
    private static function map(string $style, array $m, array $f, bool $en): string
    {
        $d = implode('', array_map(static fn(array $r): string => 'M' . implode('L', array_map(static fn(array $p): string => "$p[0] $p[1]", $r)) . 'Z', $m['land']));
        [$w, $h] = self::STYLES[$style]['carte'];
        $label = Souvenir::xml(($en ? 'Map: ' : 'Carte : ') . ($f['place'] ?: $f['position']));
        $disk = static fn(string $c): string => "<circle cx=\"{$m['x']}\" cy=\"{$m['y']}\" r=\"" . sprintf('%.1F', max(30, $m['zone'])) . "\" fill=\"$c\" fill-opacity=\".22\" stroke=\"$c\" stroke-width=\"2\" stroke-dasharray=\"7 5\"/>";
        if ($style === 'nuit') return self::night($d, $f['zone'] > 0 ? $disk('#f2cf6a') : null, $label, $en);
        $open = "<svg class=\"carte\" xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" viewBox=\"0 0 $w $h\" role=\"img\" aria-label=\"$label\"><defs>" . ($d === '' ? '' : "<path id=\"terre\" d=\"$d\"/>");
        $use = static fn(string $how): string => $d === '' ? '' : "<use xlink:href=\"#terre\" $how/>";
        $line = static fn(string $c, float $wide, float $o = 1): string => $use("fill=\"none\" stroke=\"$c\" stroke-width=\"$wide\" stroke-opacity=\"$o\" stroke-linejoin=\"round\"");
        if ($style === 'parchemin') {
            $water = '';
            foreach ([[34, .16], [24, .26], [15, .4], [7, .6]] as [$wide, $o]) $water .= $line('#4a2a14', $wide, $o) . $line('#dcc293', $wide - 1);
            return "$open</defs>$water" . $use('fill="#c99d5e" fill-opacity=".62" fill-rule="evenodd" stroke="#4a2a14" stroke-width="1.8" stroke-linejoin="round"')
                . ($f['zone'] > 0 ? $disk('#a3231a') : "<path d=\"M{$m['x']} {$m['y']}m-13 -13l26 26m0 -26l-26 26\" stroke=\"#a3231a\" stroke-width=\"7\" stroke-linecap=\"round\"/>") . '</svg>';
        }
        // Le bas de la carte suit le bord du lavis, peint dans l'image de fond.
        return $open . '<clipPath id="lavis"><path d="M0 0H900V600C850 640 800 596 735 628S610 602 540 634S410 600 330 636S190 604 120 632S30 606 0 622Z"/></clipPath>' . ($d === '' ? '' : '<clipPath id="cote"><use xlink:href="#terre"/></clipPath>') . '</defs><g clip-path="url(#lavis)">'
            . $line('#d9efec', 26, .35) . $line('#e9f7f2', 12, .55) . $use('fill="#efe2bd" fill-rule="evenodd"') . ($d === '' ? '' : '<g clip-path="url(#cote)">' . $line('#c98f4b', 16, .32) . $line('#93a05c', 60, .22) . '</g>') . $line('#3d3a35', 1.7) . '</g>'
            . ($f['zone'] > 0 ? $disk('#b0432e') : '<image xlink:href="bouteille.png" x="' . ($m['x'] - 22) . '" y="' . ($m['y'] - 122) . '" width="44" height="130"/>') . '</svg>';
    }

    /** Carte ronde de l'atlas de nuit, avec sa couronne graduée. */
    private static function night(string $d, ?string $disk, string $label, bool $en): string
    {
        $ticks = $rays = $points = '';
        for ($i = 0; $i < 72; $i++) $ticks .= self::ray($i * 5, 306, $i % 6 ? 314 : 324);
        for ($i = 0; $i < 16; $i++) $rays .= self::ray($i * 22.5, 0, 300);
        foreach (['N', 'E', 'S', $en ? 'W' : 'O'] as $i => $l) {
            [$px, $py] = [300 + [0, 328, 0, -328][$i], 300 + [-328, 0, 328, 0][$i]];
            $points .= "<circle cx=\"$px\" cy=\"$py\" r=\"20\" fill=\"#083648\" stroke=\"#f2cf6a\" stroke-width=\"1.6\"/><text x=\"$px\" y=\"" . ($py + 9) . "\" text-anchor=\"middle\" font-family=\"Fell, serif\" font-size=\"26\" fill=\"#f2cf6a\">$l</text>";
        }
        $halo = $disk ?? '<circle cx="300" cy="300" r="26" fill="#f2cf6a" fill-opacity=".18"/><path d="M300 270L306 294L330 300L306 306L300 330L294 306L270 300L294 294Z" fill="#ffd447"/>';
        return '<svg class="carte" xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 700 700" role="img" aria-label="' . $label . '"><defs><clipPath id="rond"><circle cx="300" cy="300" r="300"/></clipPath></defs>'
            . '<circle cx="300" cy="300" r="300" fill="#052a39" fill-opacity=".75"/><g clip-path="url(#rond)"><g fill="none" stroke="#f2cf6a"><path d="' . $rays . '" stroke-width=".8" stroke-opacity=".22"/><g stroke-width=".7" stroke-opacity=".35"><circle cx="300" cy="300" r="90"/><circle cx="300" cy="300" r="170"/><circle cx="300" cy="300" r="240"/></g></g>'
            . ($d === '' ? '' : "<path d=\"$d\" fill=\"#1c5468\" fill-rule=\"evenodd\" stroke=\"#f2cf6a\" stroke-width=\"9\" stroke-opacity=\".14\" stroke-linejoin=\"round\"/><path d=\"$d\" fill=\"none\" stroke=\"#f2cf6a\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/>") . $halo . '</g>'
            . '<g fill="none" stroke="#f2cf6a"><circle cx="300" cy="300" r="303" stroke-width="2.4"/><circle cx="300" cy="300" r="327" stroke-width="1.2"/><path d="' . $ticks . '" stroke-width="1.3"/></g>' . $points . '</svg>';
    }

    /**
     * Couverture : l'image, et ses quatre textes à la taille qui tient dans leur cadre.
     * Le titre et le nombre sont dessinés dans l'image, que les bibliothèques montrent en vignette. Le nom reste en texte : il peut contenir des signes que ces polices n'ont pas.
     * @return array{string, string} l'image, et les textes de la page
     */
    private static function cover(string $style, array $texts, float $scale = 1.5, bool $all = false): array
    {
        $path = self::DIR . "$style-couverture.jpg";
        [$spots, [$angle, $cx, $cy]] = self::STYLES[$style]['couverture'];
        $draw = function_exists('imagettftext');
        $img = $draw ? imagecreatefromjpeg($path) : null;
        if ($draw && $scale !== 1.5) $img = imagescale($img, (int)(self::W * $scale), (int)(self::H * $scale));
        $out = '';
        foreach ($texts as $i => $t) {
            if ($draw && ($i !== 2 || $all)) $t = trim(self::font(self::STYLES[$style]['polices'][$spots[$i][0]])->known($t));
            if ($t === '') continue;
            [$family, $px, $py, $size, $max, $color] = $spots[$i];
            $file = self::STYLES[$style]['polices'][$family];
            $size = min($size, $size * $max / max(1, self::font($file)->width($t, $size)));
            $turn = $i === 2 ? 0 : $angle;
            if ($draw && ($i !== 2 || $all)) {
                // Image à l'échelle $scale de la page ; GD compte en points.
                $file = self::DIR . "$file.ttf";
                $box = imagettfbbox($size * $scale * .75, 0, $file, $t);
                [$a, $dx, $dy] = [deg2rad($turn), $px - ($box[0] + $box[2]) / 2 / $scale - $cx, $py - $cy];
                imagettftext($img, $size * $scale * .75, -$turn, (int)($scale * ($cx + $dx * cos($a) - $dy * sin($a))), (int)($scale * ($cy + $dx * sin($a) + $dy * cos($a))), imagecolorallocate($img, ...sscanf($color, '#%2x%2x%2x')), $file, $t);
                continue;
            }
            $out .= sprintf('<text x="%d" y="%d" text-anchor="middle" font-family="%s, serif" font-size="%.1F" fill="%s"%s>%s</text>', $px, $py, $family, $size, $color, $turn == 0 ? '' : " transform=\"rotate($turn $cx $cy)\"", Souvenir::xml($t));
        }
        if ($draw) { ob_start(); imagejpeg($img, null, 82); }
        return [$draw ? (string)ob_get_clean() : (string)file_get_contents($path), $out === '' ? '' : '<svg class="fond" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200">' . $out . '</svg>'];
    }

    private static function ray(float $deg, float $from, float $to): string
    {
        [$c, $s] = [cos(deg2rad($deg)), sin(deg2rad($deg))];
        return sprintf('M%.1F %.1FL%.1F %.1F', 300 + $from * $c, 300 + $from * $s, 300 + $to * $c, 300 + $to * $s);
    }

    private static function book(string $style, array $pages, array $toc, array $files, string $who, int $n, string $id, string $lang, int $now, string $wanted): string
    {
        $en = $lang === 'en';
        $x = Souvenir::xml(...);
        $s = self::STYLES[$style];
        $words = self::words($style, $wanted, $lang);
        $name = trim(implode(' ', $words));
        $title = $x($name);
        $count = self::count($n, $en);
        [$image, $texts] = self::cover($style, [...$words, $who, $count]);
        $page = static fn(string $name, string $in, string $head = '<link rel="stylesheet" type="text/css" href="style.css"/>'): string => "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" lang=\"$lang\" xml:lang=\"$lang\"><head><title>{$x($name)}</title><meta name=\"viewport\" content=\"width=" . self::W . ', height=' . self::H . "\"/>$head</head><body>$in</body></html>";
        $manifest = $spine = '';
        $out = [];
        foreach ($pages as $i => [$head, $map, $in]) {
            // Le calque passe sur la carte, sous le texte.
            if ($map && isset($s['images']['calque'])) $in = str_replace('<h1 ', '<img class="fond" src="calque.png" alt=""/><h1 ', $in);
            $out["OEBPS/page-$i.xhtml"] = $page($head, '<img class="fond" src="' . (!$map && isset($s['images']['suite']) ? 'suite' : 'fond') . ".jpg\" alt=\"\"/>$in");
            $manifest .= "<item id=\"page-$i\" href=\"page-$i.xhtml\" media-type=\"application/xhtml+xml\"" . (str_contains($in, '<svg') ? ' properties="svg"' : '') . '/>';
            $spine .= "<itemref idref=\"page-$i\"/>";
        }
        foreach (array_keys($files) as $i => $f) $manifest .= "<item id=\"photo-$i\" href=\"" . basename($f) . '" media-type="image/jpeg"/>';
        $list = implode('', array_map(static fn(array $t): string => "<li><a href=\"page-$t[0].xhtml\">{$x($t[1])}</a></li>", $toc));
        foreach ($s['images'] as $part => $ext) {
            $files["OEBPS/$part.$ext"] = (string)file_get_contents(self::DIR . "$style-$part.$ext");
            $manifest .= "<item id=\"$part\" href=\"$part.$ext\" media-type=\"image/" . ($ext === 'jpg' ? 'jpeg' : $ext) . '"/>';
        }
        $css = '';
        foreach ($s['polices'] as $family => $file) {
            $files["OEBPS/$file.ttf"] = (string)file_get_contents(self::DIR . "$file.ttf");
            $manifest .= "<item id=\"$file\" href=\"$file.ttf\" media-type=\"font/ttf\"/>";
            $css .= "@font-face{font-family:\"$family\";src:url($file.ttf)}";
        }
        [, $size, $line] = $s['texte'];
        $css .= 'html,body{margin:0;padding:0;width:900px;height:1200px}body{position:relative;overflow:hidden}.fond{position:absolute;left:0;top:0;width:900px;height:1200px}.carte,.filet,.photo{position:absolute}.filet svg{display:block;width:100%;height:100%}'
            . "h1,p{position:absolute;margin:0;left:40px;width:820px;font-weight:normal;white-space:nowrap}.texte{font-size:{$size}px;line-height:{$line}px}.suite{top:84px;font-size:{$s['titre'][3]}px;line-height:44px}{$s['css']}"
            . '.bas{top:1090px;width:370px}.d{left:450px;text-align:right}' . ($style === 'aquarelle' ? '' : '.g{left:80px;text-align:left}');
        return Souvenir::zip([
            'mimetype' => 'application/epub+zip',
            'META-INF/container.xml' => '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/livre.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
            // Même personne, même style, même identifiant : le recueil reçu plus tard remplace le précédent dans la bibliothèque.
            'OEBPS/livre.opf' => "<?xml version=\"1.0\" encoding=\"UTF-8\"?><package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"id\" xml:lang=\"$lang\" prefix=\"rendition: http://www.idpf.org/vocab/rendition/#\"><metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\"><dc:identifier id=\"id\">urn:bouteille-ocean:carnet:$style:$id</dc:identifier><dc:title>$title</dc:title><dc:language>$lang</dc:language><dc:creator>" . ($x($who) ?: 'Bouteille Ocean') . '</dc:creator><meta property="dcterms:modified">' . gmdate('Y-m-d\TH:i:s\Z', $now) . '</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">auto</meta></metadata>'
                . "<manifest><item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/><item id=\"style\" href=\"style.css\" media-type=\"text/css\"/><item id=\"image\" href=\"couverture.jpg\" media-type=\"image/jpeg\" properties=\"cover-image\"/><item id=\"couverture\" href=\"couverture.xhtml\" media-type=\"application/xhtml+xml\"" . ($texts === '' ? '' : ' properties="svg"') . "/>$manifest</manifest><spine><itemref idref=\"couverture\"/>$spine</spine></package>",
            'OEBPS/nav.xhtml' => $page($name, '<nav epub:type="toc"><h1>' . ($en ? 'Contents' : 'Sommaire') . "</h1><ol><li><a href=\"couverture.xhtml\">$title</a></li>$list</ol></nav>", ''),
            'OEBPS/style.css' => $css,
            'OEBPS/couverture.xhtml' => $page($name, "<img class=\"fond\" src=\"couverture.jpg\" alt=\"$title, $count\"/>$texts"),
            'OEBPS/couverture.jpg' => $image,
        ] + $out + $files);
    }
}
