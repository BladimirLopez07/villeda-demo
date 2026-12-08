<?php
/**
 * Ficha de producto block (villeda/ficha-producto): the single-product page from the Producto board
 * (design/Producto.dc.html) for the queried product: breadcrumb, gallery (main image, its zoomed detail view as on the
 * board, then the gallery images; thumbs are tabs, view.js switches them), summary (brand, h1, ref · gender · style,
 * price, installments note, stock + badge chips, add to cart / reserve in store / WhatsApp with the product), store
 * "Detalles del reloj" (brand, reference, gender, category and any specs; owner correction 2026-11-26: specs live here, not
 * in the board's separate Especificaciones section) and "Disponibilidad por tienda" (both closed; each store's "Consultar"
 * opens WhatsApp about this watch at that store; per-store inventory comes in step 4), trust list; then "Más de esta
 * marca" and "Relacionados" only when they have products.
 * The mobile dock's WhatsApp link carries this product (villeda_dock_whatsapp_url filter).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_product = function_exists( 'wc_get_product' ) ? wc_get_product( get_queried_object_id() ) : null;
if ( ! $villeda_product ) {
	return;
}

$villeda_a     = $attributes;
$villeda_id    = $villeda_product->get_id();
$villeda_sku   = $villeda_product->get_sku();
$villeda_brand = villeda_product_brand( $villeda_id );
$villeda_bterm = wp_get_post_terms( $villeda_id, 'pa_marca' );
$villeda_bslug = is_wp_error( $villeda_bterm ) || empty( $villeda_bterm ) ? '' : $villeda_bterm[0]->slug;
$villeda_shop  = wc_get_page_permalink( 'shop' );
$villeda_wa    = villeda_product_whatsapp_url( $villeda_product );
add_filter(
	'villeda_dock_whatsapp_url',
	function () use ( $villeda_wa ) {
		return $villeda_wa;
	}
);

// Gender and style from the categories (Relojes › Hombre/Mujer, and the style categories).
$villeda_genders = array();
$villeda_styles  = array();
foreach ( wp_get_post_terms( $villeda_id, 'product_cat' ) as $villeda_t ) {
	if ( in_array( $villeda_t->slug, array( 'hombre', 'mujer' ), true ) ) {
		$villeda_genders[] = $villeda_t->name;
	} elseif ( 'relojes' !== $villeda_t->slug ) {
		$villeda_styles[] = $villeda_t->name;
	}
}
// One style for the meta line: the catalog styles first, Automáticos (also a movement / Home tab) last.
$villeda_rank = array_flip( array( 'Clásicos', 'Moda', 'Cronógrafos', 'Deportivos', 'Minimalistas', 'Automáticos' ) );
usort(
	$villeda_styles,
	function ( $x, $y ) use ( $villeda_rank ) {
		return ( $villeda_rank[ $x ] ?? 99 ) <=> ( $villeda_rank[ $y ] ?? 99 );
	}
);
$villeda_meta = array_filter( array( 'Ref. ' . $villeda_sku, implode( ' / ', $villeda_genders ), $villeda_styles ? $villeda_styles[0] : '' ) );

// Gallery: main image, its detail view, then the product gallery.
$villeda_img_ids = array_values( array_filter( array_merge( array( $villeda_product->get_image_id() ), $villeda_product->get_gallery_image_ids() ) ) );
$villeda_views   = array();
foreach ( $villeda_img_ids as $villeda_i => $villeda_img ) {
	$villeda_views[] = array( 'id' => $villeda_img, 'cls' => '' );
	if ( 0 === $villeda_i ) {
		$villeda_views[] = array( 'id' => $villeda_img, 'cls' => 'vl-view-detail' );
	}
}
$villeda_main_alt = $villeda_img_ids ? (string) get_post_meta( $villeda_img_ids[0], '_wp_attachment_image_alt', true ) : '';

// A showcase piece (HANDOFF §2: jewelry and wedding, no price, not sold online): no price, stock chip or cart button.
$villeda_showcase = ! $villeda_product->is_purchasable() || '' === (string) $villeda_product->get_price();
$villeda_is_watch = has_term( 'relojes', 'product_cat', $villeda_id );
// Out of stock (Estados board, section 04): the photo greyed, no cart button, and the "Avísame cuando llegue" form instead.
$villeda_soldout = ! $villeda_showcase && ! $villeda_product->is_in_stock();
// Stock chip from WooCommerce; the merchandising badge from `_villeda_badge`.
if ( ! $villeda_product->is_in_stock() ) {
	$villeda_stock = array( 'vl-badge vl-badge--soldout stock out-of-stock', 'Agotado' );
} elseif ( $villeda_product->managing_stock() && $villeda_product->get_stock_quantity() <= (int) wc_get_low_stock_amount( $villeda_product ) ) {
	$villeda_stock = array( 'vl-badge vl-badge--low stock in-stock', 'Últimas piezas' );
} else {
	$villeda_stock = array( 'vl-badge vl-badge--stock stock in-stock', 'Disponible' );
}
$villeda_badge = villeda_product_badges()[ (string) get_post_meta( $villeda_id, '_villeda_badge', true ) ] ?? null;
if ( $villeda_badge && 'Últimas piezas' === $villeda_badge[1] && 'Últimas piezas' === $villeda_stock[1] ) {
	$villeda_badge = null; // already said by the stock chip
}

// Specifications: only when the product has attributes besides the brand.
$villeda_specs = array();
foreach ( $villeda_product->get_attributes() as $villeda_attr ) {
	if ( 'pa_marca' === $villeda_attr->get_name() || ! $villeda_attr->get_visible() ) {
		continue;
	}
	$villeda_values = $villeda_attr->is_taxonomy() ? wc_get_product_terms( $villeda_id, $villeda_attr->get_name(), array( 'fields' => 'names' ) ) : $villeda_attr->get_options();
	$villeda_specs[ wc_attribute_label( $villeda_attr->get_name(), $villeda_product ) ] = implode( ', ', $villeda_values );
}

// More from the brand, and related products.
$villeda_more = array();
if ( $villeda_bslug ) {
	$villeda_q    = new WP_Query(
		array(
			'post_type'      => 'product',
			'post_status'    => 'publish',
			'posts_per_page' => 4,
			'post__not_in'   => array( $villeda_id ),
			'orderby'        => array( 'menu_order' => 'ASC', 'title' => 'ASC' ),
			'tax_query'      => array( array( 'taxonomy' => 'pa_marca', 'field' => 'slug', 'terms' => $villeda_bslug ) ), // phpcs:ignore WordPress.DB.SlowDBQuery
		)
	);
	$villeda_more = array_values( array_filter( array_map( 'wc_get_product', $villeda_q->posts ) ) );
}
$villeda_related = array_values( array_filter( array_map( 'wc_get_product', wc_get_related_products( $villeda_id, 4 ) ) ) );

$villeda_svg = array(
	'zoom' => '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
	'bag'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
	'cal'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
	'wa'   => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>',
	'info' => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.4"/></svg>',
	'pin'  => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/></svg>',
);
$villeda_trust_icons = array(
	'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-2.5Z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>',
	'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="10" r="5.5"/><path d="m9.5 14.5-1.5 6 4-2 4 2-1.5-6"/></svg>',
	'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 8h11v8H3zM14 11h4l3 3v2h-7z"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/></svg>',
	'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>',
);
// "Avísame" form (view.js): POST /villeda/v1/leads, topic notify_me with this product.
$villeda_notify  = array(
	'api'     => untrailingslashit( rest_url( 'villeda/v1' ) ),
	'nonce'   => $villeda_soldout ? villeda_rest_nonce() : '', // Only the out-of-stock form needs it (in-stock pages stay cacheable).
	'product' => $villeda_id,
	'name'    => $villeda_product->get_name(),
	'sku'     => $villeda_sku,
	'source'  => get_permalink( $villeda_id ),
	'done'    => array(
		'title' => $villeda_a['notifyDoneTitle'],
		'text'  => $villeda_a['notifyDoneText'],
	),
);
$villeda_wrapper = get_block_wrapper_attributes( array( 'class' => 'vl-product-page' ) );
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-section" style="padding-top: var(--wp--preset--spacing--50)" data-vl-block="ficha-producto">
  <div class="vl-container vl-container--wide" style="display: grid; gap: 2rem">
    <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li><a href="<?php echo esc_url( $villeda_shop ); ?>">Relojes</a></li><?php if ( $villeda_brand ) : ?><li><a href="<?php echo esc_url( villeda_catalog_url( array( 'marca' => array( $villeda_bslug ) ) ) ); ?>"><?php echo esc_html( $villeda_brand ); ?></a></li><?php endif; ?><li aria-current="page"><?php echo esc_html( $villeda_sku ? $villeda_sku : $villeda_product->get_name() ); ?></li></ol></nav>
    <div class="vl-pdp product">
      <div>
        <div class="vl-gallery woocommerce-product-gallery">
          <div class="vl-gallery__thumbs" role="tablist" aria-label="Imágenes del producto">
<?php foreach ( $villeda_views as $villeda_i => $villeda_v ) : ?>
            <button class="vl-gallery__thumb" type="button" role="tab" aria-current="<?php echo 0 === $villeda_i ? 'true' : 'false'; ?>" aria-label="<?php echo esc_attr( 'Ver imagen ' . ( $villeda_i + 1 ) ); ?>" data-src="<?php echo esc_url( (string) wp_get_attachment_image_url( $villeda_v['id'], 'full' ) ); ?>" data-cls="<?php echo esc_attr( $villeda_v['cls'] ); ?>"><img src="<?php echo esc_url( (string) wp_get_attachment_image_url( $villeda_v['id'], 'thumbnail' ) ); ?>" alt="" class="<?php echo esc_attr( $villeda_v['cls'] ); ?>"></button>
<?php endforeach; ?>
          </div>
          <div>
            <div class="vl-gallery__main"<?php echo $villeda_soldout ? ' style="filter: grayscale(.6); opacity: .65"' : ''; ?>><?php if ( $villeda_img_ids ) : ?><img src="<?php echo esc_url( (string) wp_get_attachment_image_url( $villeda_img_ids[0], 'full' ) ); ?>" alt="<?php echo esc_attr( $villeda_main_alt ); ?>" class="" width="800" height="800"><?php endif; ?><span class="vl-gallery__hint"><?php echo $villeda_svg['zoom']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?> Pasa el cursor para ampliar</span></div>
            <div class="vl-gallery__dots" aria-hidden="true"><?php foreach ( $villeda_views as $villeda_i => $villeda_v ) : ?><span<?php echo 0 === $villeda_i ? ' class="is-active"' : ''; ?>></span><?php endforeach; ?></div>
          </div>
        </div>
      </div>
      <div class="vl-pdp__info summary entry-summary">
        <div class="vl-stack" style="gap: .6rem">
          <span class="vl-pdp__brand"><?php echo esc_html( $villeda_brand ); ?></span>
          <h1 class="vl-h1 product_title" style="font-size: clamp(2.25rem, 1.6rem + 2vw, 3.25rem)"><?php echo esc_html( $villeda_product->get_name() ); ?></h1>
          <span class="vl-meta"><?php echo esc_html( implode( ' · ', $villeda_meta ) ); ?></span>
        </div>
<?php if ( $villeda_showcase ) : ?>
        <p class="vl-pdp__ask vl-meta">Precio a consultar</p>
<?php else : ?>
        <div class="vl-stack" style="gap: .35rem">
          <p class="price vl-price vl-pdp__price"><?php echo wc_price( (float) $villeda_product->get_price() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price() returns escaped markup. ?></p>
          <p class="vl-pdp__installments"><?php echo esc_html( $villeda_a['installments'] ); ?></p>
        </div>
<?php endif; ?>
<?php if ( ! $villeda_showcase || $villeda_badge ) : ?>
        <div class="vl-row"><?php if ( ! $villeda_showcase ) : ?><span class="<?php echo esc_attr( $villeda_stock[0] ); ?>"><?php echo esc_html( $villeda_stock[1] ); ?></span><?php endif; ?><?php if ( $villeda_badge ) : ?><span class="<?php echo esc_attr( $villeda_badge[0] ); ?>"><?php echo esc_html( $villeda_badge[1] ); ?></span><?php endif; ?></div>
<?php endif; ?>
<?php if ( $villeda_soldout ) : ?>
        <form class="vl-notify" action="#" novalidate data-vl-config="<?php echo esc_attr( wp_json_encode( $villeda_notify ) ); ?>"><h3 class="vl-h3"><?php echo esc_html( $villeda_a['notifyTitle'] ); ?></h3><p class="vl-meta"><?php echo esc_html( $villeda_a['notifyText'] ); ?></p><div class="vl-field"><label class="vl-label" for="nt"><?php echo esc_html( $villeda_a['notifyLabel'] ); ?></label><input id="nt" name="contact" class="vl-input" autocomplete="email" placeholder="<?php echo esc_attr( $villeda_a['notifyPlaceholder'] ); ?>" required aria-required="true"></div><div class="vl-sr" aria-hidden="true"><label>No llenes este campo<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div><p class="vl-form-alert" role="alert" data-vl-alert hidden></p><button class="vl-btn" type="submit"><?php echo esc_html( $villeda_a['notifyButton'] ); ?></button></form>
        <a class="vl-link" href="<?php echo esc_url( $villeda_bslug ? villeda_catalog_url( array( 'marca' => array( $villeda_bslug ) ) ) : $villeda_shop ); ?>"><?php echo esc_html( $villeda_a['similarLabel'] ); ?></a>
<?php else : ?>
        <form class="cart vl-pdp__ctas" action="<?php echo esc_url( get_permalink( $villeda_id ) ); ?>" method="post" enctype="multipart/form-data">
<?php if ( ! $villeda_showcase ) : ?>
          <input type="hidden" name="quantity" value="1">
          <button class="vl-btn single_add_to_cart_button" type="submit" name="add-to-cart" value="<?php echo (int) $villeda_id; ?>"<?php echo $villeda_product->is_purchasable() && $villeda_product->is_in_stock() ? '' : ' disabled'; ?>><?php echo $villeda_svg['bag']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['cartLabel'] ); ?></button>
<?php endif; ?>
          <a class="vl-btn vl-btn--secondary" href="<?php echo esc_url( add_query_arg( 'producto', rawurlencode( $villeda_sku ), home_url( $villeda_a['bookUrl'] ) ) ); ?>"><?php echo $villeda_svg['cal']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['bookLabel'] ); ?></a>
          <a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( $villeda_wa ); ?>"><?php echo $villeda_svg['wa']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['waLabel'] ); ?></a>
        </form>
<?php endif; ?>
        <details class="vl-availability vl-pdp__details"><summary><span style="display: flex; gap: .75rem; align-items: center"><?php echo $villeda_svg['info']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?> <?php echo esc_html( $villeda_is_watch ? $villeda_a['detailsTitle'] : 'Detalles de la pieza' ); ?></span></summary><ul>
          <li><span>Marca</span><span><?php echo esc_html( $villeda_brand ); ?></span></li>
          <li><span>Referencia</span><span><?php echo esc_html( $villeda_sku ); ?></span></li>
<?php if ( $villeda_genders ) : ?>
          <li><span>Género</span><span><?php echo esc_html( implode( ' / ', $villeda_genders ) ); ?></span></li>
<?php endif; ?>
<?php if ( $villeda_styles ) : ?>
          <li><span>Categoría</span><span><?php echo esc_html( $villeda_styles[0] ); ?></span></li>
<?php endif; ?>
<?php foreach ( $villeda_specs as $villeda_k => $villeda_v ) : ?>
          <li><span><?php echo esc_html( $villeda_k ); ?></span><span><?php echo esc_html( $villeda_v ); ?></span></li>
<?php endforeach; ?>
        </ul></details>
        <details class="vl-availability"><summary><span style="display: flex; gap: .75rem; align-items: center"><?php echo $villeda_svg['pin']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?> <?php echo esc_html( $villeda_a['availabilityTitle'] ); ?></span><span class="vl-meta"><?php echo esc_html( $villeda_a['availabilityNote'] ); ?></span></summary><ul>
<?php foreach ( (array) $villeda_a['stores'] as $villeda_store ) : ?>
<?php $villeda_store_wa = 'https://wa.me/50253444405?text=' . rawurlencode( sprintf( 'Hola, ¿tienen disponible el %s %s en %s? Lo vi en el sitio web.', $villeda_brand, $villeda_sku, $villeda_store['name'] ?? '' ) ); ?>
          <li><span><?php echo esc_html( $villeda_store['name'] ?? '' ); ?></span><a class="vl-badge vl-badge--low" href="<?php echo esc_url( $villeda_store_wa ); ?>" aria-label="<?php echo esc_attr( 'Consultar disponibilidad en ' . ( $villeda_store['name'] ?? '' ) . ' por WhatsApp' ); ?>">Consultar</a></li>
<?php endforeach; ?>
        </ul></details>
        <ul class="vl-trust-mini">
<?php foreach ( array_values( (array) $villeda_a['trust'] ) as $villeda_i => $villeda_item ) : ?>
          <li><?php echo $villeda_trust_icons[ $villeda_i % 4 ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><span><b><?php echo esc_html( $villeda_item['title'] ?? '' ); ?></b><?php echo esc_html( $villeda_item['text'] ?? '' ); ?></span></li>
<?php endforeach; ?>
        </ul>
      </div>
    </div>
  </div>
</section>
<?php if ( $villeda_more ) : ?>
<section class="vl-section" data-vl-block="carrusel-productos">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_brand ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['brandTitle'] ); ?></h2></div><a class="vl-link" href="<?php echo esc_url( villeda_catalog_url( array( 'marca' => array( $villeda_bslug ) ) ) ); ?>">Ver todos</a></div>
    <ul class="vl-product-grid products"><?php foreach ( $villeda_more as $villeda_p ) { villeda_product_card( $villeda_p ); } ?></ul>
  </div>
</section>
<?php endif; ?>
<?php if ( $villeda_related ) : ?>
<section class="vl-section vl-section--sand" data-vl-block="carrusel-productos">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['relatedEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['relatedTitle'] ); ?></h2></div></div>
    <ul class="vl-product-grid products"><?php foreach ( $villeda_related as $villeda_p ) { villeda_product_card( $villeda_p ); } ?></ul>
  </div>
</section>
<?php endif; ?>
</div>
