<?php
/**
 * Carrusel de productos block (villeda/carrusel-productos): markup from the Home board (design/Main.dc.html).
 * One WAI-ARIA tab per tab attribute; every panel (a div[role=tabpanel] wrapping the board's ul.vl-product-grid: a ul cannot carry
 * role=tabpanel without failing axe "listitem") is rendered on the server (wc_get_products, menu_order), the first
 * visible and the rest `hidden`; view.js only switches them and drives the wishlist hearts. No AJAX.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'wc_get_products' ) ) {
	return;
}

$villeda_a    = $attributes;
$villeda_uid  = 'vl-feat-' . wp_unique_id();
$villeda_per  = max( 1, (int) ( $villeda_a['perTab'] ?? 4 ) );
$villeda_tabs = array_values( array_filter( (array) $villeda_a['tabs'], 'is_array' ) );

// `_villeda_badge` (step 3 replaces the placeholder values) -> board badge class and label.
$villeda_badges = array(
	'instore' => array( 'vl-badge vl-badge--instore', 'Pruébalo en tienda' ),
	'online'  => array( 'vl-badge vl-badge--online', 'Compra en línea' ),
	'nuevo'   => array( 'vl-badge vl-badge--new', 'Nuevo' ),
	'low'     => array( 'vl-badge vl-badge--low', 'Últimas piezas' ),
);

$villeda_heart = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20Z"/></svg>';

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'           => 'vl-section',
		'data-vl-block'   => 'carrusel-productos',
		'aria-labelledby' => 'feat-title',
	)
);

$villeda_panels = array();
foreach ( $villeda_tabs as $villeda_tab ) {
	$villeda_args = array(
		'status'  => 'publish',
		'limit'   => $villeda_per,
		'orderby' => 'menu_order',
		'order'   => 'ASC',
	);
	$villeda_slug = sanitize_title( $villeda_tab['source'] ?? '' );
	if ( 'etiqueta' === ( $villeda_tab['sourceType'] ?? '' ) ) {
		$villeda_args['tag'] = array( $villeda_slug );
	} else {
		$villeda_args['category'] = array( $villeda_slug );
	}
	$villeda_panels[] = '' === $villeda_slug ? array() : wc_get_products( $villeda_args );
}
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <div class="vl-product-tabs__head vl-reveal">
      <div style="display: grid; gap: 1rem"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p><h2 id="feat-title" class="vl-h2"><?php echo esc_html( $villeda_a['title'] ); ?></h2></div>
      <div class="vl-tabs" role="tablist" aria-label="<?php echo esc_attr( $villeda_a['tabsLabel'] ); ?>">
<?php foreach ( $villeda_tabs as $villeda_i => $villeda_tab ) : ?>
        <button class="vl-tabs__tab" type="button" role="tab" id="<?php echo esc_attr( $villeda_uid . '-tab-' . $villeda_i ); ?>" aria-controls="<?php echo esc_attr( $villeda_uid . '-panel-' . $villeda_i ); ?>" aria-selected="<?php echo 0 === $villeda_i ? 'true' : 'false'; ?>" tabindex="<?php echo 0 === $villeda_i ? '0' : '-1'; ?>"><?php echo esc_html( $villeda_tab['label'] ?? '' ); ?></button>
<?php endforeach; ?>
      </div>
    </div>
<?php foreach ( $villeda_tabs as $villeda_i => $villeda_tab ) : ?>
<?php
	$villeda_panel_attrs = 'id="' . esc_attr( $villeda_uid . '-panel-' . $villeda_i ) . '" role="tabpanel" aria-labelledby="' . esc_attr( $villeda_uid . '-tab-' . $villeda_i ) . '"' . ( 0 === $villeda_i ? '' : ' hidden' );
	?>
    <div <?php echo $villeda_panel_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts. ?>>
	<?php if ( empty( $villeda_panels[ $villeda_i ] ) ) : ?>
      <p class="vl-lead"><?php echo esc_html( $villeda_a['emptyMessage'] ); ?></p>
	<?php else : ?>
      <ul class="vl-product-grid products columns-4">
		<?php
		foreach ( $villeda_panels[ $villeda_i ] as $villeda_product ) :
			$villeda_id    = $villeda_product->get_id();
			$villeda_title = $villeda_product->get_name();
			$villeda_brand = wp_get_post_terms( $villeda_id, 'pa_marca', array( 'fields' => 'names' ) );
			$villeda_brand = is_wp_error( $villeda_brand ) || empty( $villeda_brand ) ? '' : $villeda_brand[0];
			$villeda_img   = $villeda_product->get_image_id();
			$villeda_src   = $villeda_img ? wp_get_attachment_image_url( $villeda_img, 'full' ) : '';
			$villeda_alt   = $villeda_img ? (string) get_post_meta( $villeda_img, '_wp_attachment_image_alt', true ) : '';
			$villeda_url   = get_permalink( $villeda_id );
			$villeda_badge = $villeda_badges[ (string) get_post_meta( $villeda_id, '_villeda_badge', true ) ] ?? null;
			?>
      <li class="vl-product-card product type-product">
        <div class="vl-product-card__media">
          <a class="woocommerce-LoopProduct-link" href="<?php echo esc_url( $villeda_url ); ?>" aria-label="<?php echo esc_attr( trim( $villeda_brand . ' ' . $villeda_title ) ); ?>">
            <img class="vl-product-card__img--main" src="<?php echo esc_url( $villeda_src ); ?>" alt="<?php echo esc_attr( $villeda_alt ); ?>" width="800" height="800">
            <img class="vl-product-card__img--alt" src="<?php echo esc_url( $villeda_src ); ?>" alt="" width="800" height="800">
          </a>
          <div class="vl-product-card__badges"><?php if ( $villeda_badge ) : ?><span class="<?php echo esc_attr( $villeda_badge[0] ); ?>"><?php echo esc_html( $villeda_badge[1] ); ?></span><?php endif; ?></div>
          <button class="vl-icon-btn vl-product-card__wish" type="button" aria-pressed="false" data-product-id="<?php echo (int) $villeda_id; ?>" aria-label="<?php echo esc_attr( 'Agregar ' . $villeda_title . ' a la lista de deseos' ); ?>"><?php echo $villeda_heart; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button>
          <button class="vl-product-card__quick" type="button" data-href="<?php echo esc_url( $villeda_url ); ?>">Vista rápida</button>
        </div>
        <div class="vl-product-card__body">
          <span class="vl-product-card__brand"><?php echo esc_html( $villeda_brand ); ?></span>
          <h3 class="vl-product-card__title woocommerce-loop-product__title"><a href="<?php echo esc_url( $villeda_url ); ?>"><?php echo esc_html( $villeda_title ); ?></a></h3>
          <span class="vl-product-card__ref">Ref. <?php echo esc_html( $villeda_product->get_sku() ); ?></span>
          <span class="price vl-price"><?php echo wc_price( (float) $villeda_product->get_price() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price() returns escaped markup (wp_kses_post would strip its <bdi>). ?></span>
        </div>
      </li>
		<?php endforeach; ?>
      </ul>
	<?php endif; ?>
    </div>
<?php endforeach; ?>
    <div style="display: flex; justify-content: center; margin-top: var(--wp--preset--spacing--50)"><a class="vl-btn vl-btn--secondary" href="<?php echo villeda_block_url( $villeda_a['ctaUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a></div>
  </div>
</section>
