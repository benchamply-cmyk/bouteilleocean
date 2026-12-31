<?php
declare(strict_types=1);
namespace Carnet;

/*
 * WordPress laisse normalement lire tout fichier dont on a l'adresse, même celui d'un texte privé. Ici, le dossier
 * des envois passe entièrement par servir() : un fichier est public seulement si un texte public le montre.
 */
const REGLES = <<<'TXT'
# Carnet d'équipage : chaque fichier passe par WordPress, qui vérifie le droit de le lire.
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteRule ^fonts/[^/]+\.(woff2?|ttf|otf)$ - [L]
RewriteRule ^ %s?carnet_fichier=1 [L]
</IfModule>
<IfModule !mod_rewrite.c>
Require all denied
</IfModule>
TXT;

function proteger_dossier(): bool
{
    $base = wp_upload_dir()['basedir'];
    wp_mkdir_p($base);
    return file_put_contents("$base/.htaccess", sprintf(REGLES, (string)wp_parse_url(site_url('/index.php'), PHP_URL_PATH)) . "\n") !== false;
}

/* ---------- Quels fichiers un texte montre-t-il ? ---------- */

/** @return array{publics: int[], internes: int[]} Identifiants des fichiers cités, hors et dans les passages internes. */
function fichiers_cites(string $contenu): array
{
    $textes = ['publics' => '', 'internes' => ''];
    $ids = ['publics' => [], 'internes' => []];
    $lire = function (array $blocs, string $ou) use (&$lire, &$textes, &$ids): void {
        foreach ($blocs as $b) {
            $la = $b['blockName'] === BLOC_INTERNE ? 'internes' : $ou;
            $a = $b['attrs'] ?? [];
            $textes[$la] .= ' ' . implode(' ', array_filter($b['innerContent'], 'is_string')) . ' ' . wp_json_encode($a, JSON_UNESCAPED_SLASHES);
            if (in_array($b['blockName'], ['core/image', 'core/gallery', 'core/audio', 'core/video', 'core/file', 'core/cover', 'core/media-text'], true))
                foreach ([$a['id'] ?? 0, $a['mediaId'] ?? 0, ...(array)($a['ids'] ?? [])] as $i) $ids[$la][] = (int)$i;
            $lire($b['innerBlocks'], $la);
        }
    };
    $lire(parse_blocks($contenu), 'publics');
    $url = preg_quote((string)preg_replace('@^https?:@', '', wp_upload_dir()['baseurl']), '@');
    foreach ($textes as $ou => $t) {
        preg_match_all("@$url/([^\"'<>\\s?#\\\\]+)@u", $t, $m);
        foreach (array_unique($m[1]) as $chemin) $ids[$ou][] = fichier_de(rawurldecode($chemin));
        preg_match_all('/wp-image-(\d+)/', $t, $m);
        array_push($ids[$ou], ...array_map('intval', $m[1]));
        preg_match_all('/\[(?:gallery|playlist)[^\]]*ids=["\']([\d, ]+)/', $t, $m);
        foreach ($m[1] as $l) array_push($ids[$ou], ...array_map('intval', explode(',', $l)));
        $ids[$ou] = array_values(array_unique(array_filter($ids[$ou])));
    }
    return $ids;
}

/** Fichier de la médiathèque auquel appartient un chemin, y compris une miniature ou l'original d'une photo réduite. 0 si aucun. */
function fichier_de(string $chemin): int
{
    global $wpdb;
    $id = (int)$wpdb->get_var($wpdb->prepare("SELECT post_id FROM $wpdb->postmeta WHERE meta_key = '_wp_attached_file' AND meta_value = %s LIMIT 1", $chemin));
    if ($id) return $id;
    $nom = '"' . wp_basename($chemin) . '"';
    $candidats = $wpdb->get_col($wpdb->prepare("SELECT post_id FROM $wpdb->postmeta WHERE meta_key = '_wp_attachment_metadata' AND meta_value LIKE %s", '%' . $wpdb->esc_like($nom) . '%'));
    foreach ($candidats as $c) if (dirname((string)get_post_meta((int)$c, '_wp_attached_file', true)) === dirname($chemin)) return (int)$c;
    return 0;
}

add_action('save_post', function (int $id, \WP_Post $p): void {
    if (wp_is_post_revision($id) || in_array($p->post_type, ['attachment', 'wp_block'], true)) return;
    $cites = fichiers_cites($p->post_content);
    foreach (['_carnet_public' => $cites['publics'], '_carnet_interne' => $cites['internes']] as $cle => $ids) {
        delete_post_meta($id, $cle);
        foreach ($ids as $i) add_post_meta($id, $cle, $i);
    }
}, 10, 2);

/** Public : montré par un texte publié sans mot de passe. Un fichier placé dans un passage interne ne l'est jamais. */
function est_public(int $id): bool
{
    global $wpdb;
    if (!$id || get_post_meta($id, '_carnet_trace_gps', true)) return false;
    if (in_array($id, [(int)get_option('site_icon'), (int)get_option('site_logo'), (int)get_theme_mod('custom_logo')], true)) return true;
    $cite = fn(string $cles, string $etat): bool => (bool)$wpdb->get_var($wpdb->prepare(
        "SELECT 1 FROM $wpdb->postmeta m JOIN $wpdb->posts p ON p.ID = m.post_id WHERE m.meta_key IN ($cles) AND m.meta_value = %s $etat LIMIT 1", (string)$id));
    return !$cite("'_carnet_interne'", '') && $cite("'_carnet_public','_thumbnail_id'", "AND p.post_status = 'publish' AND p.post_password = ''");
}

/* ---------- Lecture ---------- */

add_action('init', function (): void { if (isset($_GET['carnet_fichier'])) servir(); }, 1);

function refuser(int $code = 404): never
{
    nocache_headers();
    status_header($code);
    header('Content-Type: text/plain; charset=utf-8');
    exit($code === 404 ? 'Fichier introuvable.' : '');
}

function servir(): never
{
    $dossier = wp_upload_dir();
    $racine = rtrim((string)wp_parse_url($dossier['baseurl'], PHP_URL_PATH), '/') . '/';
    $demande = rawurldecode((string)strtok((string)($_SERVER['REQUEST_URI'] ?? ''), '?'));
    if (!str_starts_with($demande, $racine)) refuser();
    $chemin = substr($demande, strlen($racine));
    $base = realpath($dossier['basedir']);
    $f = str_contains($chemin, "\0") ? false : realpath("$base/$chemin");
    if ($f === false || !is_file($f) || $f !== "$base/$chemin") refuser();
    $type = wp_check_filetype($f)['type'] ?: '';
    if ($type === '' || !($id = fichier_de($chemin))) refuser();

    $equipage = est_equipage();
    if (!$equipage) {
        // L'original d'une photo réduite garde sa position : il reste à bord.
        $original = wp_get_attachment_metadata($id)['original_image'] ?? '';
        if (!est_public($id) || ($original !== '' && $original === basename($f))) refuser();
    }

    while (ob_get_level()) ob_end_clean();
    ignore_user_abort(false);
    set_time_limit(0);
    header_remove('X-Powered-By');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; sandbox");
    header('Cache-Control: ' . ($equipage ? 'private, max-age=86400' : 'public, max-age=3600'));
    header('Vary: Cookie');
    header("Content-Type: $type");
    $affichable = preg_match('@^(image|audio|video)/@', $type) || $type === 'application/pdf';
    header('Content-Disposition: ' . ($affichable ? 'inline' : 'attachment') . "; filename*=UTF-8''" . rawurlencode(basename($f)));
    $seul_entete = ($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD';

    if (!$equipage && $type === 'image/jpeg') {
        $octets = jpeg_sans_lieu((string)file_get_contents($f));
        header('Content-Length: ' . strlen($octets));
        if (!$seul_entete) echo $octets;
        exit;
    }

    $modifie = (int)filemtime($f);
    header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $modifie) . ' GMT');
    if (isset($_SERVER['HTTP_IF_MODIFIED_SINCE']) && strtotime($_SERVER['HTTP_IF_MODIFIED_SINCE']) >= $modifie) { status_header(304); exit; }

    // Lecture par morceaux : sans elle, Safari refuse de lire une vidéo.
    $taille = (int)filesize($f);
    [$debut, $fin] = [0, $taille - 1];
    header('Accept-Ranges: bytes');
    if (preg_match('/^bytes=(\d*)-(\d*)$/', (string)($_SERVER['HTTP_RANGE'] ?? ''), $m) && $m[1] . $m[2] !== '') {
        if ($m[1] === '') $debut = max(0, $taille - (int)$m[2]);
        else { $debut = (int)$m[1]; if ($m[2] !== '') $fin = min($fin, (int)$m[2]); }
        if ($debut > $fin) { header("Content-Range: bytes */$taille"); refuser(416); }
        status_header(206);
        header("Content-Range: bytes $debut-$fin/$taille");
    }
    header('Content-Length: ' . ($fin - $debut + 1));
    if ($seul_entete) exit;
    $h = fopen($f, 'rb');
    fseek($h, $debut);
    for ($reste = $fin - $debut + 1; $reste > 0 && !feof($h) && !connection_aborted(); $reste -= strlen($bout)) {
        $bout = (string)fread($h, min(262144, $reste));
        echo $bout;
        flush();
    }
    exit;
}

/** Retire les blocs EXIF et XMP (lieu, appareil) d'un JPEG, sans toucher à l'image. */
function jpeg_sans_lieu(string $o): string
{
    if (!str_starts_with($o, "\xFF\xD8")) return $o;
    $sortie = "\xFF\xD8";
    for ($i = 2, $n = strlen($o); $i + 4 <= $n && $o[$i] === "\xFF";) {
        $marque = ord($o[$i + 1]);
        if ($marque === 0xDA) return $sortie . substr($o, $i);
        if ($marque === 0xFF) { $i++; continue; }
        $long = 2 + unpack('n', $o, $i + 2)[1];
        if ($marque !== 0xE1) $sortie .= substr($o, $i, $long);
        $i += $long;
    }
    return $sortie . substr($o, min($i, strlen($o)));
}

/* ---------- Envoi ---------- */

add_filter('upload_mimes', function (array $t): array {
    unset($t['avif'], $t['avifs']);
    return $t + ['gpx' => 'application/gpx+xml'];
});
add_filter('wp_check_filetype_and_ext', function (array $r, string $f, string $nom): array {
    if (!$r['ext'] && strtolower(pathinfo($nom, PATHINFO_EXTENSION)) === 'gpx' && str_contains((string)file_get_contents($f, false, null, 0, 2000), '<gpx'))
        return ['ext' => 'gpx', 'type' => 'application/gpx+xml', 'proper_filename' => false];
    return $r;
}, 10, 3);

/** Le lieu de tournage d'une vidéo est effacé dès l'envoi, par la page « Écrire », la médiathèque ou l'app WordPress. */
add_filter('wp_handle_upload', 'Carnet\\effacer_lieu');
function effacer_lieu(array $u): array
{
    if (preg_match('/\.(mp4|m4v|mov|m4a)$/i', $u['file'])) {
        if (!Mp4::scrub($u['file'])) $GLOBALS['carnet_trace_gps'][$u['file']] = true;
    } elseif (preg_match('/\.(png|webp)$/i', $u['file']) && preg_match('/eXIf|EXIF|XMP|xmp/', (string)file_get_contents($u['file']))) {
        // GD ne recopie jamais les métadonnées, Imagick si.
        $webp = str_ends_with(strtolower($u['file']), 'webp');
        $image = function_exists('imagecreatefromstring') ? @imagecreatefromstring((string)file_get_contents($u['file'])) : false;
        if ($image) { imagepalettetotruecolor($image); imagealphablending($image, false); imagesavealpha($image, true); }
        if (!$image || !($webp ? imagewebp($image, $u['file'], 88) : imagepng($image, $u['file']))) $GLOBALS['carnet_trace_gps'][$u['file']] = true;
    }
    return $u;
}
add_action('add_attachment', function (int $id): void {
    if (isset($GLOBALS['carnet_trace_gps'][get_attached_file($id)])) update_post_meta($id, '_carnet_trace_gps', 1);
});

/** Vérifie de l'extérieur qu'un fichier déposé sans texte public reste illisible. Null si le site ne peut pas se joindre lui-même. */
function protection_active(): ?bool
{
    $d = wp_upload_dir();
    $nom = 'essai-' . wp_generate_password(12, false) . '.txt';
    if (@file_put_contents("{$d['basedir']}/$nom", 'lisible') === false) return null;
    $r = wp_remote_get("{$d['baseurl']}/$nom", ['timeout' => 8]);
    unlink("{$d['basedir']}/$nom");
    if (is_wp_error($r)) return null;
    return wp_remote_retrieve_response_code($r) === 404 && !str_contains(wp_remote_retrieve_body($r), 'lisible');
}
