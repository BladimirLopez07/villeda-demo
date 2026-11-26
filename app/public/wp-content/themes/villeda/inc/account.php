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
