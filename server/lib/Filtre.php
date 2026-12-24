<?php
declare(strict_types=1);

/** Premier tri des textes visibles des autres. Il arrête l'évident ; le signalement et la modération font le reste. */
final class Filtre
{
    /** Fins d'adresse qui ne sont pas aussi des mots courants : « arrivé.me voilà » n'est pas un lien. */
    private const LINK = '~https?:|www\.|[a-z0-9-]+\.(com|fr|net|org|info|io|xyz|ru|app|shop|online)(?![a-z0-9])|[a-z0-9-]+\.[a-z]{2,12}/\S~';
    private const PLAIN = ['à' => 'a', 'á' => 'a', 'â' => 'a', 'ä' => 'a', 'ã' => 'a', 'ç' => 'c', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'í' => 'i', 'î' => 'i', 'ï' => 'i',
        'ñ' => 'n', 'ó' => 'o', 'ô' => 'o', 'ö' => 'o', 'õ' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'œ' => 'oe', 'æ' => 'ae', '’' => "'"];
    private const DISGUISE = ['0' => 'o', '1' => 'i', '3' => 'e', '4' => 'a', '5' => 's', '@' => 'a', '$' => 's'];

    /** Raison du refus, à montrer à l'auteur, ou null si le texte passe. */
    public static function why(string $text): ?string
    {
        // Les accents composés et les caractères invisibles ne servent pas à passer au travers.
        $t = strtr((string)preg_replace('/[\p{Mn}\p{Cf}]/u', '', mb_strtolower($text)), self::PLAIN);
        if (preg_match(self::LINK, $t)) return 'Les liens et les adresses e-mail ne sont pas acceptés dans un texte visible des autres.';
        foreach (self::words() as $word => $re) if (preg_match($re, $t) || preg_match($re, strtr($t, self::DISGUISE))) return "Ce mot n'est pas accepté dans un texte visible des autres : « $word ».";
        return null;
    }

    /** @return array<string, string> mot => expression qui le trouve entier, au pluriel, ou coupé par des signes (« m.o.t ») */
    private static function words(): array
    {
        static $list = null;
        if ($list !== null) return $list;
        $list = [];
        foreach (file(__DIR__ . '/mots-refuses.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $w) {
            if ($w[0] === '#') continue;
            $parts = array_map(fn(string $p): string => implode('[^\pL\pN\s]{0,2}', array_map(fn(string $c): string => preg_quote($c, '~'), mb_str_split($p))), explode(' ', strtr($w, self::PLAIN)));
            $list[$w] = '~(?<![\pL\pN])' . implode('\s+', $parts) . '(?:e?s|x)?(?![\pL\pN])~u';
        }
        return $list;
    }
}
