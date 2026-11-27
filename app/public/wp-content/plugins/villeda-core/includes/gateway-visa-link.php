<?php
/**
 * "Visa link" offline payment method (HANDOFF §2 payments: Visa link, bank transfer, cash deposit). Like WooCommerce's
 * cheque/bacs gateways: the order is placed on hold and Villeda sends a secure payment link by email and WhatsApp.
 * Moved here from the theme (flag 50); same gateway ID, villeda_visa_link.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

// This plugin loads before WooCommerce (alphabetical order): define the class once WooCommerce's classes exist.
add_action( 'plugins_loaded', 'villeda_core_define_visa_link_gateway', 20 );

/** Define the gateway class and register it. */
function villeda_core_define_visa_link_gateway() {
if ( class_exists( 'WC_Payment_Gateway' ) && ! class_exists( 'Villeda_Gateway_Visa_Link' ) ) {

		/**
		 * Offline gateway: order on hold until the client pays through the link Villeda sends.
		 */
		class Villeda_Gateway_Visa_Link extends WC_Payment_Gateway {
			/** Set up the gateway. */
			public function __construct() {
				$this->id                 = 'villeda_visa_link';
				$this->has_fields         = false;
				$this->method_title       = 'Visa link';
				$this->method_description = 'Pago con enlace seguro de Visa que Villeda envía por correo y WhatsApp.';
				$this->init_form_fields();
				$this->init_settings();
				$this->title       = $this->get_option( 'title' );
				$this->description = $this->get_option( 'description' );
				add_action( 'woocommerce_update_options_payment_gateways_' . $this->id, array( $this, 'process_admin_options' ) );
			}

			/** Settings: enabled, title, description. */
			public function init_form_fields() {
				$this->form_fields = array(
					'enabled'     => array( 'title' => 'Activar', 'type' => 'checkbox', 'label' => 'Activar Visa link', 'default' => 'yes' ),
					'title'       => array( 'title' => 'Título', 'type' => 'text', 'default' => 'Visa link' ),
					'description' => array( 'title' => 'Descripción', 'type' => 'textarea', 'default' => 'Te enviamos un enlace seguro de pago a tu correo y WhatsApp' ),
				);
			}

			/**
			 * Place the order on hold and empty the cart.
			 *
			 * @param int $order_id Order ID.
			 * @return array
			 */
			public function process_payment( $order_id ) {
				$order = wc_get_order( $order_id );
				$order->update_status( 'on-hold', 'Pendiente: enviar el enlace de pago Visa.' );
				WC()->cart->empty_cart();
				return array( 'result' => 'success', 'redirect' => $this->get_return_url( $order ) );
			}
		}

		add_filter(
			'woocommerce_payment_gateways',
			function ( $gateways ) {
				$gateways[] = 'Villeda_Gateway_Visa_Link';
				return $gateways;
			}
		);
}
}
