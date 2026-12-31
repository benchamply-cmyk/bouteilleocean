<?php
/**
 * Plugin Name: Carnet d'équipage
 * Description: Un carnet de bord écrit à plusieurs : connexion par code, page « Écrire » pour le téléphone, contenus publics ou réservés à l'équipage, fichiers protégés, archives lisibles.
 * Version: 0.1.0
 * Requires at least: 6.6
 * Requires PHP: 8.1
 * License: GPL-2.0-or-later
 * Text Domain: carnet-equipage
 */
declare(strict_types=1);
namespace Carnet;

defined('ABSPATH') || exit;

const VERSION = '0.1.0';
const FICHIER = __FILE__;
const BLOC_INTERNE = 'carnet/equipage';

/** Vrai pour toute personne qui a le droit de lire le contenu interne. */
function est_equipage(): bool { return current_user_can('read_private_posts'); }

foreach (['roles', 'visibilite', 'mp4', 'medias', 'connexion', 'ecrire', 'affichage', 'archive', 'tableau', 'installation'] as $f) require __DIR__ . "/inc/$f.php";

register_activation_hook(__FILE__, __NAMESPACE__ . '\\installer');
register_deactivation_hook(__FILE__, __NAMESPACE__ . '\\desactiver');
