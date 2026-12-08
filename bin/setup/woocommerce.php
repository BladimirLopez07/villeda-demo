<?php
/**
 * Idempotent WooCommerce setup and sample catalog for Joyerías Villeda (Local only).
 *
 *   bin/wp eval-file bin/setup/woocommerce.php
 *
 * Assumes WooCommerce is installed and active (`bin/wp plugin install woocommerce --activate`).
 * Settings, taxonomies and the 6 board watches are database state (not in git): re-run on a new site.
 * Product data is parsed from the Home board (design/Main.dc.html, renderVals()) so it is not copied.
 * Re-running creates nothing new: products match by SKU, terms by slug, attachments by seed-file meta.
 */

if ( ! defined( 'ABSPATH' ) || ! function_exists( 'wc_get_product' ) ) {
	WP_CLI::error( 'WooCommerce must be active. Run: bin/wp plugin install woocommerce --activate' );
}
require_once ABSPATH . 'wp-admin/includes/image.php';
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';

$root  = dirname( __DIR__, 2 );
$board = file_get_contents( $root . '/design/Main.dc.html' );

// ---- Board data ---------------------------------------------------------------------------------
preg_match( '/const P = \{(.*?)\n    \};/s', $board, $m );
$products = array();
preg_match_all( "/(p\d): \{(.*?)\},?\n/s", $m[1] . "\n", $rows, PREG_SET_ORDER );
foreach ( $rows as $r ) {
	$field = function ( $f ) use ( $r ) {
		preg_match( "/$f: '((?:[^'\\\\]|\\\\.)*)'/", $r[2], $x );
		return stripslashes( $x[1] );
	};
	preg_match( '/badges: \[B\.(\w+)\]/', $r[2], $b );
	$products[ $r[1] ] = array(
		'brand' => $field( 'brand' ),
		'title' => $field( 'title' ),
		'sku'   => $field( 'ref' ),
		'price' => str_replace( ',', '', $field( 'price' ) ),
		'alt'   => $field( 'alt' ),
		'badge' => 'store' === $b[1] ? 'instore' : $b[1],
	);
}
preg_match( '/const sets = \{(.*?)\};/s', $board, $m );
preg_match_all( "/(\w+): \[([^\]]*)\]/", $m[1], $sets, PREG_SET_ORDER );
$set = array();
foreach ( $sets as $s ) {
	preg_match_all( '/p\d/', $s[2], $ids );
	$set[ $s[1] ] = $ids[0];
}
if ( 6 !== count( $products ) || 4 !== count( $set ) ) {
	WP_CLI::error( 'Could not parse the Home board (products/sets).' );
}
$menu_order = array( 'p1' => 1, 'p3' => 2, 'p2' => 3, 'p6' => 4, 'p4' => 5, 'p5' => 6 ); // Hombre tab order, then the rest.
$low_stock  = array( 'p3' ); // The board's "Últimas piezas" badge.
$brands     = array( 'Raymond Weil', 'Longines', 'Tissot', 'Movado', 'Skagen', 'Ferragamo', 'Versace', 'Fossil', 'Guess' );

// ---- Settings -----------------------------------------------------------------------------------
$options = array(
	'woocommerce_default_country'          => 'GT',
	'woocommerce_currency'                 => 'GTQ',
	'woocommerce_currency_pos'             => 'left_space',
	'woocommerce_price_thousand_sep'       => ',',
	'woocommerce_price_decimal_sep'        => '.',
	'woocommerce_price_num_decimals'       => '2',
	'woocommerce_notify_low_stock_amount'  => '2',
	// Skip the onboarding wizard, tracking and marketplace nags; no "Coming soon" store mode on /.
	'woocommerce_onboarding_profile'       => array( 'skipped' => true ),
	'woocommerce_task_list_hidden'         => 'yes',
	'woocommerce_allow_tracking'           => 'no',
	'woocommerce_show_marketplace_suggestions' => 'no',
	'woocommerce_coming_soon'              => 'no',
	'woocommerce_store_pages_only'         => 'no',
);
foreach ( $options as $k => $v ) {
	update_option( $k, $v );
}

// ---- Taxonomies ---------------------------------------------------------------------------------
// has_archives is true: WooCommerce then serves /marca/<slug>/ (rewrite slug "marca": the permalinks'
// attribute base is empty) and the theme's templates/taxonomy-pa_marca.html renders it (block villeda/marca).
$attr_args = array( 'name' => 'Marca', 'slug' => 'marca', 'type' => 'select', 'order_by' => 'menu_order', 'has_archives' => true );
$attr_id   = wc_attribute_taxonomy_id_by_name( 'marca' );
$res       = $attr_id ? wc_update_attribute( $attr_id, $attr_args ) : wc_create_attribute( $attr_args );
if ( is_wp_error( $res ) ) {
	WP_CLI::error( $res->get_error_message() );
}
delete_transient( 'wc_attribute_taxonomies' );
if ( ! taxonomy_exists( 'pa_marca' ) ) {
	register_taxonomy( 'pa_marca', array( 'product' ), array( 'hierarchical' => false, 'public' => true, 'rewrite' => array( 'slug' => 'marca' ) ) );
}
$ensure_term = function ( $name, $tax, $parent = 0, $slug = '' ) {
	$slug = $slug ? $slug : sanitize_title( $name );
	$t    = get_term_by( 'slug', $slug, $tax );
	if ( $t ) {
		return (int) $t->term_id;
	}
	$r = wp_insert_term( $name, $tax, array( 'slug' => $slug, 'parent' => $parent ) );
	if ( is_wp_error( $r ) ) {
		WP_CLI::error( "$tax/$slug: " . $r->get_error_message() );
	}
	return (int) $r['term_id'];
};
$brand_ids = array();
foreach ( $brands as $b ) {
	$brand_ids[ $b ] = $ensure_term( $b, 'pa_marca' );
}
$cat_relojes = $ensure_term( 'Relojes', 'product_cat' );
$cat_ids     = array( 'relojes' => $cat_relojes );
foreach ( array( 'hombre' => 'Hombre', 'mujer' => 'Mujer', 'automaticos' => 'Automáticos' ) as $slug => $name ) {
	$cat_ids[ $slug ] = $ensure_term( $name, 'product_cat', $cat_relojes, $slug );
}
$tag_ids = array( 'novedades' => $ensure_term( 'Novedades', 'product_tag' ) );

flush_rewrite_rules( false );

// ---- Products -----------------------------------------------------------------------------------
$import_image = function ( $key, $alt, $parent ) use ( $root ) {
	$files = glob( "$root/bin/setup/img/$key-*.png" );
	if ( ! $files ) {
		WP_CLI::error( "No PNG for $key in bin/setup/img (run node bin/setup/render-images.mjs)." );
	}
	$name     = basename( $files[0] );
	$existing = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'any', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_villeda_seed_file', 'meta_value' => $name ) );
	if ( $existing ) {
		$id = (int) $existing[0];
	} else {
		$tmp = wp_tempnam( $name );
		copy( $files[0], $tmp );
		$id = media_handle_sideload( array( 'name' => $name, 'tmp_name' => $tmp ), $parent, null, array( 'post_title' => pathinfo( $name, PATHINFO_FILENAME ) ) );
		if ( is_wp_error( $id ) ) {
			WP_CLI::error( $id->get_error_message() );
		}
		update_post_meta( $id, '_villeda_seed_file', $name );
	}
	update_post_meta( $id, '_wp_attachment_image_alt', $alt );
	return $id;
};

$summary = array();
foreach ( $products as $key => $p ) {
	$id      = wc_get_product_id_by_sku( $p['sku'] );
	$product = $id ? wc_get_product( $id ) : new WC_Product_Simple();
	$product->set_name( $p['title'] );
	$product->set_sku( $p['sku'] );
	$product->set_status( 'publish' );
	$product->set_catalog_visibility( 'visible' );
	$product->set_regular_price( $p['price'] );
	$product->set_price( $p['price'] );
	$product->set_menu_order( $menu_order[ $key ] );
	$product->set_category_ids( array_values( array_map( function ( $c ) use ( $cat_ids ) {
		return $cat_ids[ $c ];
	}, array_merge( array( 'relojes' ), array_values( array_filter( array( 'hombre', 'mujer', 'automaticos' ), function ( $c ) use ( $set, $key ) {
		return in_array( $key, $set[ $c ], true );
	} ) ) ) ) ) );
	$product->set_tag_ids( in_array( $key, $set['novedades'], true ) ? array( $tag_ids['novedades'] ) : array() );
	$attr = new WC_Product_Attribute();
	$attr->set_id( wc_attribute_taxonomy_id_by_name( 'marca' ) );
	$attr->set_name( 'pa_marca' );
	$attr->set_options( array( $brand_ids[ $p['brand'] ] ) );
	$attr->set_visible( true );
	$attr->set_variation( false );
	$product->set_attributes( array( $attr ) );
	if ( in_array( $key, $low_stock, true ) ) {
		$product->set_manage_stock( true );
		$product->set_stock_quantity( 2 ); // At or below woocommerce_notify_low_stock_amount (2): WooCommerce's own low-stock state.
		$product->set_low_stock_amount( 2 );
	} else {
		$product->set_manage_stock( false );
	}
	$product->set_stock_status( 'instock' );
	$product->save();
	$pid = $product->get_id();
	update_post_meta( $pid, '_villeda_badge', $p['badge'] ); // Placeholder: step 3 replaces it with real rules.
	$att = $import_image( $key, $p['alt'], $pid );
	set_post_thumbnail( $pid, $att );
	$summary[] = sprintf( '%-4s sku=%-20s product=%d attachment=%d', $key, $p['sku'], $pid, $att );
}

WP_CLI::log( 'WooCommerce ' . WC()->version . ' | GT / GTQ | ' . count( $brands ) . ' brands | categories: ' . implode( ', ', array_keys( $cat_ids ) ) . ' | tag: novedades' );
foreach ( $summary as $line ) {
	WP_CLI::log( $line );
}
WP_CLI::success( count( $summary ) . ' products, ' . wp_count_posts( 'attachment' )->inherit . ' attachments in the library' );
