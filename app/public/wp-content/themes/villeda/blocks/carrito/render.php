<?php
/**
 * Carrito block (villeda/carrito): the cart page from the Carrito board (design/Carrito.dc.html) for WooCommerce's
 * cart. The form posts to WooCommerce's own handlers (update_cart, apply_coupon, remove links, with its nonce), so the
 * page works without JS; view.js makes − / + and quantity changes submit. Notices print in the board's markup
 * (inc/shop-ui.php).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'WC' ) || ! WC()->cart ) {
	return;
}

$villeda_a    = $attributes;
$villeda_cart = WC()->cart;
$villeda_cart->calculate_totals();
$villeda_shop = wc_get_page_permalink( 'shop' );
$villeda_svg  = array(
	'x'    => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
	'back' => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M19 12H5m5-5-5 5 5 5"/></svg>',
	'wa'   => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>',
);
$villeda_trust_icons = array(
	'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-2.5Z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>',
	'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="10" r="5.5"/><path d="m9.5 14.5-1.5 6 4-2 4 2-1.5-6"/></svg>',
);
$villeda_wrapper = get_block_wrapper_attributes( array( 'class' => 'vl-section', 'data-vl-block' => 'carrito', 'style' => 'padding-top: var(--wp--preset--spacing--50)' ) );
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide woocommerce">
    <div class="vl-between" style="margin-bottom: 2rem"><h1 class="vl-h1"><?php echo esc_html( $villeda_a['title'] ); ?></h1><?php villeda_wc_steps( 1 ); ?></div>
    <?php villeda_wc_notices( true ); ?>
<?php if ( $villeda_cart->is_empty() ) : ?>
    <div class="vl-state" style="padding-block: 3rem"><p class="vl-h3"><?php echo esc_html( $villeda_a['emptyTitle'] ); ?></p><p class="vl-meta"><?php echo esc_html( $villeda_a['emptyText'] ); ?></p><a class="vl-btn" href="<?php echo esc_url( $villeda_shop ); ?>">Ver relojes</a></div>
<?php else : ?>
    <div class="vl-cart">
      <form class="woocommerce-cart-form" action="<?php echo esc_url( wc_get_cart_url() ); ?>" method="post">
        <table class="shop_table cart"><thead><tr><th>Producto</th><th>Precio</th><th>Cantidad</th><th style="text-align: right">Subtotal</th><th><span class="vl-sr">Quitar</span></th></tr></thead><tbody>
<?php
foreach ( $villeda_cart->get_cart() as $villeda_key => $villeda_item ) :
	$villeda_p     = $villeda_item['data'];
	$villeda_id    = $villeda_p->get_id();
	$villeda_title = $villeda_p->get_name();
	$villeda_img   = $villeda_p->get_image_id();
	$villeda_qid   = 'qty-' . substr( md5( $villeda_key ), 0, 8 );
	$villeda_max   = $villeda_p->get_max_purchase_quantity();
	?>
<tr class="woocommerce-cart-form__cart-item cart_item">
  <td class="product-name"><div class="vl-cart__product"><img src="<?php echo esc_url( $villeda_img ? (string) wp_get_attachment_image_url( $villeda_img, 'thumbnail' ) : '' ); ?>" alt="<?php echo esc_attr( $villeda_img ? (string) get_post_meta( $villeda_img, '_wp_attachment_image_alt', true ) : '' ); ?>"><div class="vl-stack" style="gap: .25rem"><span class="vl-product-card__brand"><?php echo esc_html( villeda_product_brand( $villeda_id ) ); ?></span><a class="vl-h4" href="<?php echo esc_url( get_permalink( $villeda_id ) ); ?>"><?php echo esc_html( $villeda_title ); ?></a><span class="vl-meta">Ref. <?php echo esc_html( $villeda_p->get_sku() ); ?></span><?php if ( $villeda_p->is_in_stock() ) : ?><span class="vl-badge vl-badge--stock" style="justify-self: start">En existencia</span><?php endif; ?></div></div></td>
  <td class="product-price vl-price"><?php echo wc_price( (float) $villeda_p->get_price() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price() returns escaped markup. ?></td>
  <td class="product-quantity"><div class="vl-qty quantity"><button type="button" aria-label="Restar">−</button><label class="vl-sr" for="<?php echo esc_attr( $villeda_qid ); ?>">Cantidad</label><input id="<?php echo esc_attr( $villeda_qid ); ?>" class="qty" name="<?php echo esc_attr( 'cart[' . $villeda_key . '][qty]' ); ?>" value="<?php echo (int) $villeda_item['quantity']; ?>" inputmode="numeric" data-min="0"<?php echo $villeda_max > 0 ? ' data-max="' . (int) $villeda_max . '"' : ''; ?>><button type="button" aria-label="Sumar">+</button></div></td>
  <td class="product-subtotal vl-price" style="text-align: right"><?php echo $villeda_cart->get_product_subtotal( $villeda_p, $villeda_item['quantity'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WooCommerce price markup. ?></td>
  <td class="product-remove" style="text-align: right"><a class="vl-icon-btn remove" href="<?php echo esc_url( wc_get_cart_remove_url( $villeda_key ) ); ?>" aria-label="<?php echo esc_attr( 'Quitar ' . $villeda_title . ' del carrito' ); ?>"><?php echo $villeda_svg['x']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></a></td>
</tr>
<?php endforeach; ?>
</tbody></table>
        <div class="vl-row" style="justify-content: space-between; margin-top: 1.5rem"><div class="vl-row coupon"><label class="vl-sr" for="cp">Cupón</label><input id="cp" class="vl-input" name="coupon_code" placeholder="Código de cupón" style="width: 240px"><button class="vl-btn vl-btn--secondary vl-btn--sm" type="submit" name="apply_coupon" value="1">Aplicar</button></div><a class="vl-link" href="<?php echo esc_url( $villeda_shop ); ?>"><?php echo $villeda_svg['back']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?> Seguir comprando</a></div>
        <button class="vl-sr" type="submit" name="update_cart" value="1">Actualizar carrito</button>
        <?php wp_nonce_field( 'woocommerce-cart', 'woocommerce-cart-nonce' ); ?>
        <div class="woocommerce-info" style="margin-top: 2.5rem"><span><?php echo esc_html( $villeda_a['infoText'] ); ?></span><a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['infoLinkUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['infoLinkLabel'] ); ?></a></div>
      </form>
      <aside class="vl-totals cart_totals" aria-label="Total del carrito">
        <h2 class="vl-h3">Resumen</h2>
        <table><tbody><tr><th>Subtotal</th><td><?php echo $villeda_cart->get_cart_subtotal(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WooCommerce price markup. ?></td></tr>
<?php foreach ( $villeda_cart->get_coupons() as $villeda_code => $villeda_coupon ) : ?>
        <tr><th><?php echo esc_html( 'Cupón ' . strtoupper( $villeda_code ) ); ?></th><td>−<?php echo wc_price( $villeda_cart->get_coupon_discount_amount( $villeda_code, $villeda_cart->display_cart_ex_tax ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price(). ?> <a class="vl-link" href="<?php echo esc_url( add_query_arg( 'remove_coupon', rawurlencode( $villeda_code ), wc_get_cart_url() ) ); ?>">Quitar</a></td></tr>
<?php endforeach; ?>
        <tr><th>Envío</th><td><?php echo esc_html( $villeda_a['shippingText'] ); ?></td></tr><tr class="order-total"><th>Total</th><td><?php echo wc_price( (float) $villeda_cart->get_total( 'edit' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price(). ?></td></tr></tbody></table>
        <p class="vl-meta"><?php echo esc_html( $villeda_a['note'] ); ?></p>
        <a class="vl-btn vl-btn--block checkout-button" href="<?php echo esc_url( wc_get_checkout_url() ); ?>"><?php echo esc_html( $villeda_a['checkoutLabel'] ); ?></a>
        <a class="vl-btn vl-btn--whatsapp vl-btn--block" href="<?php echo esc_url( villeda_cart_whatsapp_url() ); ?>"><?php echo $villeda_svg['wa']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['waLabel'] ); ?></a>
        <ul class="vl-trust-mini" style="grid-template-columns: 1fr">
<?php foreach ( array_values( (array) $villeda_a['trust'] ) as $villeda_i => $villeda_t ) : ?>
          <li><?php echo $villeda_trust_icons[ $villeda_i % 2 ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><span><b><?php echo esc_html( $villeda_t['title'] ?? '' ); ?></b><?php echo esc_html( $villeda_t['text'] ?? '' ); ?></span></li>
<?php endforeach; ?>
        </ul>
      </aside>
    </div>
<?php endif; ?>
  </div>
</section>
