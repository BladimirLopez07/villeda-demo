<?php
/**
 * SAMPLE DATA. NOT REAL PRODUCTS. DO NOT RUN ON PRODUCTION (Local only; the script refuses other hosts).
 *
 * Seeds the showcase pieces and the per-store availability used to exercise and test the booking form and its product
 * search (steps 4-5). Run after bin/setup/woocommerce.php and bin/setup/stores.php; idempotent and seeded:
 *
 *   node bin/setup/render-images.mjs --sample     (once: renders the PNGs in bin/setup/img/sample-*.png)
 *   bin/wp eval-file bin/setup/sample-showcase.php
 *
 * - A1: 6 jewelry pieces (category joyeria > oro | plata | diamantes, SKU J-...) and 6 wedding pieces (category
 *   boda-y-compromiso, SKU B-...). HANDOFF §2: showcase only: no price, not purchasable, `_vl_buy_online` false, catalog
 *   visibility `search` (search only: not in the shop or /relojes/, found by the booking search). Each has a featured image rendered from the
 *   board's jewelry SVGs. Re-running updates them by SKU; nothing is duplicated.
 * - A2: `_vl_store_availability` (store slug => stock|ask|order; a store that is absent = the product is not there) for the
 *   6 sample watches and the 12 pieces. Fixed seed, so re-running gives the same map. Every product is at 2 or more stores
 *   and every store has 1 or more watches.
 *
 * Every piece carries the post meta `_vl_sample_data` = 1 so it is easy to find and delete.
 */

if ( ! defined( 'ABSPATH' ) || ! function_exists( 'wc_get_product' ) ) {
	WP_CLI::error( 'WooCommerce must be active (run bin/setup/woocommerce.php first).' );
}
$host = (string) wp_parse_url( home_url(), PHP_URL_HOST );
if ( 'localhost' !== $host && '127.0.0.1' !== $host && ! preg_match( '/\.(test|local|localhost)$/', $host ) ) {
	WP_CLI::error( "SAMPLE DATA: refusing to run on '$host'. This script is for a local site only, never production." );
}
require_once ABSPATH . 'wp-admin/includes/image.php';
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';

const VL_SAMPLE_SEED = 20261130;

$root = dirname( __DIR__, 2 );

// ---- Categories ---------------------------------------------------------------------------------------
$ensure_term = function ( $name, $slug, $parent = 0 ) {
	$t = get_term_by( 'slug', $slug, 'product_cat' );
	if ( $t ) {
		return (int) $t->term_id;
	}
	$r = wp_insert_term( $name, 'product_cat', array( 'slug' => $slug, 'parent' => $parent ) );
	if ( is_wp_error( $r ) ) {
		WP_CLI::error( "product_cat/$slug: " . $r->get_error_message() );
	}
	return (int) $r['term_id'];
};
$cat_joyeria = $ensure_term( 'Joyería', 'joyeria' );
$cats        = array(
	'oro'               => $ensure_term( 'Oro', 'oro', $cat_joyeria ),
	'plata'             => $ensure_term( 'Plata', 'plata', $cat_joyeria ),
	'diamantes'         => $ensure_term( 'Diamantes', 'diamantes', $cat_joyeria ),
	'boda-y-compromiso' => $ensure_term( 'Boda y compromiso', 'boda-y-compromiso' ),
);

// ---- The 12 sample pieces (name, SKU, category, board SVG, image alt) ------------------------------------
$pieces = array(
	array( 'J-ORO-001', 'Cadena de oro 18k con dije', 'oro', 'chain-gold-pendant', 'Cadena de oro con dije' ),
	array( 'J-ORO-002', 'Set de cadena y anillo en oro amarillo', 'oro', 'chain-ring-gold-set', 'Cadena y anillo de oro amarillo' ),
	array( 'J-PLA-001', 'Aretes colgantes de plata 925', 'plata', 'earrings-silver-drop', 'Aretes colgantes de plata' ),
	array( 'J-PLA-002', 'Aretes largos de plata con brillantes', 'plata', 'earrings-silver-drop', 'Aretes largos de plata' ),
	array( 'J-DIA-001', 'Collar con dije de diamante', 'diamantes', 'pendant-diamond-necklace', 'Collar con dije de diamante' ),
	array( 'J-DIA-002', 'Dije de diamante en oro blanco', 'diamantes', 'pendant-diamond-necklace', 'Dije de diamante en oro blanco' ),
	array( 'B-COM-001', 'Anillo de compromiso solitario de diamante', 'boda-y-compromiso', 'ring-diamond-solitaire', 'Anillo de compromiso solitario' ),
	array( 'B-COM-002', 'Anillo de compromiso con banda de diamantes', 'boda-y-compromiso', 'ring-diamond-with-band-dark', 'Anillo de compromiso con banda' ),
	array( 'B-COM-003', 'Solitario clásico en oro blanco', 'boda-y-compromiso', 'ring-diamond-solitaire', 'Solitario clásico en oro blanco' ),
	array( 'B-ARO-001', 'Argollas de matrimonio en oro amarillo', 'boda-y-compromiso', 'ring-wedding-bands-gold', 'Argollas de matrimonio en oro' ),
	array( 'B-ARO-002', 'Argollas de matrimonio clásicas', 'boda-y-compromiso', 'ring-wedding-bands-gold', 'Argollas de matrimonio clásicas' ),
	array( 'B-ARO-003', 'Argollas de matrimonio con diamante', 'boda-y-compromiso', 'ring-diamond-with-band-dark', 'Argollas de matrimonio con diamante' ),
);

$import_image = function ( $svg, $alt, $parent ) use ( $root ) {
	$file = "$root/bin/setup/img/sample-$svg.png";
	if ( ! file_exists( $file ) ) {
		WP_CLI::error( "Missing $file (run node bin/setup/render-images.mjs --sample)." );
	}
	$name     = basename( $file );
	$existing = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'any', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_villeda_seed_file', 'meta_value' => $name ) );
	if ( $existing ) {
		$id = (int) $existing[0];
	} else {
		$tmp = wp_tempnam( $name );
		copy( $file, $tmp );
		$id = media_handle_sideload( array( 'name' => $name, 'tmp_name' => $tmp ), $parent, null, array( 'post_title' => pathinfo( $name, PATHINFO_FILENAME ) ) );
		if ( is_wp_error( $id ) ) {
			WP_CLI::error( $id->get_error_message() );
		}
		update_post_meta( $id, '_villeda_seed_file', $name );
	}
	update_post_meta( $id, '_wp_attachment_image_alt', $alt );
	return $id;
};

$piece_ids = array();
foreach ( $pieces as $i => $p ) {
	list( $sku, $name, $cat, $svg, $alt ) = $p;
	$id      = wc_get_product_id_by_sku( $sku );
	$product = $id ? wc_get_product( $id ) : new WC_Product_Simple();
	$product->set_name( $name );
	$product->set_sku( $sku );
	$product->set_status( 'publish' );
	$product->set_catalog_visibility( 'search' ); // Showcase only: search only, so not in the shop or /relojes/; found by the booking search.
	$product->set_regular_price( '' );            // No price.
	$product->set_price( '' );
	$product->set_manage_stock( false );
	$product->set_menu_order( 100 + $i );
	$product->set_category_ids( array( $cats[ $cat ] ) );
	$product->set_short_description( 'Pieza de muestra (datos de prueba). Consulta con un asesor.' );
	$product->save();
	$pid = $product->get_id();
	update_post_meta( $pid, '_vl_buy_online', false );
	update_post_meta( $pid, '_vl_sample_data', 1 );
	set_post_thumbnail( $pid, $import_image( $svg, $alt, $pid ) );
	$piece_ids[ $sku ] = $pid;
}

// ---- Availability: seeded, so the same map every run ------------------------------------------------------
$seed  = VL_SAMPLE_SEED;
$rand  = function ( $n ) use ( &$seed ) { // Small LCG: the same on every PHP version.
	$seed = ( $seed * 1103515245 + 12345 ) % 2147483648;
	return (int) ( ( $seed >> 8 ) % $n );
};
$slugs = array();
foreach ( get_posts( array( 'post_type' => 'vl_store', 'post_status' => 'publish', 'numberposts' => -1 ) ) as $s ) {
	$slugs[] = $s->post_name;
}
sort( $slugs );
$n = count( $slugs );
if ( $n < 2 ) {
	WP_CLI::error( 'Seed the stores first (bin/setup/stores.php).' );
}
$states  = array( 'stock', 'stock', 'stock', 'stock', 'stock', 'ask', 'ask', 'ask', 'order', 'order' ); // 50 / 30 / 20 %.
$watches = array();
foreach ( get_posts( array( 'post_type' => 'product', 'post_status' => 'publish', 'numberposts' => -1, 'tax_query' => array( array( 'taxonomy' => 'product_cat', 'field' => 'slug', 'terms' => 'relojes' ) ) ) ) as $w ) {
	$sku = (string) wc_get_product( $w->ID )->get_sku();
	$watches[ $sku ] = $w->ID;
}
ksort( $watches );
$all   = array_merge( array_values( $watches ), array_values( $piece_ids ) );
$count = array();
foreach ( $all as $k => $pid ) {
	// Two guaranteed stores (watches walk the store list two by two, so every store gets a watch), then 30 % extras.
	$pick = array( ( 2 * $k ) % $n, ( 2 * $k + 1 ) % $n );
	for ( $j = 0; $j < $n; $j++ ) {
		if ( ! in_array( $j, $pick, true ) && $rand( 100 ) < 30 ) {
			$pick[] = $j;
		}
	}
	sort( $pick );
	$map = array();
	foreach ( $pick as $j ) {
		$map[ $slugs[ $j ] ] = $states[ $rand( count( $states ) ) ];
	}
	update_post_meta( $pid, '_vl_store_availability', $map );
	$count[] = count( $map );
}

WP_CLI::success( sprintf( '%d sample pieces (search only, no price) and availability for %d products (%d-%d stores each). SAMPLE DATA.', count( $piece_ids ), count( $all ), min( $count ), max( $count ) ) );
