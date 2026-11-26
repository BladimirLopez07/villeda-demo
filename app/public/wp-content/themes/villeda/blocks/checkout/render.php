<?php
/**
 * Checkout block (villeda/checkout): the checkout page from the Checkout board (design/Checkout.dc.html). A plain POST
 * to WooCommerce's classic checkout handler (woocommerce_checkout_place_order + its nonce; no checkout.js): billing
 * ("Tus datos" + the delivery address, NIT), delivery (the Guatemala zone's three methods as radio cards), payment
 * (Visa link, bank transfer, cash deposit), order review with terms and "Confirmar pedido". Errors come back as notices
 * (inc/shop-ui.php). On WooCommerce's order-received endpoint it shows the confirmation instead (order key checked).
 * Rules for fields and validation: inc/checkout.php.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'WC' ) ) {
	return;
}

$villeda_a       = $attributes;
$villeda_wrapper = get_block_wrapper_attributes( array( 'class' => 'vl-section', 'data-vl-block' => 'checkout', 'style' => 'padding-top: var(--wp--preset--spacing--50)' ) );
$villeda_wa_svg  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>';

/**
 * One line of the order review: image, brand, "title × qty", price.
 *
 * @param WC_Product $p     Product.
 * @param int        $qty   Quantity.
 * @param string     $price Price markup.
 */
$villeda_review_item = function ( $p, $qty, $price ) {
	$img = $p->get_image_id();
	echo '<div class="vl-review__item"><img src="' . esc_url( $img ? (string) wp_get_attachment_image_url( $img, 'thumbnail' ) : '' ) . '" alt=""><span><span class="vl-product-card__brand" style="display: block">' . esc_html( villeda_product_brand( $p->get_id() ) ) . '</span>' . esc_html( $p->get_name() . ' × ' . $qty ) . '</span><span class="vl-price">' . $price . '</span></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $price is WooCommerce price markup.
};

// ---- Order received --------------------------------------------------------------------------------------------
if ( is_wc_endpoint_url( 'order-received' ) ) :
	$villeda_order = wc_get_order( absint( get_query_var( 'order-received' ) ) );
	$villeda_key   = isset( $_GET['key'] ) ? wc_clean( wp_unslash( $_GET['key'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- the order key is the credential.
	if ( ! $villeda_order || ! hash_equals( $villeda_order->get_order_key(), $villeda_key ) ) {
		$villeda_order = null;
	}
	$villeda_gateway = $villeda_order ? ( WC()->payment_gateways()->payment_gateways()[ $villeda_order->get_payment_method() ] ?? null ) : null;
	?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide woocommerce">
    <div class="vl-between" style="margin-bottom: 2.5rem"><h1 class="vl-h1"><?php echo esc_html( $villeda_order ? $villeda_a['thanksTitle'] : 'Pedido no encontrado' ); ?></h1><?php villeda_wc_steps( 3 ); ?></div>
	<?php if ( $villeda_order ) : ?>
    <div class="vl-checkout woocommerce-order">
      <div>
        <div class="woocommerce-message" role="status"><span><?php echo esc_html( 'Pedido n.º ' . $villeda_order->get_order_number() . ' · ' . wc_format_datetime( $villeda_order->get_date_created(), 'j \d\e F, Y' ) ); ?></span><a class="vl-link" href="<?php echo esc_url( wc_get_page_permalink( 'shop' ) ); ?>">Seguir comprando</a></div>
        <fieldset class="vl-fieldset"><legend>Siguientes pasos</legend>
          <p class="vl-lead"><?php echo esc_html( $villeda_a['thanksText'] ); ?></p>
          <p><b><?php echo esc_html( $villeda_order->get_payment_method_title() ); ?>.</b> <?php echo esc_html( $villeda_gateway ? wp_strip_all_tags( $villeda_gateway->get_description() ) : '' ); ?></p>
          <p><b><?php echo esc_html( $villeda_order->get_shipping_method() ); ?>.</b></p>
          <a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( 'https://wa.me/50253444405?text=' . rawurlencode( 'Hola, acabo de hacer el pedido n.º ' . $villeda_order->get_order_number() . ' en el sitio web.' ) ); ?>"><?php echo $villeda_wa_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>Escribir por WhatsApp</a>
        </fieldset>
      </div>
      <aside class="vl-totals" aria-label="Tu pedido">
        <h2 class="vl-h3">Tu pedido</h2>
        <div><?php foreach ( $villeda_order->get_items() as $villeda_item ) { $villeda_p = $villeda_item->get_product(); if ( $villeda_p ) { $villeda_review_item( $villeda_p, $villeda_item->get_quantity(), wc_price( (float) $villeda_item->get_total() ) ); } } ?></div>
        <table><tbody><tr><th>Subtotal</th><td><?php echo wc_price( (float) $villeda_order->get_subtotal() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price(). ?></td></tr><tr><th>Envío</th><td><?php echo esc_html( (float) $villeda_order->get_shipping_total() > 0 ? wp_strip_all_tags( wc_price( (float) $villeda_order->get_shipping_total() ) ) : 'Gratis' ); ?></td></tr><tr class="order-total"><th>Total</th><td><?php echo wc_price( (float) $villeda_order->get_total() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price(). ?></td></tr></tbody></table>
      </aside>
    </div>
	<?php else : ?>
    <div class="vl-state" style="padding-block: 3rem"><p class="vl-meta">Revisa el enlace de tu correo o escríbenos por WhatsApp.</p></div>
	<?php endif; ?>
  </div>
</section>
	<?php
	return;
endif;

// ---- Checkout form ------------------------------------------------------------------------------------------------
$villeda_cart = WC()->cart;
if ( ! $villeda_cart || $villeda_cart->is_empty() ) {
	return; // WooCommerce redirects an empty checkout to the cart.
}
$villeda_co = WC()->checkout();
WC()->customer->set_billing_country( 'GT' );
WC()->customer->set_shipping_country( 'GT' );
$villeda_cart->calculate_shipping();
$villeda_cart->calculate_totals();
$villeda_packages = WC()->shipping()->get_packages();
$villeda_rates    = $villeda_packages ? $villeda_packages[0]['rates'] : array();
$villeda_chosen   = (array) WC()->session->get( 'chosen_shipping_methods' );
$villeda_chosen   = $villeda_chosen[0] ?? ( $villeda_rates ? array_key_first( $villeda_rates ) : '' );
$villeda_ship_info = array(
	'free_shipping' => array( 'Gratis · 24 a 48 horas', 'Gratis' ),
	'flat_rate'     => array( 'Cargo Expreso o Guatex · 48 a 72 horas', 'Q40 – Q60' ),
	'local_pickup'  => array( 'Elige entre nuestras 7 tiendas · te avisamos por WhatsApp', 'Gratis' ),
);
$villeda_gateways = WC()->payment_gateways()->get_available_payment_gateways();
$villeda_chosen_gw = WC()->session->get( 'chosen_payment_method' );
$villeda_chosen_gw = isset( $villeda_gateways[ $villeda_chosen_gw ] ) ? $villeda_chosen_gw : (string) array_key_first( $villeda_gateways );
$villeda_val       = function ( $key, $default = '' ) use ( $villeda_co ) {
	$v = $villeda_co->get_value( $key );
	return null === $v || '' === $v ? $default : $v;
};
$villeda_field = function ( $id, $key, $label, $attrs = '', $full = false, $default = '' ) use ( $villeda_val ) {
	echo '<div class="vl-field' . ( $full ? ' is-full' : '' ) . '"><label class="vl-label" for="' . esc_attr( $id ) . '">' . esc_html( $label ) . '</label><input id="' . esc_attr( $id ) . '" class="vl-input" name="' . esc_attr( $key ) . '" value="' . esc_attr( $villeda_val( $key, $default ) ) . '"' . $attrs . '></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $attrs are static strings.
};
$villeda_ship_cost = $villeda_rates[ $villeda_chosen ] ?? null;
$villeda_ship_type = $villeda_ship_cost ? $villeda_ship_cost->get_method_id() : '';
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide woocommerce">
    <div class="vl-between" style="margin-bottom: 2.5rem"><h1 class="vl-h1"><?php echo esc_html( $villeda_a['title'] ); ?></h1><?php villeda_wc_steps( 2 ); ?></div>
    <?php villeda_wc_notices(); ?>
    <form class="checkout woocommerce-checkout vl-checkout" action="<?php echo esc_url( wc_get_checkout_url() ); ?>" method="post" novalidate>
      <div>
<?php if ( ! is_user_logged_in() ) : ?>
        <div class="woocommerce-info"><span>¿Ya tienes cuenta?</span><a class="vl-link" href="<?php echo esc_url( wc_get_page_permalink( 'myaccount' ) ); ?>">Inicia sesión</a></div>
<?php endif; ?>
        <fieldset class="vl-fieldset woocommerce-billing-fields"><legend>Tus datos</legend>
          <div class="vl-form-grid">
            <?php $villeda_field( 'bfn', 'billing_first_name', 'Nombre', ' autocomplete="given-name" required' ); ?>
            <?php $villeda_field( 'bln', 'billing_last_name', 'Apellido', ' autocomplete="family-name" required' ); ?>
            <?php $villeda_field( 'bph', 'billing_phone', 'Teléfono / WhatsApp', ' type="tel" autocomplete="tel" required' ); ?>
            <?php $villeda_field( 'bem', 'billing_email', 'Correo electrónico', ' type="email" autocomplete="email" required' ); ?>
            <?php $villeda_field( 'bnit', 'billing_nit', 'NIT para factura', ' placeholder="CF si no necesitas factura con NIT"', true ); ?>
          </div>
        </fieldset>
        <fieldset class="vl-fieldset"><legend>Entrega</legend>
          <div class="vl-radio-cards" style="grid-template-columns: 1fr" role="radiogroup" aria-label="Entrega">
<?php foreach ( $villeda_rates as $villeda_rid => $villeda_rate ) : ?>
<?php $villeda_info = $villeda_ship_info[ $villeda_rate->get_method_id() ] ?? array( '', wp_strip_all_tags( wc_price( (float) $villeda_rate->get_cost() ) ) ); ?>
            <label class="vl-radio-card" style="grid-template-columns: 1fr auto; align-items: center"><input class="vl-sr" type="radio" name="shipping_method[0]" value="<?php echo esc_attr( $villeda_rid ); ?>"<?php checked( $villeda_chosen, $villeda_rid ); ?>><span class="vl-stack" style="gap: .2rem"><b style="font-size: 1.15rem"><?php echo esc_html( $villeda_rate->get_label() ); ?></b><small><?php echo esc_html( $villeda_info[0] ); ?></small></span><span class="vl-price"><?php echo esc_html( $villeda_info[1] ); ?></span></label>
<?php endforeach; ?>
          </div>
          <div class="vl-form-grid">
            <?php $villeda_field( 'sad', 'billing_address_1', 'Dirección', ' autocomplete="street-address" placeholder="Calle, avenida, número, zona"', true ); ?>
            <?php $villeda_field( 'smu', 'billing_city', 'Municipio', ' autocomplete="address-level2"', false, 'Guatemala' ); ?>
            <div class="vl-field"><label class="vl-label" for="sde">Departamento</label><select id="sde" class="vl-select" name="billing_state" autocomplete="address-level1">
<?php foreach ( WC()->countries->get_states( 'GT' ) as $villeda_code => $villeda_name ) : ?>
              <option value="<?php echo esc_attr( $villeda_code ); ?>"<?php selected( $villeda_val( 'billing_state', 'GT-GU' ), $villeda_code ); ?>><?php echo esc_html( $villeda_name ); ?></option>
<?php endforeach; ?>
            </select></div>
            <div class="vl-field is-full"><label class="vl-label" for="sno">Indicaciones (opcional)</label><input id="sno" class="vl-input" name="order_comments" value="<?php echo esc_attr( $villeda_val( 'order_comments' ) ); ?>" placeholder="Garita, color de casa, referencia"></div>
          </div>
          <input type="hidden" name="billing_country" value="GT">
        </fieldset>
        <fieldset class="vl-fieldset" id="payment"><legend>Pago</legend>
          <div class="vl-radio-cards" style="grid-template-columns: 1fr" role="radiogroup" aria-label="Pago">
<?php foreach ( $villeda_gateways as $villeda_gid => $villeda_gw ) : ?>
            <label class="vl-radio-card" style="grid-template-columns: 1fr auto; align-items: center"><input class="vl-sr" type="radio" name="payment_method" value="<?php echo esc_attr( $villeda_gid ); ?>"<?php checked( $villeda_chosen_gw, $villeda_gid ); ?>><span class="vl-stack" style="gap: .2rem"><b style="font-size: 1.15rem"><?php echo esc_html( $villeda_gw->get_title() ); ?></b><small><?php echo esc_html( wp_strip_all_tags( $villeda_gw->get_description() ) ); ?></small></span><span class="vl-price"></span></label>
<?php endforeach; ?>
          </div>
          <p class="vl-meta"><?php echo esc_html( $villeda_a['paymentNote'] ); ?></p>
        </fieldset>
      </div>
      <aside class="vl-totals" id="order_review" aria-label="Tu pedido">
        <h2 class="vl-h3">Tu pedido</h2>
        <div><?php foreach ( $villeda_cart->get_cart() as $villeda_item ) { $villeda_review_item( $villeda_item['data'], $villeda_item['quantity'], $villeda_cart->get_product_subtotal( $villeda_item['data'], $villeda_item['quantity'] ) ); } ?></div>
        <table><tbody><tr><th>Subtotal</th><td><?php echo $villeda_cart->get_cart_subtotal(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WooCommerce price markup. ?></td></tr><tr><th>Envío</th><td><?php echo esc_html( 'flat_rate' === $villeda_ship_type ? 'Q40 – Q60 al recibir' : 'Gratis' ); ?></td></tr><tr class="order-total"><th>Total</th><td><?php echo wc_price( (float) $villeda_cart->get_total( 'edit' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price(). ?></td></tr></tbody></table>
        <label class="vl-check"><input type="checkbox" name="terms" value="1" required<?php checked( ! empty( $_POST['terms'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Missing -- repopulating after a failed submit. ?>>Acepto los <a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['termsUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" style="min-height: auto">términos y condiciones</a></label>
        <?php wp_nonce_field( 'woocommerce-process_checkout', 'woocommerce-process-checkout-nonce' ); ?>
        <button class="vl-btn vl-btn--block" id="place_order" type="submit" name="woocommerce_checkout_place_order" value="1"><?php echo esc_html( $villeda_a['placeLabel'] ); ?></button>
        <p class="vl-meta"><?php echo esc_html( $villeda_a['note'] ); ?></p>
      </aside>
    </form>
  </div>
</section>
