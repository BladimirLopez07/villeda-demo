<?php
/**
 * Idempotent setup of the theme's own pages (not WooCommerce's, those are in bin/setup/shop.php):
 * - "Agendar visita" at /agendar-cita/ (Agendar board, template page-agendar-cita, block villeda/agendar-cita).
 * - "Portal de asesores" at /portal/ (Staff boards, template page-portal, block villeda/portal; staff sign-in required, noindex).
 * - "Tiendas" at /tiendas/ (Tiendas board, template page-tiendas, block villeda/tiendas; needs villeda-core's stores).
 *
 *   bin/wp eval-file bin/setup/pages.php
 *
 * Database state (not in git): re-run on a new site.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$pages = array( array( 'Agendar visita', 'agendar-cita' ), array( 'Tiendas', 'tiendas' ), array( 'Portal de asesores', 'portal' ) );
foreach ( $pages as $page ) {
	$existing = get_page_by_path( $page[1], OBJECT, 'page' );
	if ( $existing ) {
		wp_update_post( array( 'ID' => $existing->ID, 'post_title' => $page[0], 'post_status' => 'publish' ) );
		$id = $existing->ID;
	} else {
		$id = wp_insert_post( array( 'post_type' => 'page', 'post_title' => $page[0], 'post_name' => $page[1], 'post_status' => 'publish', 'post_content' => '' ) );
	}
	WP_CLI::log( $page[1] . '=' . $id );
}
