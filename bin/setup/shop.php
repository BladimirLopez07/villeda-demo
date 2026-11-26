<?php
/**
 * Idempotent WooCommerce storefront setup for step 3 (run after bin/setup/woocommerce.php):
 * - the WooCommerce pages get the theme's Spanish URLs: shop /relojes/, cart /carrito/, checkout /finalizar-compra/,
 *   account /mi-cuenta/ (the header and footer link to them since step 1);
 * - product URLs use /producto/<slug>/;
 * - the catalog's style categories (Catalogo board "Categoría" filter) under Relojes, with the six sample watches
 *   assigned the board's category by SKU. Gender stays on the Hombre/Mujer categories from woocommerce.php.
 *
 *   bin/wp eval-file bin/setup/shop.php
 *
 * Database state (not in git): re-run on a new site.
 */

if ( ! defined( 'ABSPATH' ) || ! function_exists( 'wc_get_product' ) ) {
	WP_CLI::error( 'WooCommerce must be active (run bin/setup/woocommerce.php first).' );
}

// ---- Pages ----------------------------------------------------------------------------------------
$pages = array(
	'woocommerce_shop_page_id'      => array( 'Relojes', 'relojes' ),
	'woocommerce_cart_page_id'      => array( 'Carrito', 'carrito' ),
	'woocommerce_checkout_page_id'  => array( 'Finalizar compra', 'finalizar-compra' ),
	'woocommerce_myaccount_page_id' => array( 'Mi cuenta', 'mi-cuenta' ),
);
$out = array();
foreach ( $pages as $option => $page ) {
	$id = (int) get_option( $option );
	if ( ! $id || ! get_post( $id ) ) {
		WP_CLI::error( "$option has no page: run WooCommerce's page setup (wp wc tool run install_pages --user=1)." );
	}
	wp_update_post( array( 'ID' => $id, 'post_title' => $page[0], 'post_name' => $page[1], 'post_status' => 'publish' ) );
	$out[] = $page[1] . '=' . $id;
}

// ---- After "Agregar al carrito" go to the cart (the product template has no notices area) ----------------------
update_option( 'woocommerce_cart_redirect_after_add', 'yes' );

// ---- Product URLs ---------------------------------------------------------------------------------
$permalinks                 = (array) get_option( 'woocommerce_permalinks', array() );
$permalinks['product_base'] = '/producto';
update_option( 'woocommerce_permalinks', $permalinks );

// ---- Style categories (Catalogo board "Categoría"), slugs as in the step-1 header links ------------
$relojes = get_term_by( 'slug', 'relojes', 'product_cat' );
if ( ! $relojes ) {
	WP_CLI::error( 'Category relojes missing: run bin/setup/woocommerce.php first.' );
}
$styles = array(
	'clasicos'           => 'Clásicos',
	'automaticos'        => 'Automáticos',
	'moda'               => 'Moda',
	'cronografos'        => 'Cronógrafos',
	'deportivos-y-buceo' => 'Deportivos',
	'minimalistas'       => 'Minimalistas',
);
$ids = array();
foreach ( $styles as $slug => $name ) {
	$t = get_term_by( 'slug', $slug, 'product_cat' );
	if ( ! $t ) {
		$r = wp_insert_term( $name, 'product_cat', array( 'slug' => $slug, 'parent' => $relojes->term_id ) );
		if ( is_wp_error( $r ) ) {
			WP_CLI::error( "product_cat/$slug: " . $r->get_error_message() );
		}
		$ids[ $slug ] = (int) $r['term_id'];
	} else {
		$ids[ $slug ] = (int) $t->term_id;
	}
}
// The board's category per sample SKU (design/Catalogo.dc.html data). Automáticos keeps its Home-tab membership.
$by_sku = array(
	'2239-PC5-00509'     => 'clasicos',
	'L3.781.4.96.6'      => 'deportivos-y-buceo',
	'T116.617.36.051.00' => 'cronografos',
	'0607320'            => 'clasicos',
	'SKW6851'            => 'minimalistas',
	'FS5380'             => 'cronografos',
);
foreach ( $by_sku as $sku => $slug ) {
	$pid = wc_get_product_id_by_sku( $sku );
	if ( ! $pid ) {
		WP_CLI::error( "Product $sku missing: run bin/setup/woocommerce.php first." );
	}
	$p    = wc_get_product( $pid );
	$cats = array_diff( $p->get_category_ids(), array_diff( array_values( $ids ), array( $ids['automaticos'] ) ) );
	$cats[] = $ids[ $slug ];
	$p->set_category_ids( array_values( array_unique( $cats ) ) );
	$p->save();
}

flush_rewrite_rules( false );
WP_CLI::success( 'Pages ' . implode( ', ', $out ) . '; product base /producto/; ' . count( $ids ) . ' style categories; ' . count( $by_sku ) . ' products categorised.' );
