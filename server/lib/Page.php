<?php
declare(strict_types=1);

/** Pages lisibles sans JavaScript, pour les moteurs de recherche. Elles reçoivent seulement ce que la carte montre déjà à tous. */
final class Page
{
    /** La même adresse que dans core/liens.ts. */
    private const MAIL = 'contact@bouteilleocean.com';

    private static function e(string $t): string { return htmlspecialchars($t, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

    /** Même mesure que core/affiche.ts, à peu près : le titre garde ses mots entiers. */
    private static function h1(string $t): string
    {
        $longest = max(1, ...array_map(mb_strlen(...), preg_split('/\s+/u', $t) ?: ['']));
        return sprintf('<h1 style="--mot:%.2F">%s</h1>', $longest * 0.86, self::e($t));
    }

    /** @param array $b bouteille telle que Api::card() la donne à un visiteur */
    public static function bottle(array $b, string $site): string
    {
        $where = implode(', ', array_filter([$b['spot'], $b['city']], fn(string $t): bool => $t !== ''));
        $name = $b['title'] !== '' ? $b['title'] : "Bouteille n° {$b['num']}";
        $text = $b['body'] !== '' ? $b['body'] : $b['preview'];
        $exact = $b['place'] === 'exacte';
        $url = "$site/bouteille/{$b['id']}";
        $about = mb_strimwidth(trim((string)preg_replace('/\s+/u', ' ', $text !== '' ? $text : 'Un message en bouteille à trouver' . ($where !== '' ? " : $where" : '') . ($b['reach'] === 0 ? '. Ouvre-la pour le lire en entier.' : '. Va sur place pour le lire en entier.'))), 0, 160, '…');
        $data = ['@context' => 'https://schema.org', '@type' => 'CreativeWork', 'name' => $name, 'description' => $about, 'url' => $url, 'inLanguage' => 'fr', 'datePublished' => $b['thrown_at'],
            'contentLocation' => ['@type' => 'Place', 'name' => $where !== '' ? $where : $name] + ($exact ? ['geo' => ['@type' => 'GeoCoordinates', 'latitude' => $b['lat'], 'longitude' => $b['lon']]] : [])]
            + ($b['cover'] === null ? [] : ['image' => $site . $b['cover']]);
        $image = $b['cover'] === null ? "$site/images/partage.jpg" : $site . $b['cover'];
        // Une bouteille qui a une fin quitte aussi les résultats de recherche à cette date.
        $head = '<link rel="canonical" href="' . self::e($url) . '">' . ($b['expires_at'] === null ? '' : "<meta name=\"robots\" content=\"unavailable_after: {$b['expires_at']}\">")
            . '<meta property="og:title" content="' . self::e($name) . '"><meta property="og:description" content="' . self::e($about) . '"><meta property="og:image" content="' . self::e($image) . '">'
            . '<script type="application/ld+json">' . json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_INVALID_UTF8_SUBSTITUTE) . '</script>';
        $found = (int)$b['found'];
        return self::frame($name . ($where !== '' ? " · $where" : ''), $about, $head, self::h1($name)
            . ($b['cover'] === null ? '' : '<img class="photo-lieu" src="' . self::e($b['cover']) . '" alt="' . self::e('Photo du lieu' . ($where !== '' ? " : $where" : '')) . '">')
            . ($where === '' ? '' : '<p class="lieu">' . self::e($where) . '</p>')
            . ($exact ? sprintf('<p class="doux">%.4F, %.4F</p>', $b['lat'], $b['lon']) : '<p class="doux">La position est approximative.</p>')
            . ($text === '' ? '' : '<p class="indice">' . self::e($text) . '</p>')
            . ($b['body'] !== '' ? '' : '<p>' . Api::where($b['reach']) . '</p>')
            . '<p class="doux">Jetée le ' . gmdate('d/m/Y', (int)strtotime($b['thrown_at'])) . ', ' . ($found ? "trouvée $found fois" : 'jamais trouvée') . '.</p>'
            . "<p class=\"actions\"><a class=\"bouton grand\" href=\"/carte/{$b['id']}\">Voir la bouteille sur la carte</a><a class=\"contour grand\" href=\"/ecrire\">Jeter une bouteille</a></p>");
    }

    public static function missing(string $message): string
    {
        return self::frame('Bouteille introuvable', $message, '<meta name="robots" content="noindex">', self::h1('Bouteille introuvable') . '<p>' . self::e($message) . '</p><p class="actions"><a class="bouton" href="/carte">Voir la carte des bouteilles</a></p>');
    }

    private static function frame(string $title, string $about, string $head, string $main): string
    {
        return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>' . self::e($title) . ' · Bouteille Ocean</title>'
            . '<meta name="description" content="' . self::e($about) . '"><meta name="theme-color" content="#12485F"><link rel="icon" href="/icone.svg" type="image/svg+xml"><link rel="stylesheet" href="/style.css">' . $head . '</head>'
            . '<body class="vitrine"><header class="haut"><a class="marque" href="/"><img src="/icone.svg" alt="" width="32" height="32">Bouteille Ocean</a><nav><a href="/carte">La carte</a><a href="/ecrire">Écrire</a></nav></header>'
            . '<main class="page">' . $main . '</main><footer class="bas"><a href="/conditions">Conditions</a><a href="/confidentialite">Confidentialité</a><a href="/mentions-legales">Mentions légales</a><a href="mailto:' . self::MAIL . '">Nous écrire</a></footer></body></html>';
    }

    /** Plan du site : l'accueil, la carte et chaque bouteille de la carte. */
    public static function sitemap(array $bottles, string $site): string
    {
        $out = '<?xml version="1.0" encoding="UTF-8"?>' . "\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\"><url><loc>$site/</loc></url><url><loc>$site/carte</loc></url>";
        foreach ($bottles as $b) $out .= "<url><loc>$site/bouteille/{$b['id']}</loc><lastmod>{$b['thrown_at']}</lastmod></url>";
        return "$out</urlset>\n";
    }
}
