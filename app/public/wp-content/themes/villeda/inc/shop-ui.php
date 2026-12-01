<?php
/**
 * Shared pieces of the cart and checkout pages (Carrito / Checkout boards): the purchase steps, WooCommerce notices in
 * the boards' markup, the cart's WhatsApp link and the "added to cart" message.
 *
 * @package villeda
 */

/**
 * Print the purchase steps (nav.vl-wc-steps): 1. Carrito, 2. Datos y envío, 3. Pago.
 *
 * @param int $current 1-based current step.
 */
function villeda_wc_steps( $current ) {
	echo '<nav class="vl-wc-steps" aria-label="Pasos de compra">';
	foreach ( array( 1 => '1. Carrito', 2 => '2. Datos y envío', 3 => '3. Pago' ) as $n => $label ) {
		echo '<span class="' . ( $n === $current ? 'is-current' : '' ) . '"' . ( $n === $current ? ' aria-current="step"' : '' ) . '>' . esc_html( $label ) . '</span>';
	}
	echo '</nav>';
}

/**
 * Print (and clear) WooCommerce's notices in the boards' markup: success as .woocommerce-message (with the board's
 * "Seguir comprando" link on the cart only), notices as .woocommerce-info, errors as .woocommerce-error (role=alert).
 *
 * @param bool $continue_link Add "Seguir comprando" to success messages (the cart's "Agregaste …" message).
 */
function villeda_wc_notices( $continue_link = false ) {
	if ( ! function_exists( 'wc_get_notices' ) || ! WC()->session ) { // No shopper session (e.g. the editor's block preview).
		return;
	}
	$all = wc_get_notices();
	wc_clear_notices();
	$shop = wc_get_page_permalink( 'shop' );
	foreach ( array( 'success', 'notice', 'error' ) as $type ) {
		foreach ( (array) ( $all[ $type ] ?? array() ) as $n ) {
			$msg = wp_kses( is_array( $n ) ? $n['notice'] : $n, array( 'b' => array(), 'strong' => array(), 'a' => array( 'href' => true, 'class' => true ) ) );
			if ( 'success' === $type ) {
				echo '<div class="woocommerce-message" role="alert"><span>' . $msg . '</span>' . ( $continue_link ? '<a class="vl-link" href="' . esc_url( $shop ) . '">Seguir comprando</a>' : '' ) . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses above.
			} elseif ( 'notice' === $type ) {
				echo '<div class="woocommerce-info" role="status"><span>' . $msg . '</span></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses above.
			} else {
				echo '<div class="woocommerce-error" role="alert"><span>' . $msg . '</span></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses above.
			}
		}
	}
}

/**
 * The board's "added to cart" message: "Agregaste <b>Brand Model</b> a tu carrito." (the link lives in the notice).
 */
add_filter(
	'wc_add_to_cart_message_html',
	function ( $message, $products ) {
		$names = array();
		foreach ( array_keys( (array) $products ) as $id ) {
			$p = wc_get_product( $id );
			if ( $p ) {
				$names[] = trim( villeda_product_brand( $id ) . ' ' . $p->get_name() );
			}
		}
		return $names ? 'Agregaste <b>' . esc_html( implode( ', ', $names ) ) . '</b> a tu carrito.' : $message;
	},
	10,
	2
);

/**
 * WhatsApp link about the cart, as on the Carrito board:
 * "Hola, tengo una pregunta sobre mi carrito: Versace VE6G00823 y Skagen SKW6851."
 *
 * @return string Unescaped URL.
 */
function villeda_cart_whatsapp_url() {
	$items = array();
	foreach ( WC()->cart ? WC()->cart->get_cart() : array() as $item ) {
		$p = $item['data'];
		$items[] = trim( villeda_product_brand( $p->get_id() ) . ' ' . $p->get_sku() );
	}
	$last = array_pop( $items );
	$list = $items ? implode( ', ', $items ) . ' y ' . $last : (string) $last;
	return 'https://wa.me/50253444405?text=' . rawurlencode( 'Hola, tengo una pregunta sobre mi carrito: ' . $list . '.' );
}

/**
 * WooCommerce order attribution (sourcebuster, sbjs_* cookies) starts off; the cookie banner turns it on only after
 * "Aceptar" (blocks/banner-cookies/view.js calls wc_order_attribution.setOrderTracking( true )).
 */
add_filter( 'wc_order_attribution_allow_tracking', '__return_false' );
