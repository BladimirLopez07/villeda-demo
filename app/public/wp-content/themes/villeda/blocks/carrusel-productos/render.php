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
			villeda_product_card( $villeda_product ); // inc/product-card.php
			?>
		<?php endforeach; ?>
      </ul>
	<?php endif; ?>
    </div>
<?php endforeach; ?>
    <div style="display: flex; justify-content: center; margin-top: var(--wp--preset--spacing--50)"><a class="vl-btn vl-btn--secondary" href="<?php echo villeda_block_url( $villeda_a['ctaUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a></div>
  </div>
</section>
