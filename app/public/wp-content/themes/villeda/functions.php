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

add_action( 'init', 'villeda_enqueue_block_styles' );

/**
 * Attach per-block stylesheets (assets/css/blocks/<slug>.css) to their blocks.
 * WordPress loads each one only on pages that render the block.
 */
function villeda_enqueue_block_styles() {
	$styles = array(
		'villeda/header' => array( 'header', 'mega-menu' ),
		'villeda/footer' => array( 'footer' ),
	);
	foreach ( $styles as $block_name => $slugs ) {
		foreach ( $slugs as $slug ) {
			wp_enqueue_block_style(
				$block_name,
				array(
					'handle' => 'villeda-block-' . $slug,
					'src'    => get_theme_file_uri( "assets/css/blocks/{$slug}.css" ),
					'path'   => get_theme_file_path( "assets/css/blocks/{$slug}.css" ),
					'ver'    => wp_get_theme()->get( 'Version' ),
				)
			);
		}
	}
}
