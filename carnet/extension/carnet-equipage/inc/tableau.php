<?php
declare(strict_types=1);
namespace Carnet;

/* Une seule page de réglages : inviter, vérifier la protection, sauvegarder. */
add_action('admin_menu', function (): void {
    add_menu_page("Carnet d'équipage", 'Équipage', 'manage_options', 'carnet', __NAMESPACE__ . '\\tableau', 'dashicons-groups', 3);
});

add_action('admin_post_carnet_inviter', function (): void {
    if (!current_user_can('create_users')) wp_die('Réservé au responsable du site.', '', 403);
    check_admin_referer('carnet_inviter');
    $nom = sanitize_text_field(wp_unslash((string)($_POST['nom'] ?? '')));
    $email = sanitize_email(wp_unslash((string)($_POST['email'] ?? '')));
    wp_safe_redirect(add_query_arg('resultat', inviter($nom, $email), admin_url('admin.php?page=carnet')));
    exit;
});

function inviter(string $nom, string $email): string
{
    if ($nom === '' || !is_email($email)) return 'incomplet';
    if (email_exists($email)) return 'existe';
    // L'identifiant paraît dans certaines adresses du site : il vient du prénom, jamais de l'e-mail.
    $base = sanitize_title($nom) ?: 'equipier';
    for ($login = $base, $i = 2; username_exists($login); $i++) $login = "$base-$i";
    $id = wp_insert_user(['user_login' => $login, 'user_email' => $email, 'display_name' => $nom, 'first_name' => $nom, 'nickname' => $nom, 'user_pass' => wp_generate_password(32), 'role' => 'equipier']);
    if (is_wp_error($id)) return 'echec';
    $site = wp_specialchars_decode(get_bloginfo('name'), ENT_QUOTES);
    return wp_mail($email, "Bienvenue à bord : $site", "Bonjour $nom,\n\nVous pouvez écrire dans « $site ».\n\n1. Ouvrez " . home_url('/ecrire/') . "\n2. Touchez « Se connecter » et donnez cette adresse e-mail : $email\n3. Recopiez le code reçu. Votre téléphone reste ensuite connecté six mois.\n") ? 'invite' : 'sans-mail';
}

function tableau(): void
{
    $messages = [
        'invite' => ['success', 'Compte créé, invitation envoyée.'], 'sans-mail' => ['warning', "Compte créé, mais l'e-mail n'est pas parti. Donnez vous-même l'adresse du site à la personne, puis vérifiez l'envoi des e-mails : sans eux, pas de code de connexion."],
        'existe' => ['error', 'Cette adresse a déjà un compte.'], 'incomplet' => ['error', 'Il faut un prénom et une adresse e-mail complète.'], 'echec' => ['error', "Le compte n'a pas pu être créé."],
    ];
    echo '<div class="wrap"><h1>Équipage</h1>';
    if ($m = $messages[(string)($_GET['resultat'] ?? '')] ?? null) printf('<div class="notice notice-%s"><p>%s</p></div>', $m[0], esc_html($m[1]));

    $actif = protection_active();
    if ($actif === false) echo '<div class="notice notice-error"><p><b>Les fichiers internes ne sont pas protégés.</b> Le serveur ignore le fichier <code>wp-content/uploads/.htaccess</code>. N\'envoyez rien de confidentiel avant correction. Désactiver puis réactiver l\'extension le réécrit ; il faut un hébergement Apache.</p></div>';
    else echo '<p>' . ($actif ? '✓ Protection des fichiers internes vérifiée à l\'instant.' : 'La protection des fichiers n\'a pas pu être vérifiée : le site n\'arrive pas à se joindre lui-même.') . '</p>';

    echo '<h2>Inviter un équipier</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="carnet_inviter">';
    wp_nonce_field('carnet_inviter');
    echo '<p><label>Prénom <input name="nom" required></label> <label>E-mail <input name="email" type="email" required></label> <button class="button button-primary">Inviter</button></p></form><ul>';
    foreach (get_users(['role__in' => ['administrator', 'editor', 'equipier']]) as $u)
        printf('<li><a href="%s">%s</a>, %s</li>', esc_url(get_edit_user_link($u->ID)), esc_html($u->display_name), $u->has_cap('manage_options') ? 'responsable' : 'équipier');
    echo '</ul><p><a href="' . esc_url(admin_url('users.php')) . '">Retirer un compte ou changer son rôle</a></p>';

    echo '<h2>Sauvegarde du site</h2>';
    $d = get_option('updraft_last_backup');
    if (!defined('UPDRAFTPLUS_DIR')) echo '<p><b>Aucune sauvegarde automatique.</b> <a href="' . esc_url(admin_url('plugin-install.php?s=updraftplus&tab=search&type=term')) . '">Installer UpdraftPlus</a>, puis suivre le guide du carnet.</p>';
    else {
        $quand = (int)($d['backup_time'] ?? 0);
        $ok = $quand > time() - 3 * DAY_IN_SECONDS && !empty($d['success']);
        $loin = array_filter((array)get_option('updraft_service', []), fn($s): bool => $s && $s !== 'none');
        echo '<p>' . ($quand ? 'Dernière : ' . esc_html((string)wp_date('j F Y à H:i', $quand)) . ($ok ? '.' : '. <b>Elle est trop ancienne ou a échoué.</b>') : '<b>Aucune sauvegarde faite pour le moment.</b>')
            . ($loin ? '' : ' <b>Aucune copie n\'est envoyée ailleurs</b> : si l\'hébergement est perdu, elle l\'est aussi.')
            . ' <a href="' . esc_url(admin_url('admin.php?page=updraftplus')) . '">Régler, lancer ou restaurer</a></p>';
    }

    global $wpdb;
    echo '<h2>Archive à garder chez soi</h2><p>Un dossier par texte, rangé par date, lisible sans WordPress. Contenu interne compris.</p>';
    $mois = $wpdb->get_col("SELECT DISTINCT DATE_FORMAT(post_date, '%Y-%m') FROM $wpdb->posts WHERE post_type = 'post' AND post_status IN ('publish','private','draft','pending','future') ORDER BY 1 DESC");
    if (!$mois) echo '<p>Aucun texte à archiver.</p>';
    else {
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="carnet_archive">';
        wp_nonce_field('carnet_archive');
        echo '<select name="mois" aria-label="Mois">';
        foreach ($mois as $x) printf('<option value="%s">%s</option>', esc_attr($x), esc_html((string)wp_date('F Y', (int)strtotime("$x-15"))));
        echo '</select> <button class="button">Télécharger</button></form>';
    }
    echo '</div>';
}
