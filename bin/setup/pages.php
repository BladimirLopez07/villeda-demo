<?php
/**
 * Idempotent setup of the theme's own pages (not WooCommerce's, those are in bin/setup/shop.php):
 * - "Agendar visita" at /agendar-cita/ (Agendar board, template page-agendar-cita, block villeda/agendar-cita).
 * - "Portal de asesores" at /portal/ (Staff boards, template page-portal, block villeda/portal; staff sign-in required, noindex).
 * - "Tiendas" at /tiendas/ (Tiendas board, template page-tiendas, block villeda/tiendas; needs villeda-core's stores).
 * - "Boda y compromiso" at /boda-y-compromiso/ (Boda board, template page-boda-y-compromiso, block villeda/boda-y-compromiso; its form posts a lead).
 * - "Regalos" at /regalos/ (Regalos board, template page-regalos, block villeda/regalos).
 * - "Nuestra historia" at /nuestra-historia/ (Historia board, template page-nuestra-historia, block villeda/historia).
 * - "Servicios" at /servicios/ (Servicios board, template page-servicios, block villeda/servicios).
 * - "Preguntas frecuentes y contacto" at /preguntas-frecuentes/ (FAQ board, template page-preguntas-frecuentes, block villeda/faq) and
 *   "Contacto" at /contacto/ (the same template and block; the page opens at the contact section).
 * - "Joyería" at /joyeria/ (Joyería board, template page-joyeria, block villeda/joyeria) and its child pages /joyeria/oro/,
 *   /joyeria/plata/ and /joyeria/diamantes/ (the same template; the block opens with that material selected).
 * - The brand archive /marca/<marca>/ (Marca board, template taxonomy-pa_marca, block villeda/marca): turns on the archive of the
 *   WooCommerce attribute "Marca" (pa_marca), which is private by default, and flushes the rewrite rules.
 *
 *   bin/wp eval-file bin/setup/pages.php
 *
 * Database state (not in git): re-run on a new site.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$pages = array( array( 'Agendar visita', 'agendar-cita' ), array( 'Tiendas', 'tiendas' ), array( 'Joyería', 'joyeria' ), array( 'Boda y compromiso', 'boda-y-compromiso' ), array( 'Regalos', 'regalos' ), array( 'Nuestra historia', 'nuestra-historia' ), array( 'Servicios', 'servicios' ), array( 'Preguntas frecuentes y contacto', 'preguntas-frecuentes' ), array( 'Portal de asesores', 'portal' ) );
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

// /contacto/: its own page from the same block as /preguntas-frecuentes/ (a slug has no template of its own, so it is set).
$existing = get_page_by_path( 'contacto', OBJECT, 'page' );
$id       = $existing ? $existing->ID : wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'Contacto', 'post_name' => 'contacto', 'post_status' => 'publish', 'post_content' => '' ) );
if ( $existing ) {
	wp_update_post( array( 'ID' => $id, 'post_title' => 'Contacto', 'post_status' => 'publish' ) );
}
update_post_meta( $id, '_wp_page_template', 'page-preguntas-frecuentes' );
WP_CLI::log( 'contacto=' . $id );

// Children of /joyeria/: they use the parent's template (a child's slug has no template of its own).
$parent = get_page_by_path( 'joyeria', OBJECT, 'page' );
foreach ( array( array( 'Joyería de oro', 'oro' ), array( 'Joyería de plata', 'plata' ), array( 'Joyería de diamantes', 'diamantes' ) ) as $page ) {
	$existing = get_page_by_path( 'joyeria/' . $page[1], OBJECT, 'page' );
	$args     = array( 'post_title' => $page[0], 'post_status' => 'publish', 'post_parent' => $parent->ID );
	$id       = $existing ? $existing->ID : wp_insert_post( array_merge( $args, array( 'post_type' => 'page', 'post_name' => $page[1], 'post_content' => '' ) ) );
	if ( $existing ) {
		wp_update_post( array_merge( $args, array( 'ID' => $id ) ) );
	}
	update_post_meta( $id, '_wp_page_template', 'page-joyeria' );
	WP_CLI::log( 'joyeria/' . $page[1] . '=' . $id );
}

// /marca/<marca>/: the "Marca" attribute's archive on (WooCommerce's own switch; its rewrite slug is "marca"), then the rules.
$attr_id = function_exists( 'wc_attribute_taxonomy_id_by_name' ) ? wc_attribute_taxonomy_id_by_name( 'marca' ) : 0;
if ( $attr_id ) {
	// WooCommerce's own (unused, empty) "Brands" taxonomy takes the translated slug "marca" in Spanish and would shadow ours: move its base.
	update_option( 'woocommerce_brand_permalink', 'brand' );
	$res = wc_update_attribute( $attr_id, array( 'name' => 'Marca', 'slug' => 'marca', 'type' => 'select', 'order_by' => 'menu_order', 'has_archives' => true ) );
	if ( is_wp_error( $res ) ) {
		WP_CLI::error( $res->get_error_message() );
	}
	delete_transient( 'wc_attribute_taxonomies' );
	WP_CLI::log( 'marca archive=on' );
	// The taxonomies of this process were registered before these settings: register them again, then write the rules.
	if ( class_exists( 'WC_Brands' ) && taxonomy_exists( 'product_brand' ) ) {
		unregister_taxonomy( 'product_brand' );
		WC_Brands::init_taxonomy();
	}
	unregister_taxonomy( 'pa_marca' );
	WC_Post_Types::register_taxonomies();
	flush_rewrite_rules( false );
	delete_option( 'woocommerce_queue_flush_rewrite_rules' ); // wc_update_attribute() queued a flush for the next request: done here.
}
