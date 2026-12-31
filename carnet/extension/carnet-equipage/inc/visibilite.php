<?php
declare(strict_types=1);
namespace Carnet;

/*
 * Un texte est public (statut « publish ») ou réservé à l'équipage (statut « private » de WordPress, que le cœur
 * écarte déjà des listes, flux, recherches et plans de site). Dans un texte public, le bloc « Équipage seulement »
 * retire un passage de la page avant qu'elle quitte le serveur.
 */
add_action('init', function (): void {
    wp_register_script('carnet-bloc', plugins_url('assets/bloc.js', FICHIER), ['wp-blocks', 'wp-element', 'wp-block-editor'], VERSION, true);
    register_block_type(BLOC_INTERNE, [
        'api_version' => 3,
        'title' => 'Équipage seulement',
        'category' => 'text',
        'editor_script_handles' => ['carnet-bloc'],
        'render_callback' => fn(array $a, string $contenu): string => est_equipage()
            ? '<div class="carnet-interne"><p class="carnet-badge">Équipage seulement</p>' . $contenu . '</div>' : '',
    ]);
});

add_filter('private_title_format', fn(): string => '%s');

/** Sans cela, chercher un mot d'un passage interne ferait ressortir le texte public qui le contient. */
add_filter('posts_search', function (string $sql, \WP_Query $q): string {
    global $wpdb;
    if ($sql === '' || est_equipage()) return $sql;
    return $sql . $wpdb->prepare(" AND ({$wpdb->posts}.post_content NOT LIKE %s OR {$wpdb->posts}.post_title LIKE %s) ",
        '%<!-- wp:' . BLOC_INTERNE . '%', '%' . $wpdb->esc_like((string)$q->get('s')) . '%');
}, 10, 2);

/** La liste des fichiers et celle des comptes ne se lisent pas de l'extérieur. */
add_filter('rest_request_before_callbacks', function ($reponse, array $h, \WP_REST_Request $r) {
    if (!est_equipage() && preg_match('@^/wp/v2/(media|users)(/|$)@i', $r->get_route()))
        return new \WP_Error('carnet_interdit', "Réservé à l'équipage.", ['status' => 401]);
    return $reponse;
}, 10, 3);
add_filter('wp_sitemaps_add_provider', fn($p, string $nom) => $nom === 'users' ? false : $p, 10, 2);
add_action('template_redirect', function (): void {
    if (is_author() && !est_equipage()) { global $wp_query; $wp_query->set_404(); status_header(404); }
}, 0);

/** L'app WordPress a besoin de XML-RPC ; les rétroliens, eux, ne servent qu'aux abus. */
add_filter('xmlrpc_methods', fn(array $m): array => array_diff_key($m, ['pingback.ping' => 1, 'pingback.extensions.getPingbacks' => 1]));
add_filter('wp_headers', function (array $h): array { unset($h['X-Pingback']); return $h; });
