<?php
declare(strict_types=1);
namespace Carnet;

/*
 * Archive lisible sans WordPress : un dossier par texte, rangé par date, avec sa page et ses fichiers d'origine.
 * Elle complète la sauvegarde du site, elle ne sert pas à le restaurer.
 */
add_action('admin_post_carnet_archive', function (): void {
    if (!current_user_can('manage_options')) wp_die('Réservé au responsable du site.', '', 403);
    check_admin_referer('carnet_archive');
    $mois = (string)($_POST['mois'] ?? '');
    if (!preg_match('/^\d{4}-\d\d$/', $mois)) wp_die('Mois inconnu.', '', 400);
    set_time_limit(0);
    $f = creer_archive($mois);
    while (ob_get_level()) ob_end_clean();
    nocache_headers();
    header('Content-Type: application/zip');
    header("Content-Disposition: attachment; filename=\"carnet-$mois.zip\"");
    header('Content-Length: ' . filesize($f));
    readfile($f);
    unlink($f);
    exit;
});

function creer_archive(string $mois): string
{
    require_once ABSPATH . 'wp-admin/includes/file.php';
    [$an, $m] = array_map('intval', explode('-', $mois));
    $f = wp_tempnam("carnet-$mois");
    $zip = new \ZipArchive();
    if ($zip->open($f, \ZipArchive::OVERWRITE) !== true) wp_die("L'archive n'a pas pu être créée.");
    $textes = get_posts(['numberposts' => -1, 'post_status' => ['publish', 'private', 'draft', 'pending', 'future'], 'date_query' => [['year' => $an, 'month' => $m]], 'order' => 'ASC']);
    $noms = ['publish' => 'public', 'private' => 'équipage'];
    $sommaire = '';
    foreach ($textes as $p) {
        $etat = $noms[$p->post_status] ?? 'brouillon';
        $titre = trim((string)preg_replace('/[^\p{L}\p{N} \'’-]+/u', ' ', $p->post_title)) ?: 'Sans titre';
        $dossier = "$mois/" . substr($p->post_date, 0, 10) . ' - ' . mb_substr($titre, 0, 60) . " ($etat, $p->ID)";
        $corps = apply_filters('the_content', $p->post_content);
        $cites = fichiers_cites($p->post_content);
        $liste = '';
        foreach (array_unique([...$cites['publics'], ...$cites['internes'], (int)get_post_thumbnail_id($p)]) as $id) {
            $chemin = $id ? (wp_get_original_image_path($id) ?: get_attached_file($id)) : '';
            if (!$chemin || !is_file($chemin)) continue;
            $nom = "$id-" . basename($chemin);
            $zip->addFile($chemin, "$dossier/$nom");
            $zip->setCompressionName("$dossier/$nom", \ZipArchive::CM_STORE);
            $liste .= '<li><a href="' . esc_attr(rawurlencode($nom)) . '">' . esc_html($nom) . '</a></li>';
            // La page montre les copies de l'archive, pas celles du site.
            $base = preg_quote(preg_replace('/(-scaled|-rotated)?\.\w+$/', '', (string)wp_get_attachment_url($id)), '@');
            $corps = preg_replace("@$base(?:-scaled|-rotated)?(?:-\d+x\d+)?\.\w+@u", rawurlencode($nom), $corps);
        }
        $corps = preg_replace('/ (srcset|sizes)="[^"]*"/', '', $corps);
        $mots = '';
        foreach (get_comments(['post_id' => $p->ID, 'status' => 'approve', 'order' => 'ASC']) as $c)
            $mots .= '<li><b>' . esc_html($c->comment_author) . '</b> : ' . esc_html($c->comment_content) . '</li>';
        $infos = array_filter([mysql2date('j F Y, H:i', $p->post_date), implode(', ', auteurs($p)), (string)get_post_meta($p->ID, '_carnet_lieu', true), (string)get_post_meta($p->ID, '_carnet_position', true), $etat]);
        $zip->addFromString("$dossier/texte.html", '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' . esc_html($p->post_title)
            . '</title><style>body{font:18px/1.5 sans-serif;max-width:42rem;margin:2rem auto;padding:0 1rem}img,video{max-width:100%;height:auto}</style><h1>' . esc_html($p->post_title)
            . '</h1><p>' . esc_html(implode(' · ', $infos)) . "</p>$corps" . ($liste ? "<h2>Fichiers</h2><ul>$liste</ul>" : '') . ($mots ? "<h2>Commentaires</h2><ul>$mots</ul>" : ''));
        $sommaire .= implode(' | ', $infos) . " | $p->post_title\n";
    }
    $zip->addFromString("$mois/sommaire.txt", $sommaire ?: "Aucun texte ce mois-ci.\n");
    if (!$zip->close()) wp_die("L'archive n'a pas pu être écrite : il manque sans doute de la place sur le serveur.");
    return $f;
}
