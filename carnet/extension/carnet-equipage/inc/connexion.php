<?php
declare(strict_types=1);
namespace Carnet;

/*
 * Connexion par code envoyé par e-mail : rien à retenir. Le mot de passe de WordPress reste possible.
 * Le code a 8 chiffres, vaut une heure, sert une fois et supporte cinq essais.
 */
const CODE_DUREE = HOUR_IN_SECONDS;
const CODE_ESSAIS = 5;

add_filter('auth_cookie_expiration', fn(int $d, int $u, bool $garder): int => $garder ? 180 * DAY_IN_SECONDS : $d, 10, 3);

/** Compte un passage et dit si la limite est dépassée. */
function trop(string $quoi, int $max, int $duree): bool
{
    $cle = 'carnet_' . md5($quoi);
    [$n, $fin] = get_transient($cle) ?: [0, time() + $duree];
    set_transient($cle, [$n + 1, $fin], max(1, $fin - time()));
    return $n >= $max;
}
function meme_site(): bool
{
    $o = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    return $o === '' || wp_parse_url($o, PHP_URL_HOST) === wp_parse_url(site_url(), PHP_URL_HOST);
}
function ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? ''); }

/* Mots de passe : dix erreurs en un quart d'heure ferment la porte à cette adresse IP, app et XML-RPC compris. */
add_action('wp_login_failed', function (): void { trop('refus' . ip(), 10, 15 * MINUTE_IN_SECONDS); });
add_filter('authenticate', function ($u, string $nom) {
    $t = get_transient('carnet_' . md5('refus' . ip()));
    return $nom !== '' && $t && $t[0] >= 10 ? new \WP_Error('carnet_attente', "Trop d'essais. Réessayez dans un quart d'heure, ou demandez un code.") : $u;
}, 100, 2);

/* Même réponse que le nom existe ou non. */
add_filter('wp_login_errors', function (\WP_Error $e): \WP_Error {
    if (!array_intersect($e->get_error_codes(), ['invalid_username', 'invalid_email', 'incorrect_password'])) return $e;
    return new \WP_Error('carnet_refus', 'Adresse ou mot de passe incorrect. Le plus simple : demandez un code.');
});

function envoyer_code(string $email): void
{
    $u = get_user_by('email', $email);
    if (!$u || trop("code$u->ID", 5, HOUR_IN_SECONDS)) return;
    $code = str_pad((string)random_int(0, 99_999_999), 8, '0', STR_PAD_LEFT);
    update_user_meta($u->ID, '_carnet_code', wp_hash_password($code) . '|' . (time() + CODE_DUREE));
    update_user_meta($u->ID, '_carnet_essais', '0');
    $lien = add_query_arg(['action' => 'carnet_code', 'email' => rawurlencode($email), 'code' => $code], wp_login_url());
    $site = wp_specialchars_decode(get_bloginfo('name'), ENT_QUOTES);
    wp_mail($email, "$code : votre code pour $site", "Bonjour {$u->display_name},\n\nVotre code : $code\n\nOu ouvrez ce lien, puis touchez « Entrer » :\n$lien\n\nIl vaut une heure et sert une seule fois. Si vous n'avez rien demandé, ignorez ce message.\n");
}

function verifier_code(string $email, string $code): ?\WP_User
{
    global $wpdb;
    $u = get_user_by('email', $email);
    if (!$u) return null;
    [$empreinte, $fin] = explode('|', (string)get_user_meta($u->ID, '_carnet_code', true)) + ['', '0'];
    if ($empreinte === '' || time() > (int)$fin) return null;
    // L'essai est compté en base avant d'être comparé : des demandes simultanées ne passent pas à travers.
    $compte = $wpdb->query($wpdb->prepare("UPDATE $wpdb->usermeta SET meta_value = meta_value + 1 WHERE user_id = %d AND meta_key = '_carnet_essais' AND meta_value + 0 < %d", $u->ID, CODE_ESSAIS));
    wp_cache_delete($u->ID, 'user_meta');
    if (!$compte || !wp_check_password($code, $empreinte)) return null;
    return delete_user_meta($u->ID, '_carnet_code') ? $u : null;
}

add_action('login_form_carnet_code', function (): void {
    $email = sanitize_email(wp_unslash((string)($_REQUEST['email'] ?? '')));
    $erreur = new \WP_Error();
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        // Un autre site ne doit pas pouvoir connecter quelqu'un à un compte qui n'est pas le sien.
        if (!meme_site()) $erreur->add('origine', 'Demande refusée : elle ne vient pas de ce site.');
        elseif (trop('demande' . ip(), 40, HOUR_IN_SECONDS)) $erreur->add('attente', 'Trop de demandes. Réessayez dans une heure.');
        elseif (isset($_POST['code'])) {
            $u = verifier_code($email, (string)preg_replace('/\D/', '', (string)$_POST['code']));
            if ($u) {
                wp_set_auth_cookie($u->ID, true, is_ssl());
                do_action('wp_login', $u->user_login, $u);
                wp_safe_redirect(home_url('/ecrire/'));
                exit;
            }
            $erreur->add('code', 'Code incorrect ou expiré. Vérifiez-le, ou demandez-en un autre.');
        } elseif (is_email($email)) envoyer_code($email);
        else $erreur->add('email', 'Cette adresse e-mail ne semble pas complète.');
    }
    if ($email === '' || $erreur->get_error_code() === 'email') { login_header('Connexion', '', $erreur); echo formulaire_email(); login_footer(); exit; }
    $code = preg_replace('/\D/', '', (string)($_REQUEST['code'] ?? ''));
    login_header('Votre code', $erreur->has_errors() ? '' : '<p class="message">Si cette adresse est celle d\'un équipier, un code vient de partir. Regardez aussi dans les indésirables.</p>', $erreur);
    ?>
    <form method="post" action="<?= esc_url(add_query_arg('action', 'carnet_code', wp_login_url())) ?>">
        <input type="hidden" name="email" value="<?= esc_attr($email) ?>">
        <p><label for="code">Code à 8 chiffres reçu par e-mail</label>
        <input id="code" name="code" class="input" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required autofocus value="<?= esc_attr($code) ?>"></p>
        <p class="submit"><button class="button button-primary button-large">Entrer</button></p>
    </form>
    <p id="nav"><a href="<?= esc_url(wp_login_url()) ?>">Demander un autre code</a></p>
    <?php
    login_footer();
    exit;
});

function formulaire_email(): string
{
    return '<form method="post" class="carnet-email" action="' . esc_url(add_query_arg('action', 'carnet_code', wp_login_url())) . '">'
        . '<p><label for="carnet-email">Votre adresse e-mail</label><input id="carnet-email" class="input" type="email" name="email" autocomplete="email" required></p>'
        . '<p class="submit"><button class="button button-primary button-large">Recevoir un code</button></p></form>';
}

add_filter('login_message', fn(string $m): string => ($_REQUEST['action'] ?? 'login') === 'login' && !isset($_REQUEST['interim-login'])
    ? $m . formulaire_email() . '<p class="carnet-ou">ou avec un mot de passe</p>' : $m);
add_filter('login_headerurl', fn(): string => home_url('/'));
add_filter('login_headertext', fn(): string => get_bloginfo('name'));
add_action('login_enqueue_scripts', function (): void {
    wp_enqueue_style('carnet-connexion', plugins_url('assets/connexion.css', FICHIER), [], VERSION);
});
add_filter('login_redirect', fn(string $vers, string $demande): string => $demande === '' || $demande === admin_url() ? home_url('/ecrire/') : $vers, 10, 2);
