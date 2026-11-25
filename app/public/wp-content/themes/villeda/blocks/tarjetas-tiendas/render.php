<?php
/**
 * Tarjetas de tiendas block (villeda/tarjetas-tiendas): markup from the Home board (design/Main.dc.html).
 * Stores are block attributes (the board's three, HANDOFF §2 data); the Stores post type replaces this source in step 4.
 * The open/closed badge is computed here for the current time in America/Guatemala (10:00-20:00, no DST), so the page is right
 * without JS; view.js recomputes it in the browser.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

$villeda_tz = new DateTimeZone( 'America/Guatemala' );
/**
 * Filters the current time used for the stores' open/closed badge (tests set it; check 10).
 *
 * @param DateTimeImmutable $now Current time in America/Guatemala.
 */
$villeda_gt = apply_filters( 'villeda_now', new DateTimeImmutable( 'now', $villeda_tz ) );
if ( ! $villeda_gt instanceof DateTimeInterface ) {
	$villeda_gt = new DateTimeImmutable( 'now', $villeda_tz );
}
$villeda_gt   = ( new DateTimeImmutable( '@' . $villeda_gt->getTimestamp() ) )->setTimezone( $villeda_tz );
$villeda_hour = (int) $villeda_gt->format( 'G' );
$villeda_open = $villeda_hour >= 10 && $villeda_hour < 20;

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'           => 'vl-section vl-section--sand',
		'data-vl-block'   => 'tarjetas-tiendas',
		'aria-labelledby' => 'store-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <div class="vl-stores__head vl-reveal">
      <div style="display: grid; gap: 1rem"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p><h2 id="store-title" class="vl-h2"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2></div>
      <a class="vl-btn vl-btn--secondary" href="<?php echo villeda_block_url( $villeda_a['ctaUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a>
    </div>
    <div class="vl-stores__grid vl-stagger">
<?php
foreach ( (array) $villeda_a['stores'] as $villeda_s ) :
	$villeda_name = (string) ( $villeda_s['name'] ?? '' );
	$villeda_slug = sanitize_title( ! empty( $villeda_s['slug'] ) ? $villeda_s['slug'] : $villeda_name );
	$villeda_tel  = preg_replace( '/\D+/', '', (string) ( $villeda_s['tel'] ?? '' ) );
	?>
      <article class="vl-store-card">
        <div class="vl-store-card__map" role="img" aria-label="<?php echo esc_attr( 'Mapa de ubicación de ' . $villeda_name ); ?>"><span class="vl-store-card__pin"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3" fill="#302E29"/></svg></span></div>
        <div class="vl-store-card__body">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 1rem"><h3 class="vl-h3"><?php echo esc_html( $villeda_name ); ?></h3><span class="<?php echo $villeda_open ? 'vl-badge vl-badge--open' : 'vl-badge vl-badge--soldout'; ?>" data-vl-store-status><?php echo $villeda_open ? 'Abierto ahora' : 'Cerrado · abre 10:00'; ?></span></div>
          <p class="vl-store-card__row"><?php echo esc_html( $villeda_s['address'] ?? '' ); ?></p>
          <p class="vl-store-card__row"><?php echo esc_html( $villeda_s['hours'] ?? '' ); ?></p>
          <p class="vl-store-card__row"><a href="<?php echo esc_url( 'tel:+502' . $villeda_tel, array( 'tel' ) ); ?>">PBX <?php echo esc_html( $villeda_s['phone'] ?? '' ); ?></a></p>
          <div class="vl-store-card__actions"><a class="vl-btn vl-btn--sm" href="<?php echo esc_url( home_url( '/agendar-cita/?tienda=' . $villeda_slug ) ); ?>">Agendar en esta tienda</a><a class="vl-link" href="<?php echo esc_url( 'https://waze.com/ul?q=' . rawurlencode( (string) ( $villeda_s['waze'] ?? '' ) ) . '&navigate=yes' ); ?>" target="_blank" rel="noopener">Cómo llegar con Waze</a></div>
        </div>
      </article>
<?php endforeach; ?>
    </div>
  </div>
</section>
