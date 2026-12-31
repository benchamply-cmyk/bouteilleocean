<?php
declare(strict_types=1);
namespace Carnet;

/** Rejouable : réactiver l'extension remet les règles en place sans toucher aux textes. */
function installer(): void
{
    creer_role();
    if (!proteger_dossier()) wp_die("Le dossier wp-content/uploads n'est pas inscriptible : les fichiers internes ne seraient pas protégés.");
    if (!wp_next_scheduled('carnet_menage')) wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', 'carnet_menage');
    if (get_option('carnet_installe')) return;

    foreach ([
        'users_can_register' => 0, 'show_avatars' => 0, 'default_pingback_flag' => 0, 'default_ping_status' => 'closed',
        'comment_registration' => 1, 'comment_moderation' => 0, 'comment_previously_approved' => 0, 'permalink_structure' => '/%year%/%monthnum%/%postname%/',
    ] as $cle => $v) update_option($cle, $v);
    wp_update_term((int)get_option('default_category'), 'category', ['name' => 'Journal de bord', 'slug' => 'journal']);
    foreach (['Escales', 'Vie à bord', 'Technique'] as $c) if (!term_exists($c, 'category')) wp_insert_term($c, 'category');
    if (!get_page_by_path('ecrire')) wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Écrire', 'post_name' => 'ecrire', 'comment_status' => 'closed',
        'post_content' => "<!-- wp:shortcode -->\n[carnet_ecrire]\n<!-- /wp:shortcode -->"]);
    $GLOBALS['wp_rewrite']->init();
    require_once ABSPATH . 'wp-admin/includes/misc.php';
    require_once ABSPATH . 'wp-admin/includes/file.php';
    flush_rewrite_rules();
    update_option('carnet_installe', VERSION);
}

/**
 * Sans l'extension, WordPress imprimerait les passages internes tels quels : les textes qui en contiennent repassent
 * « Équipage ». Les règles du dossier restent : les fichiers sont alors refusés à tous, pas ouverts à tous.
 */
function desactiver(): void
{
    global $wpdb;
    wp_clear_scheduled_hook('carnet_menage');
    foreach ($wpdb->get_col($wpdb->prepare("SELECT ID FROM $wpdb->posts WHERE post_status = 'publish' AND post_content LIKE %s", '%<!-- wp:' . BLOC_INTERNE . '%')) as $id)
        wp_update_post(['ID' => (int)$id, 'post_status' => 'private']);
}

add_filter('wp_robots', fn(array $r): array => is_page('ecrire') ? ['noindex' => true] + $r : $r);
