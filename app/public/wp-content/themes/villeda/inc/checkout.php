<?php
/**
 * Checkout fields and rules for the Checkout board (blocks/checkout): billing = "Tus datos" + the delivery address, a
 * NIT field (saved on the order as _billing_nit), Guatemala only, no company / address 2 / postcode; the address is
 * required unless "Recoger en tienda" is chosen; the terms checkbox is required (as on the board).
 *
 * @package villeda
 */

add_filter(
	'woocommerce_checkout_fields',
	function ( $fields ) {
		$b = $fields['billing'];
		$fields['billing'] = array(
			'billing_first_name' => array_merge( $b['billing_first_name'], array( 'label' => 'Nombre', 'required' => true ) ),
			'billing_last_name'  => array_merge( $b['billing_last_name'], array( 'label' => 'Apellido', 'required' => true ) ),
			'billing_phone'      => array_merge( $b['billing_phone'], array( 'label' => 'Teléfono / WhatsApp', 'required' => true ) ),
			'billing_email'      => array_merge( $b['billing_email'], array( 'label' => 'Correo electrónico', 'required' => true ) ),
			'billing_nit'        => array( 'label' => 'NIT para factura', 'required' => false, 'type' => 'text', 'placeholder' => 'CF si no necesitas factura con NIT' ),
			'billing_country'    => array_merge( $b['billing_country'], array( 'required' => true ) ),
			'billing_address_1'  => array_merge( $b['billing_address_1'], array( 'label' => 'Dirección', 'required' => false ) ),
			'billing_city'       => array_merge( $b['billing_city'], array( 'label' => 'Municipio', 'required' => false ) ),
			'billing_state'      => array_merge( $b['billing_state'], array( 'label' => 'Departamento', 'required' => false ) ),
		);
		$fields['shipping'] = array();
		$fields['order']['order_comments']['label'] = 'Indicaciones (opcional)';
		return $fields;
	},
	20
);

// Guatemala only: the country is fixed and the address locale needs no postcode.
add_filter( 'woocommerce_countries_allowed_countries', fn() => array( 'GT' => 'Guatemala' ) );
add_filter( 'woocommerce_countries_shipping_countries', fn() => array( 'GT' => 'Guatemala' ) );
add_filter( 'default_checkout_billing_country', fn() => 'GT' );

add_action(
	'woocommerce_after_checkout_validation',
	function ( $data, $errors ) {
		$methods = (array) ( $data['shipping_method'] ?? array() );
		$pickup  = (bool) array_filter( $methods, fn( $m ) => 0 === strpos( (string) $m, 'local_pickup' ) );
		if ( ! $pickup && '' === trim( (string) ( $data['billing_address_1'] ?? '' ) ) ) {
			$errors->add( 'billing_address_1_required', 'Escribe la dirección de entrega (o elige «Recoger en tienda»).' );
		}
		if ( empty( $_POST['terms'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verified the checkout nonce.
			$errors->add( 'terms', 'Acepta los términos y condiciones para confirmar el pedido.' );
		}
	},
	10,
	2
);

// Show the NIT in the order screen.
add_action(
	'woocommerce_admin_order_data_after_billing_address',
	function ( $order ) {
		$nit = $order->get_meta( '_billing_nit' );
		if ( $nit ) {
			echo '<p><strong>NIT:</strong> ' . esc_html( $nit ) . '</p>';
		}
	}
);

// Required-field errors without WooCommerce's "Facturación" prefix (the form has a single address): "Nombre es obligatorio."
add_filter(
	'woocommerce_checkout_required_field_notice',
	function ( $notice, $label ) {
		// WooCommerce passes the label with its section prefix ("Facturación Nombre"): drop it.
		$label = preg_replace( '/^(Facturación|Billing)\s+/u', '', wp_strip_all_tags( $label ) );
		return sprintf( '<b>%s</b> es obligatorio.', esc_html( $label ) );
	},
	10,
	2
);
