<?php
declare(strict_types=1);
namespace Carnet;

/* Page « Écrire » : un formulaire pour le téléphone. Il fabrique un texte WordPress ordinaire, repris ensuite dans l'éditeur ou l'app. */
const TAILLE_MAX = 2 * GB_IN_BYTES;
const MORCEAU = MB_IN_BYTES;

add_shortcode('carnet_ecrire', function (): string {
    if (!current_user_can('publish_posts'))
        return '<p>Cette page est réservée à l\'équipage.</p><p><a class="wp-element-button" href="' . esc_url(wp_login_url(get_permalink() ?: '')) . '">Se connecter</a></p>';
    wp_enqueue_style('carnet-ecrire', plugins_url('assets/ecrire.css', FICHIER), [], VERSION);
    wp_enqueue_script('carnet-ecrire', plugins_url('assets/ecrire.js', FICHIER), [], VERSION, ['in_footer' => true]);
    wp_add_inline_script('carnet-ecrire', 'window.CARNET=' . wp_json_encode([
        'api' => rest_url('carnet/v1/'), 'jeton' => wp_create_nonce('wp_rest'), 'renouveler' => admin_url('admin-ajax.php?action=rest-nonce'),
        'morceau' => MORCEAU, 'max' => TAILLE_MAX, 'qui' => get_current_user_id(),
    ]) . ';', 'before');
    ob_start();
    ?>
    <form id="carnet-ecrire" class="ce" novalidate>
        <p class="ce-champ"><label for="ce-titre">Titre</label><input id="ce-titre" name="titre" maxlength="200" autocomplete="off"></p>
        <p class="ce-champ"><label for="ce-texte">Texte</label><textarea id="ce-texte" name="texte" rows="7"></textarea>
        <small>Un lien YouTube, Vimeo ou autre, seul sur sa ligne, devient un lecteur.</small></p>

        <div class="ce-boutons">
            <label class="ce-ajout">Photos et vidéos<input type="file" data-fichiers accept="image/*,video/*" multiple></label>
            <button type="button" class="ce-ajout" data-voix aria-pressed="false">Enregistrer ma voix</button>
            <label class="ce-ajout">Son ou document<input type="file" data-fichiers accept="audio/*,.pdf,.gpx,.doc,.docx,.xls,.xlsx,.odt,.ods,.zip" multiple></label>
        </div>
        <ul class="ce-liste" data-liste></ul>

        <fieldset class="ce-qui"><legend>Qui peut lire ?</legend>
            <label><input type="radio" name="visible" value="equipage" checked><span><b>L'équipage</b>Il faut être connecté.</span></label>
            <label><input type="radio" name="visible" value="public"><span><b>Tout le monde</b>Visible sur le site public.</span></label>
        </fieldset>

        <p class="ce-champ" data-si-public hidden><label for="ce-note">Note pour l'équipage</label><textarea id="ce-note" name="note" rows="3"></textarea>
        <small>Elle accompagne le texte, mais le public ne la voit jamais.</small></p>

        <details class="ce-plus"><summary>Lieu, date et rubrique</summary>
            <p class="ce-champ"><label for="ce-lieu">Lieu</label><input id="ce-lieu" name="lieu" maxlength="120" autocomplete="off"></p>
            <p><button type="button" class="ce-ajout" data-position>Ajouter ma position</button> <span data-coords></span><br>
            <small>Les coordonnées ne sont montrées qu'à l'équipage. Le nom du lieu suit le réglage du texte.</small></p>
            <p class="ce-champ"><label for="ce-date">Date du récit, si ce n'est pas maintenant</label><input id="ce-date" name="date" type="datetime-local"></p>
            <p class="ce-champ"><label for="ce-rubrique">Rubrique</label><?php wp_dropdown_categories(['id' => 'ce-rubrique', 'name' => 'rubrique', 'hide_empty' => false, 'hierarchical' => true, 'selected' => (int)get_option('default_category')]); ?></p>
        </details>

        <p class="ce-etat" role="status" data-etat></p>
        <div class="ce-fin">
            <button type="submit" class="ce-publier" data-publier>Publier pour l'équipage</button>
            <button type="button" class="ce-ajout" data-brouillon>Garder en brouillon commun</button>
        </div>
    </form>
    <?php
    $brouillons = get_posts(['post_status' => ['draft', 'pending'], 'numberposts' => 15, 'orderby' => 'modified']);
    if ($brouillons) {
        echo '<h2>Brouillons de l\'équipage</h2><ul class="ce-brouillons">';
        foreach ($brouillons as $b) printf('<li><a href="%s">%s</a> <small>%s, modifié le %s</small></li>', esc_url((string)get_edit_post_link($b)),
            esc_html(get_the_title($b) ?: 'Sans titre'), esc_html(implode(', ', auteurs($b))), esc_html((string)get_the_modified_date('', $b)));
        echo '</ul>';
    }
    return (string)ob_get_clean();
});

add_action('rest_api_init', function (): void {
    $droit = fn(): bool => current_user_can('publish_posts') && current_user_can('upload_files');
    register_rest_route('carnet/v1', '/morceau', ['methods' => 'POST', 'callback' => __NAMESPACE__ . '\\recevoir_morceau', 'permission_callback' => $droit]);
    register_rest_route('carnet/v1', '/texte', ['methods' => 'POST', 'callback' => __NAMESPACE__ . '\\recevoir_texte', 'permission_callback' => $droit]);
});

function dossier_envois(): string { $d = wp_upload_dir()['basedir'] . '/carnet-envois'; wp_mkdir_p($d); return $d; }
function erreur(string $m, int $code = 400): \WP_Error { return new \WP_Error('carnet', $m, ['status' => $code]); }

/** Reçoit un fichier par morceaux. Répond { recu } tant qu'il en manque, puis { id, … }. Un morceau renvoyé deux fois ne compte qu'une fois. */
function recevoir_morceau(\WP_REST_Request $r)
{
    $cle = (string)$r['cle'];
    $nom = sanitize_file_name((string)$r['nom']);
    [$debut, $total] = [(int)$r['debut'], (int)$r['total']];
    if (!preg_match('/^[a-f0-9-]{36}$/', $cle)) return erreur('Envoi mal formé.');
    if ($total < 1 || $total > TAILLE_MAX) return erreur('Ce fichier est vide ou dépasse 2 Go.', 413);
    if (!wp_check_filetype($nom)['ext']) return erreur("Ce type de fichier n'est pas accepté.", 415);

    $marque = 'carnet_envoi_' . md5(get_current_user_id() . $cle);
    $chemin = dossier_envois() . '/' . get_current_user_id() . "-$cle.part";
    if ($id = (int)get_transient($marque)) return fiche($id);
    $f = fopen($chemin, 'c+b');
    if (!$f || !flock($f, LOCK_EX)) return erreur('Écriture impossible sur le serveur.', 500);
    if ($id = (int)get_transient($marque)) { fclose($f); @unlink($chemin); return fiche($id); }
    $la = (int)fstat($f)['size'];
    $octets = $r->get_body();
    if ($debut === $la && $octets !== '') {
        if ($la + strlen($octets) > $total) { fclose($f); return erreur('Envoi mal formé.'); }
        fseek($f, $la);
        if (fwrite($f, $octets) !== strlen($octets) || !fflush($f)) { ftruncate($f, $la); fclose($f); return erreur("Il n'y a plus de place sur le serveur.", 507); }
        $la += strlen($octets);
    }
    if ($la < $total) { fclose($f); return ['recu' => $la]; }

    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';
    set_time_limit(300);
    // Le fichier est déjà sur le serveur : wp_handle_sideload le contrôle, puis le range.
    $envoi = ['name' => $nom, 'tmp_name' => $chemin, 'size' => $total, 'error' => 0, 'type' => ''];
    $u = wp_handle_sideload($envoi, ['test_form' => false]);
    if (isset($u['error'])) { fclose($f); @unlink($chemin); return erreur("Fichier refusé : {$u['error']}", 415); }
    $id = wp_insert_attachment(['post_mime_type' => $u['type'], 'post_title' => pathinfo($nom, PATHINFO_FILENAME), 'post_status' => 'inherit'], $u['file'], 0, true);
    if (is_wp_error($id)) { fclose($f); return $id; }
    set_transient($marque, $id, DAY_IN_SECONDS);
    fclose($f);
    @unlink($chemin);
    wp_update_attachment_metadata($id, wp_generate_attachment_metadata($id, $u['file']));
    return fiche($id);
}

function fiche(int $id): array
{
    return ['id' => $id, 'url' => wp_get_attachment_url($id), 'trace_gps' => (bool)get_post_meta($id, '_carnet_trace_gps', true)];
}

/** @param array{id: int, sorte: string, legende: string} $m */
function bloc_fichier(array $m): string
{
    [$id, $url] = [$m['id'], esc_url((string)wp_get_attachment_url($m['id']))];
    $leg = $m['legende'] === '' ? '' : '<figcaption class="wp-element-caption">' . esc_html($m['legende']) . '</figcaption>';
    switch ($m['sorte']) {
        case 'image':
            $src = esc_url((string)(wp_get_attachment_image_url($id, 'large') ?: $url));
            return "<!-- wp:image {\"id\":$id,\"sizeSlug\":\"large\",\"linkDestination\":\"none\"} -->\n<figure class=\"wp-block-image size-large\"><img src=\"$src\" alt=\"" . esc_attr($m['legende']) . "\" class=\"wp-image-$id\"/>$leg</figure>\n<!-- /wp:image -->";
        case 'audio':
            return "<!-- wp:audio {\"id\":$id} -->\n<figure class=\"wp-block-audio\"><audio controls src=\"$url\"></audio>$leg</figure>\n<!-- /wp:audio -->";
        case 'video':
            return "<!-- wp:video {\"id\":$id} -->\n<figure class=\"wp-block-video\"><video controls src=\"$url\"></video>$leg</figure>\n<!-- /wp:video -->";
    }
    $nom = esc_html($m['legende'] ?: wp_basename((string)get_attached_file($id)));
    return "<!-- wp:file {\"id\":$id,\"href\":\"$url\"} -->\n<div class=\"wp-block-file\"><a href=\"$url\">$nom</a><a href=\"$url\" class=\"wp-block-file__button wp-element-button\" download>Télécharger</a></div>\n<!-- /wp:file -->";
}

function blocs_texte(string $t): string
{
    $sortie = [];
    foreach (preg_split('/\n\s*\n/', trim(str_replace("\r", '', $t))) ?: [] as $p) {
        $lignes = [];
        $poser = function () use (&$lignes, &$sortie): void {
            if ($lignes) $sortie[] = "<!-- wp:paragraph -->\n<p>" . implode("<br>\n", array_map('esc_html', $lignes)) . "</p>\n<!-- /wp:paragraph -->";
            $lignes = [];
        };
        foreach (explode("\n", $p) as $l) {
            $l = trim($l);
            if (preg_match('@^https://\S+$@', $l) && ($u = esc_url_raw($l))) {
                $poser();
                $sortie[] = '<!-- wp:embed ' . serialize_block_attributes(['url' => $u]) . " -->\n<figure class=\"wp-block-embed\"><div class=\"wp-block-embed__wrapper\">\n" . esc_html($u) . "\n</div></figure>\n<!-- /wp:embed -->";
            } elseif ($l !== '') $lignes[] = $l;
        }
        $poser();
    }
    return implode("\n\n", $sortie);
}

/** Plusieurs photos de suite deviennent une galerie. */
function blocs_fichiers(array $ms): string
{
    $sortie = [];
    $photos = array_map(__NAMESPACE__ . '\\bloc_fichier', array_filter($ms, fn(array $m): bool => $m['sorte'] === 'image'));
    if (count($photos) > 1) $sortie[] = "<!-- wp:gallery {\"linkTo\":\"none\"} -->\n<figure class=\"wp-block-gallery has-nested-images columns-default is-cropped\">" . implode("\n\n", $photos) . "</figure>\n<!-- /wp:gallery -->";
    else array_push($sortie, ...$photos);
    foreach ($ms as $m) if ($m['sorte'] !== 'image') $sortie[] = bloc_fichier($m);
    return implode("\n\n", $sortie);
}

function recevoir_texte(\WP_REST_Request $r)
{
    $cle = (string)$r['cle'];
    if (!preg_match('/^[a-f0-9-]{36}$/', $cle)) return erreur('Envoi mal formé.');
    // Une réponse perdue en route fait renvoyer le même texte : il ne doit paraître qu'une fois.
    if (!add_option("carnet_texte_$cle", '0', '', false)) {
        $deja = (int)get_option("carnet_texte_$cle");
        return $deja ? resultat($deja) : erreur('Ce texte est déjà en cours d\'envoi. Réessayez dans un instant.', 409);
    }
    $id = creer_texte($r);
    if (is_wp_error($id)) { delete_option("carnet_texte_$cle"); return $id; }
    update_option("carnet_texte_$cle", (string)$id, false);
    return resultat($id);
}

function resultat(int $id): array
{
    $etat = get_post_status($id);
    return ['id' => $id, 'etat' => $etat, 'lien' => $etat === 'draft' ? get_edit_post_link($id, 'raw') : get_permalink($id), 'modifier' => get_edit_post_link($id, 'raw')];
}

function creer_texte(\WP_REST_Request $r)
{
    $public = $r['visible'] === 'public';
    $lire = fn(string $c): string => trim((string)($r[$c] ?? ''));
    [$ouverts, $internes] = [[], []];
    foreach ((array)($r['fichiers'] ?? []) as $m) {
        $id = (int)($m['id'] ?? 0);
        if (get_post_type($id) !== 'attachment' || !current_user_can('edit_post', $id)) return erreur("Un fichier n'a pas été retrouvé. Retirez-le et ajoutez-le de nouveau.");
        $mime = (string)get_post_mime_type($id);
        $sorte = strtok($mime, '/');
        // Une voix enregistrée sur le téléphone arrive dans une enveloppe vidéo.
        if (($m['sorte'] ?? '') === 'voix' && $sorte === 'video') $sorte = 'audio';
        $m2 = ['id' => $id, 'sorte' => $sorte, 'legende' => sanitize_text_field((string)($m['legende'] ?? ''))];
        if ($public && (!empty($m['interne']) || get_post_meta($id, '_carnet_trace_gps', true))) $internes[] = $m2; else $ouverts[] = $m2;
    }
    $corps = array_filter([blocs_texte($lire('texte')), blocs_fichiers($ouverts)]);
    $reserve = implode("\n\n", array_filter([$public ? blocs_texte($lire('note')) : '', blocs_fichiers($internes)]));
    if ($reserve !== '') $corps[] = '<!-- wp:' . BLOC_INTERNE . " -->\n$reserve\n<!-- /wp:" . BLOC_INTERNE . ' -->';
    if (!$corps && $lire('titre') === '') return erreur("Écrivez quelques mots ou ajoutez un fichier avant d'envoyer.");

    $p = [
        'post_title' => sanitize_text_field($lire('titre')) ?: 'Le ' . wp_date('j F Y'),
        'post_content' => implode("\n\n", $corps),
        'post_status' => $r['brouillon'] ? 'draft' : ($public ? 'publish' : 'private'),
        'post_category' => term_exists((int)$r['rubrique'], 'category') ? [(int)$r['rubrique']] : [],
    ];
    // Une date à venir mettrait le texte en attente ; à l'autre bout du monde, l'horloge du téléphone peut être en avance.
    if (preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d$/', $lire('date'))) {
        $d = str_replace('T', ' ', $lire('date')) . ':00';
        if ($d < current_time('mysql')) $p['post_date'] = $d;
    }
    $id = wp_insert_post(wp_slash($p), true);
    if (is_wp_error($id)) return $id;
    if ($r['brouillon'] && !$public) update_post_meta($id, '_carnet_reserve', 1);
    if ($lire('lieu') !== '') update_post_meta($id, '_carnet_lieu', wp_slash(sanitize_text_field($lire('lieu'))));
    if (is_numeric($r['lat']) && is_numeric($r['lon']) && abs((float)$r['lat']) <= 90 && abs((float)$r['lon']) <= 180)
        update_post_meta($id, '_carnet_position', sprintf('%.5F,%.5F', $r['lat'], $r['lon']));
    foreach ($ouverts as $m) if ($m['sorte'] === 'image') { set_post_thumbnail($id, $m['id']); break; }
    return $id;
}

/*
 * L'éditeur propose « Public » par défaut. Un brouillon commencé pour l'équipage lui reste donc réservé à sa première
 * publication ; le rendre public ensuite est un choix volontaire, que plus rien ne corrige.
 */
add_filter('wp_insert_post_data', function (array $d, array $p): array {
    $id = (int)($p['ID'] ?? 0);
    if ($id && in_array($d['post_status'], ['publish', 'future', 'private'], true) && get_post_meta($id, '_carnet_reserve', true)) {
        delete_post_meta($id, '_carnet_reserve');
        $d['post_status'] = 'private';
    }
    return $d;
}, 10, 2);

/* Une fois par jour : envois abandonnés depuis une semaine, et marques des textes déjà reçus. */
add_action('carnet_menage', function (): void {
    global $wpdb;
    foreach (glob(dossier_envois() . '/*.part') ?: [] as $f) if (filemtime($f) < time() - WEEK_IN_SECONDS) unlink($f);
    foreach ($wpdb->get_results("SELECT option_name, option_value FROM $wpdb->options WHERE option_name LIKE 'carnet\\_texte\\_%'") as $o)
        if (!$o->option_value || get_post_time('U', true, (int)$o->option_value) < time() - WEEK_IN_SECONDS) delete_option($o->option_name);
});
