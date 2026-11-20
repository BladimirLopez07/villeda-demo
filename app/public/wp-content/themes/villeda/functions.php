<?php
/**
 * Villeda theme functions.
 *
 * @package villeda
 */

add_action(
	'after_setup_theme',
	function () {
		add_theme_support( 'editor-styles' );
	}
);

add_action( 'wp_enqueue_scripts', 'villeda_enqueue_assets' );

/**
 * Enqueue the base stylesheet.
 */
function villeda_enqueue_assets() {
	wp_enqueue_style(
		'villeda-base',
		get_theme_file_uri( 'assets/css/base.css' ),
		array(),
		wp_get_theme()->get( 'Version' )
	);
}
