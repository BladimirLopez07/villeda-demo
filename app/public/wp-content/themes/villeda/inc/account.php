<?php
/**
 * My Account (Cuenta board, blocks/mi-cuenta): the menu as on the board (Panel, Pedidos, Mis citas, Lista de deseos,
 * Direcciones, Detalles de la cuenta, Cerrar sesión), the two new endpoints (mis-citas, lista-de-deseos), order status
 * labels/badges in Spanish, and GET /wp-json/villeda/v1/tarjetas?ids=… (product cards for the wishlist, which lives in
 * the browser's localStorage).
 *
 * @package villeda
 */

const VILLEDA_ACCOUNT_ENDPOINTS = array( 'mis-citas' => 'mis-citas', 'lista-de-deseos' => 'lista-de-deseos' );

add_filter( 'woocommerce_get_query_vars', fn( $vars ) => array_merge( $vars, VILLEDA_ACCOUNT_ENDPOINTS ) );
add_action(
	'init',
	function () {
		foreach ( VILLEDA_ACCOUNT_ENDPOINTS as $ep ) {
			add_rewrite_endpoint( $ep, EP_ROOT | EP_PAGES );
		}
	}
);

add_filter(
	'woocommerce_account_menu_items',
	function () {
		return array(
			'dashboard'       => 'Panel',
			'orders'          => 'Pedidos',
			'mis-citas'       => 'Mis citas',
			'lista-de-deseos' => 'Lista de deseos',
			'edit-address'    => 'Direcciones',
			'edit-account'    => 'Detalles de la cuenta',
			'customer-logout' => 'Cerrar sesión',
		);
	},
	20
);

/**
 * Board badge (class, label) for an order status.
 *
 * @param string $status Status without "wc-".
 * @return array{0: string, 1: string}
 */
function villeda_order_badge( $status ) {
	$map = array(
		'pending'    => array( 'vl-badge vl-badge--low', 'Pendiente de pago' ),
		'on-hold'    => array( 'vl-badge vl-badge--low', 'Pendiente de pago' ),
		'processing' => array( 'vl-badge vl-badge--low', 'En preparación' ),
		'completed'  => array( 'vl-badge vl-badge--stock', 'Entregado' ),
		'cancelled'  => array( 'vl-badge vl-badge--soldout', 'Cancelado' ),
		'refunded'   => array( 'vl-badge vl-badge--soldout', 'Reembolsado' ),
		'failed'     => array( 'vl-badge vl-badge--soldout', 'Pago fallido' ),
	);
	return $map[ $status ] ?? array( 'vl-badge', wc_get_order_status_name( $status ) );
}

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'villeda/v1',
			'/tarjetas',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'args'                => array( 'ids' => array( 'type' => 'string', 'required' => true ) ),
				'callback'            => function ( WP_REST_Request $req ) {
					$ids = array_slice( array_values( array_unique( array_filter( array_map( 'absint', explode( ',', (string) $req['ids'] ) ) ) ) ), 0, 48 );
					$out = '';
					foreach ( $ids as $id ) {
						$p = wc_get_product( $id );
						if ( $p && 'publish' === $p->get_status() ) {
							ob_start();
							villeda_product_card( $p );
							$out .= ob_get_clean();
						}
					}
					return array( 'html' => $out, 'count' => substr_count( $out, 'vl-product-card product' ) );
				},
			)
		);
	}
);

/**
 * Give WooCommerce's own account forms and tables (view-order, addresses, account details, lost password; their
 * templates are not on a board) the design's classes, so base.css / mi-cuenta.css style them without copying rules:
 * inputs and textareas → vl-input, selects → vl-select, labels → vl-label (not checkbox labels), form rows → vl-field,
 * buttons → vl-btn, "Editar" links → vl-link, tables → vl-table, fieldsets → vl-fieldset. Spacing: assets/css/wc-account.css.
 *
 * @param string $html WooCommerce's account content.
 * @return string
 */
function villeda_designify_account_html( $html ) {
	$p = new WP_HTML_Tag_Processor( $html );
	while ( $p->next_tag() ) {
		$tag   = $p->get_tag();
		$class = (string) $p->get_attribute( 'class' );
		$type  = strtolower( (string) $p->get_attribute( 'type' ) );
		if ( 'INPUT' === $tag && ! in_array( $type, array( 'hidden', 'checkbox', 'radio', 'submit', 'button' ), true ) || 'TEXTAREA' === $tag ) {
			$p->add_class( 'vl-input' );
		} elseif ( 'SELECT' === $tag ) {
			$p->add_class( 'vl-select' );
		} elseif ( 'LABEL' === $tag && false === strpos( $class, 'checkbox' ) ) {
			$p->add_class( 'vl-label' );
		} elseif ( 'P' === $tag && false !== strpos( $class, 'form-row' ) ) {
			$p->add_class( 'vl-field' );
		} elseif ( 'A' === $tag && preg_match( '/(^|\s)edit(\s|$)/', $class ) ) {
			$p->add_class( 'vl-link' ); // "Editar" on the addresses overview
		} elseif ( 'BUTTON' === $tag || ( 'A' === $tag && preg_match( '/(^|\s)button(\s|$)/', $class ) ) ) {
			$p->add_class( 'vl-btn' );
		} elseif ( 'TABLE' === $tag ) {
			$p->add_class( 'vl-table' );
		} elseif ( 'FIELDSET' === $tag ) {
			$p->add_class( 'vl-fieldset' );
		}
	}
	return $p->get_updated_html();
}
