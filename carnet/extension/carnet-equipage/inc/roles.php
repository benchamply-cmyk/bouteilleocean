<?php
declare(strict_types=1);
namespace Carnet;

/** L'équipier écrit, publie, et complète les textes des autres. Il ne supprime que les siens et ne touche pas aux réglages. */
function creer_role(): void
{
    remove_role('equipier');
    add_role('equipier', 'Équipier', array_fill_keys([
        'read', 'upload_files', 'publish_posts', 'read_private_posts',
        'edit_posts', 'edit_others_posts', 'edit_published_posts', 'edit_private_posts',
        'delete_posts', 'delete_published_posts',
    ], true));
}

/** Garde la trace de ceux qui ont complété un texte, pour les citer sous le titre. */
add_action('post_updated', function (int $id, \WP_Post $apres, \WP_Post $avant): void {
    $qui = get_current_user_id();
    if (!$qui || $apres->post_type !== 'post' || (int)$apres->post_author === $qui) return;
    if ($apres->post_content === $avant->post_content && $apres->post_title === $avant->post_title) return;
    if (!in_array((string)$qui, get_post_meta($id, '_carnet_coauteur'), true)) add_post_meta($id, '_carnet_coauteur', (string)$qui);
}, 10, 3);

/** @return string[] Prénoms, l'auteur d'abord. */
function auteurs(\WP_Post $p): array
{
    $ids = array_unique(array_map('intval', [$p->post_author, ...get_post_meta($p->ID, '_carnet_coauteur')]));
    return array_values(array_filter(array_map(fn(int $u): string => (string)(get_userdata($u)->display_name ?? ''), $ids)));
}
