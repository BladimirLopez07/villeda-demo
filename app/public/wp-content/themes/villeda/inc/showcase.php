<?php
/**
 * Showcase pieces (jewelry and wedding): products with "search only" visibility, no price, not purchasable (HANDOFF §2).
 * Shared by blocks/joyeria and blocks/boda-y-compromiso: the query, the board's jewel card (design/Joyeria.dc.html,
 * `.vl-jewel-card`) and its "Me interesa" WhatsApp link.
 *
 * @package villeda
 */

/**
 * Published showcase products of a category and its children. Hidden and catalog-only products never show
 * (`visibility` 'search' = shown in search, so "search only" and "catalog and search").
 *
 * @param string $category Product category slug.
 * @return WC_Product[]
 */
function villeda_showcase_products( $category ) {
	if ( ! function_exists( 'wc_get_products' ) ) {
		return array();
	}
	return wc_get_products(
		array(
			'limit'      => -1,
			'status'     => 'publish',
			'category'   => array( $category ),
			'visibility' => 'search',
			'orderby'    => 'menu_order title',
			'order'      => 'ASC',
		)
	);
}

/**
 * The material of a showcase piece: its first category below the page category (Oro, Plata, Diamantes), else the page
 * category itself.
 *
 * @param WC_Product $product  Product.
 * @param string     $category Page category slug.
 * @return array{slug: string, name: string}
 */
function villeda_showcase_material( $product, $category ) {
	$terms = get_the_terms( $product->get_id(), 'product_cat' );
	$terms = is_array( $terms ) ? $terms : array();
	$root  = get_term_by( 'slug', $category, 'product_cat' );
	foreach ( $terms as $term ) {
		if ( $term->slug !== $category ) {
			return array( 'slug' => $term->slug, 'name' => $term->name );
		}
	}
	return array( 'slug' => $category, 'name' => $root ? $root->name : '' );
}

/**
 * wa.me link with a message.
 *
 * @param string $text Message.
 * @return string Unescaped URL.
 */
function villeda_wa_url( $text ) {
	return 'https://wa.me/50253444405?text=' . rawurlencode( $text );
}

/** The board's WhatsApp icon. */
function villeda_wa_icon() {
	return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>';
}

/**
 * Print one showcase card (the board's `li.vl-jewel-card`).
 *
 * @param WC_Product $product   Product.
 * @param array      $material  { slug, name }.
 * @param array      $texts     { message: template with {pieza} and {material}, note: default note, button: label }.
 * @param bool       $hidden    Render hidden (a filtered-out piece).
 */
function villeda_jewel_card( $product, $material, $texts, $hidden = false ) {
	$img  = $product->get_image_id();
	$src  = $img ? wp_get_attachment_image_url( $img, 'full' ) : '';
	$alt  = $img ? (string) get_post_meta( $img, '_wp_attachment_image_alt', true ) : '';
	$note = trim( wp_strip_all_tags( $product->get_short_description() ) );
	$note = '' !== $note ? $note : $texts['note'];
	$msg  = strtr(
		$texts['message'],
		array(
			'{pieza}'    => $product->get_name(),
			'{material}' => $material['name'],
		)
	);
	?>
    <li class="vl-jewel-card" data-vl-block="tarjeta-joya" data-material="<?php echo esc_attr( $material['slug'] ); ?>"<?php echo $hidden ? ' hidden' : ''; ?>>
      <div class="vl-jewel-card__media"><img src="<?php echo esc_url( $src ); ?>" alt="<?php echo esc_attr( $alt ); ?>" width="800" height="800" loading="lazy"></div>
      <div class="vl-jewel-card__body"><span class="vl-product-card__brand"><?php echo esc_html( $material['name'] ); ?></span><h3 class="vl-jewel-card__title"><?php echo esc_html( $product->get_name() ); ?></h3><p class="vl-jewel-card__note"><?php echo esc_html( $note ); ?></p></div>
      <a class="vl-btn vl-btn--whatsapp vl-btn--sm" href="<?php echo esc_url( villeda_wa_url( $msg ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $texts['button'] ); ?></a>
    </li>
	<?php
}
