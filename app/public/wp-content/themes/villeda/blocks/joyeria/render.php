<?php
/**
 * Joyería block (villeda/joyeria): the /joyeria/ page from the Joyería board (design/Joyeria.dc.html): split hero, info
 * strip, the Oro / Plata / Diamantes areas, the showcase ("Algunas de nuestras piezas") and the two banners.
 * The showcase lists the real pieces of the `joyeria` product category (and children) that are "search only": no price,
 * not purchasable; each has a "Me interesa" WhatsApp link (inc/showcase.php). The child pages /joyeria/oro/, /plata/ and
 * /diamantes/ use the same block and open with that material selected (the chip, and the other pieces hidden); view.js
 * does the filtering in the browser, the server renders the same state so the page is right without JS.
 * Copy is block attributes; their defaults (block.json) are the board's.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

$villeda_tiles = array_values( array_filter( (array) $villeda_a['tiles'], 'is_array' ) );

// Selected material: the slug of a child page of /joyeria/ (oro, plata, diamantes) that matches one of the areas.
$villeda_selected = '';
$villeda_page     = get_queried_object();
if ( $villeda_page instanceof WP_Post && $villeda_page->post_parent ) {
	foreach ( $villeda_tiles as $villeda_t ) {
		if ( ( $villeda_t['material'] ?? '' ) === $villeda_page->post_name ) {
			$villeda_selected = $villeda_page->post_name;
		}
	}
}

$villeda_texts = array(
	'message' => $villeda_a['pieceMessage'],
	'note'    => $villeda_a['pieceNote'],
	'button'  => $villeda_a['pieceLabel'],
);
$villeda_items = array();
foreach ( villeda_showcase_products( 'joyeria' ) as $villeda_p ) {
	$villeda_items[] = array( $villeda_p, villeda_showcase_material( $villeda_p, 'joyeria' ) );
}

$villeda_icons = array(
	'<path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/>',
	'<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
	'<circle cx="12" cy="10" r="5.5"/><path d="m9.5 14.5-1.5 6 4-2 4 2-1.5-6"/>',
);

$villeda_wrapper = get_block_wrapper_attributes( array( 'data-vl-block' => 'joyeria' ) );
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--split vl-page-hero--light" data-vl-block="hero-editorial-split">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <div class="vl-page-hero__copy">
      <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></li></ol></nav>
      <p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
      <h1 class="vl-display" style="font-size: clamp(3rem, 1.6rem + 4.6vw, 6rem)"><span class="vl-split"><span><?php echo esc_html( $villeda_a['titleLine1'] ); ?></span></span> <span class="vl-split"><span><em><?php echo esc_html( $villeda_a['titleLine2'] ); ?></em></span></span></h1>
      <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
      <div class="vl-row"><a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( villeda_wa_url( $villeda_a['waMessage'] ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['waLabel'] ); ?></a><a class="vl-btn vl-btn--secondary" href="#vitrina"><?php echo esc_html( $villeda_a['seeLabel'] ); ?></a></div>
    </div>
    <div class="vl-page-hero__media"><img src="<?php echo villeda_block_image_src( $villeda_a['heroImage'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_a['heroImage']['alt'] ?? '' ); ?>"><span class="vl-page-hero__frame" style="border-color: rgba(48,46,41,.15)" aria-hidden="true"></span></div>
  </div>
</section>
<section style="padding-block: var(--wp--preset--spacing--40)" data-vl-block="como-comprar-joyeria"><div class="vl-container vl-container--wide"><div class="vl-info-strip">
<?php foreach ( array_values( (array) $villeda_a['infoItems'] ) as $villeda_i => $villeda_info ) : ?>
  <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><?php echo $villeda_icons[ $villeda_i % 3 ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG paths. ?></svg><span><b class="vl-h4"><?php echo esc_html( $villeda_info['title'] ?? '' ); ?></b><br><span class="vl-meta"><?php echo esc_html( $villeda_info['text'] ?? '' ); ?></span></span></div>
<?php endforeach; ?>
</div></div></section>
<section class="vl-section" style="padding-top: var(--wp--preset--spacing--50)" data-vl-block="joyeria-material"><div class="vl-container vl-container--wide"><div class="vl-grid-3 vl-stagger">
<?php foreach ( $villeda_tiles as $villeda_t ) : ?>
  <div class="vl-tile"><div class="vl-media vl-media--4x5"><img src="<?php echo villeda_block_image_src( $villeda_t['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_t['image']['alt'] ?? '' ); ?>"></div><div class="vl-tile__body"><h2 class="vl-h2"><?php echo esc_html( $villeda_t['title'] ?? '' ); ?></h2><p class="vl-meta"><?php echo esc_html( $villeda_t['meta'] ?? '' ); ?></p><div class="vl-row" style="margin-top: .5rem"><a class="vl-btn vl-btn--whatsapp vl-btn--sm" href="<?php echo esc_url( villeda_wa_url( $villeda_t['waMessage'] ?? '' ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_t['waLabel'] ?? '' ); ?></a><a class="vl-link" href="#vitrina" data-vl-material="<?php echo esc_attr( $villeda_t['material'] ?? '' ); ?>"><?php echo esc_html( $villeda_t['linkLabel'] ?? 'Ver piezas' ); ?></a></div></div></div>
<?php endforeach; ?>
</div></div></section>
<section class="vl-section vl-section--sand" id="vitrina" data-vl-block="vitrina-joyeria">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['vitrinaEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo wp_kses( $villeda_a['vitrinaTitle'], $villeda_em ); ?></h2></div><p class="vl-meta" style="max-width: 44ch"><?php echo esc_html( $villeda_a['vitrinaText'] ); ?></p></div>
<?php if ( $villeda_items ) : ?>
    <div class="vl-row" role="group" aria-label="<?php echo esc_attr( $villeda_a['filtersLabel'] ); ?>" style="gap: .4rem; margin-bottom: 2rem">
      <button class="vl-chip<?php echo '' === $villeda_selected ? ' is-active' : ''; ?>" type="button" aria-pressed="<?php echo '' === $villeda_selected ? 'true' : 'false'; ?>" data-vl-filter=""><?php echo esc_html( $villeda_a['allLabel'] ); ?></button>
<?php foreach ( $villeda_tiles as $villeda_t ) : ?>
<?php $villeda_on = ( $villeda_t['material'] ?? '' ) === $villeda_selected; ?>
      <button class="vl-chip<?php echo $villeda_on ? ' is-active' : ''; ?>" type="button" aria-pressed="<?php echo $villeda_on ? 'true' : 'false'; ?>" data-vl-filter="<?php echo esc_attr( $villeda_t['material'] ?? '' ); ?>"><?php echo esc_html( $villeda_t['title'] ?? '' ); ?></button>
<?php endforeach; ?>
    </div>
    <ul class="vl-product-grid vl-stagger" aria-live="polite">
<?php foreach ( $villeda_items as $villeda_row ) : ?>
<?php villeda_jewel_card( $villeda_row[0], $villeda_row[1], $villeda_texts, '' !== $villeda_selected && $villeda_row[1]['slug'] !== $villeda_selected ); ?>
<?php endforeach; ?>
    </ul>
<?php else : ?>
    <p class="vl-meta"><?php echo esc_html( $villeda_a['emptyText'] ); ?></p>
<?php endif; ?>
  </div>
</section>
<section class="vl-section" style="padding-block: var(--wp--preset--spacing--60)" data-vl-block="banner-whatsapp"><div class="vl-container vl-container--wide">
  <div class="vl-wa-cta"><span class="vl-wa-cta__icon"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></span><div class="vl-stack" style="gap: .35rem"><h2 class="vl-h3"><?php echo esc_html( $villeda_a['ctaTitle'] ); ?></h2><p class="vl-meta"><?php echo esc_html( $villeda_a['ctaText'] ); ?></p></div><a class="vl-btn" href="<?php echo esc_url( villeda_wa_url( $villeda_a['ctaMessage'] ) ); ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a></div>
</div></section>
<section class="vl-section" style="padding-top: 0" data-vl-block="banner-cta-visita"><div class="vl-container vl-container--wide"><div class="vl-cta-band vl-on-dark"><div class="vl-stack"><p class="vl-eyebrow"><?php echo esc_html( $villeda_a['visitEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['visitTitle'] ); ?></h2><p style="color: #CFBFB0"><?php echo esc_html( $villeda_a['visitText'] ); ?></p></div><a class="vl-btn vl-btn--light" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>"><?php echo esc_html( $villeda_a['visitLabel'] ); ?></a></div></div></section>
</div>
