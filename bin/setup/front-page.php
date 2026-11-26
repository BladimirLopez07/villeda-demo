<?php
/**
 * Idempotent: sets the site name ("Joyerías Villeda") and creates or updates the page "Inicio" (slug `inicio`) with the canonical Home block list
 * (bin/setup/home-blocks.php) and makes it the static front page.
 *
 *   bin/wp eval-file bin/setup/front-page.php
 *
 * Database state (not in git): re-run on a new site. Matches by slug, so re-running creates no duplicate.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$content = implode( "\n\n", include __DIR__ . '/home-blocks.php' );
$page    = get_page_by_path( 'inicio', OBJECT, 'page' );

$args = array(
	'post_type'    => 'page',
	'post_status'  => 'publish',
	'post_title'   => 'Inicio',
	'post_name'    => 'inicio',
	'post_content' => wp_slash( $content ),
);
if ( $page ) {
	$args['ID'] = $page->ID;
	$id         = wp_update_post( $args, true );
	$verb       = 'updated';
} else {
	$id   = wp_insert_post( $args, true );
	$verb = 'created';
}
if ( is_wp_error( $id ) ) {
	WP_CLI::error( $id->get_error_message() );
}

update_option( 'show_on_front', 'page' );
update_option( 'blogname', 'Joyerías Villeda' ); // the board's site name, used in the document title (flag 24).
update_option( 'date_format', 'j \\d\\e F \\d\\e Y' ); // Spanish dates ("26 de noviembre de 2026") in WooCommerce's order views.
update_option( 'page_on_front', $id );
WP_CLI::success( "Page 'Inicio' $verb (ID $id); show_on_front=page, page_on_front=$id, " . count( include __DIR__ . '/home-blocks.php' ) . ' block(s).' );
