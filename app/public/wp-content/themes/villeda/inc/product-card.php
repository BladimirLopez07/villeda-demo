<?php
/**
 * The board's product card (li.vl-product-card.product.type-product), shared by the Home carousel
 * (blocks/carrusel-productos) and the catalog (blocks/catalogo). Behaviour (wishlist hearts, "Vista rápida") is in
 * assets/js/product-cards.js.
 *
 * @package villeda
 */

/**
 * `_villeda_badge` value -> board badge class and label.
 *
 * @return array<string, array{0: string, 1: string}>
 */
function villeda_product_badges() {
	return array(
		'instore' => array( 'vl-badge vl-badge--instore', 'Pruébalo en tienda' ),
		'online'  => array( 'vl-badge vl-badge--online', 'Compra en línea' ),
		'nuevo'   => array( 'vl-badge vl-badge--new', 'Nuevo' ),
		'low'     => array( 'vl-badge vl-badge--low', 'Últimas piezas' ),
	);
}

/**
 * Brand name of a product (`pa_marca`), or ''.
 *
 * @param int $product_id Product ID.
 * @return string
 */
function villeda_product_brand( $product_id ) {
	$brand = wp_get_post_terms( $product_id, 'pa_marca', array( 'fields' => 'names' ) );
	return is_wp_error( $brand ) || empty( $brand ) ? '' : (string) $brand[0];
}

/**
 * Print one product card.
 *
 * @param WC_Product $product Product.
 */
function villeda_product_card( $product ) {
	$heart = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20Z"/></svg>';
	$id    = $product->get_id();
	$title = $product->get_name();
	$brand = villeda_product_brand( $id );
	$img   = $product->get_image_id();
	$src   = $img ? wp_get_attachment_image_url( $img, 'full' ) : '';
	$alt   = $img ? (string) get_post_meta( $img, '_wp_attachment_image_alt', true ) : '';
	$url   = get_permalink( $id );
	$badge = villeda_product_badges()[ (string) get_post_meta( $id, '_villeda_badge', true ) ] ?? null;
	?>
      <li class="vl-product-card product type-product">
        <div class="vl-product-card__media">
          <a class="woocommerce-LoopProduct-link" href="<?php echo esc_url( $url ); ?>" aria-label="<?php echo esc_attr( trim( $brand . ' ' . $title ) ); ?>">
            <img class="vl-product-card__img--main" src="<?php echo esc_url( $src ); ?>" alt="<?php echo esc_attr( $alt ); ?>" width="800" height="800">
            <img class="vl-product-card__img--alt" src="<?php echo esc_url( $src ); ?>" alt="" width="800" height="800">
          </a>
          <div class="vl-product-card__badges"><?php if ( $badge ) : ?><span class="<?php echo esc_attr( $badge[0] ); ?>"><?php echo esc_html( $badge[1] ); ?></span><?php endif; ?></div>
          <button class="vl-icon-btn vl-product-card__wish" type="button" aria-pressed="false" data-product-id="<?php echo (int) $id; ?>" aria-label="<?php echo esc_attr( 'Agregar ' . $title . ' a la lista de deseos' ); ?>"><?php echo $heart; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button>
          <button class="vl-product-card__quick" type="button" data-href="<?php echo esc_url( $url ); ?>">Vista rápida</button>
        </div>
        <div class="vl-product-card__body">
          <span class="vl-product-card__brand"><?php echo esc_html( $brand ); ?></span>
          <h3 class="vl-product-card__title woocommerce-loop-product__title"><a href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( $title ); ?></a></h3>
          <span class="vl-product-card__ref">Ref. <?php echo esc_html( $product->get_sku() ); ?></span>
          <span class="price vl-price"><?php echo wc_price( (float) $product->get_price() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price() returns escaped markup (wp_kses_post would strip its <bdi>). ?></span>
        </div>
      </li>
	<?php
}

/**
 * WhatsApp link with the product prefilled, as on the Producto board:
 * "Hola, me interesa el <brand> <SKU> (Q <price>) que vi en el sitio web. ¿Está disponible?"
 *
 * @param WC_Product $product Product.
 * @return string Unescaped URL.
 */
function villeda_product_whatsapp_url( $product ) {
	if ( ! $product->is_purchasable() || '' === (string) $product->get_price() ) { // A showcase piece (same rule as the product page): no price to quote (HANDOFF §2).
		$text = sprintf( 'Hola, me interesa la pieza %s (ref. %s) que vi en el sitio web. ¿Está disponible?', $product->get_name(), $product->get_sku() );
		return 'https://wa.me/50253444405?text=' . rawurlencode( $text );
	}
	$text = sprintf(
		'Hola, me interesa el %s %s (Q %s) que vi en el sitio web. ¿Está disponible?',
		villeda_product_brand( $product->get_id() ),
		$product->get_sku(),
		number_format( (float) $product->get_price(), 2 )
	);
	return 'https://wa.me/50253444405?text=' . rawurlencode( $text );
}
