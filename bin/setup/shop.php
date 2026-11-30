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

// ---- Shipping (HANDOFF §2): one zone, Guatemala; delivery in the city (free, 24–48 h), to the departments (the
// carrier's rate, Q40–Q60, is paid on delivery: Q0 on the order) and store pickup ---------------------------------
update_option( 'woocommerce_ship_to_destination', 'billing_only' );
update_option( 'woocommerce_ship_to_countries', 'specific' );
update_option( 'woocommerce_specific_ship_to_countries', array( 'GT' ) );
$zone = null;
foreach ( WC_Shipping_Zones::get_zones() as $z ) {
	if ( 'Guatemala' === $z['zone_name'] ) {
		$zone = new WC_Shipping_Zone( $z['id'] );
	}
}
if ( ! $zone ) {
	$zone = new WC_Shipping_Zone();
	$zone->set_zone_name( 'Guatemala' );
	$zone->add_location( 'GT', 'country' );
	$zone->save();
}
$want = array(
	'free_shipping' => array( 'title' => 'Envío a domicilio · Ciudad de Guatemala' ),
	'flat_rate'     => array( 'title' => 'Envío a departamentos', 'cost' => '0', 'tax_status' => 'none' ),
	'local_pickup'  => array( 'title' => 'Recoger en tienda', 'cost' => '0' ),
);
$have = array();
foreach ( $zone->get_shipping_methods() as $m ) {
	$have[ $m->id ] = $m;
}
foreach ( $want as $type => $settings ) {
	$iid = isset( $have[ $type ] ) ? $have[ $type ]->instance_id : $zone->add_shipping_method( $type );
	$opt = 'woocommerce_' . $type . '_' . $iid . '_settings';
	update_option( $opt, array_merge( (array) get_option( $opt, array() ), $settings ) );
}
WC_Cache_Helper::get_transient_version( 'shipping', true );

// ---- Payments (HANDOFF §2): Visa link (theme gateway), bank transfer, cash deposit; no cash on delivery -----------
update_option( 'woocommerce_bacs_settings', array_merge( (array) get_option( 'woocommerce_bacs_settings', array() ), array( 'enabled' => 'yes', 'title' => 'Transferencia bancaria', 'description' => 'Te compartimos los datos de la cuenta al confirmar' ) ) );
update_option( 'woocommerce_cheque_settings', array_merge( (array) get_option( 'woocommerce_cheque_settings', array() ), array( 'enabled' => 'yes', 'title' => 'Depósito en efectivo', 'description' => 'En agencia bancaria; envía la boleta por WhatsApp' ) ) );
update_option( 'woocommerce_cod_settings', array_merge( (array) get_option( 'woocommerce_cod_settings', array() ), array( 'enabled' => 'no' ) ) );
update_option( 'woocommerce_villeda_visa_link_settings', array_merge( (array) get_option( 'woocommerce_villeda_visa_link_settings', array() ), array( 'enabled' => 'yes' ) ) );
update_option( 'woocommerce_gateway_order', array( 'villeda_visa_link' => 0, 'bacs' => 1, 'cheque' => 2, 'cod' => 3 ) );

// ---- Accounts: registration on /mi-cuenta/ with the client's own password; the account endpoints need fresh rules --
update_option( 'woocommerce_enable_myaccount_registration', 'yes' );
update_option( 'woocommerce_registration_generate_password', 'no' );
update_option( 'woocommerce_registration_generate_username', 'yes' );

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
