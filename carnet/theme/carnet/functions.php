<?php
declare(strict_types=1);

defined('ABSPATH') || exit;

// Un thème de blocs ne charge pas seul sa feuille de style.
add_action('after_setup_theme', fn() => add_editor_style('style.css'));
add_action('wp_enqueue_scripts', fn() => wp_enqueue_style('carnet', get_stylesheet_uri(), [], wp_get_theme()->get('Version')));
