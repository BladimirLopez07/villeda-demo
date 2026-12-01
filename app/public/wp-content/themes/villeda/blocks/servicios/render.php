<?php
/**
 * Servicios block (villeda/servicios): the /servicios/ page from the Servicios board (design/Servicios.dc.html): page hero,
 * the five services with time and price, the closing "Agenda tu servicio" card, "Cómo funciona" (4 steps) and the visit
 * banner with its WhatsApp message. No behaviour (the board has none).
 * Times and prices in brackets are the board's placeholders (HANDOFF §7: service prices and times are still to confirm).
 * Copy is block attributes; their defaults (block.json) are the board's.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

$villeda_clock = '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>';
$villeda_icons = array(
	$villeda_clock,
	'<rect x="3.5" y="8" width="15" height="8" rx="1.5"/><path d="M20.5 11v2M6.5 11v2M9.5 11v2"/>',
	'<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2 18 18M6 18l1.8-1.8M16.2 7.8 18 6"/>',
	'<path d="M12 3.5l1.8 5.2L19 10.5l-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8Z"/>',
	'<path d="M5 19l1-4L16 5l3 3L9 18l-4 1Z"/><path d="M14 7l3 3"/>',
);
?>
<div <?php echo get_block_wrapper_attributes( array( 'data-vl-block' => 'servicios-pagina' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--light" style="padding-block: var(--wp--preset--spacing--70)" data-vl-block="hero-pagina">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page">Servicios</li></ol></nav>
    <p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
    <h1 class="vl-h1" style="max-width: 16ch"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h1>
    <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
  </div>
</section>
<section class="vl-section" data-vl-block="servicios"><div class="vl-container vl-container--wide"><div class="vl-services vl-stagger">
<?php foreach ( array_values( (array) $villeda_a['services'] ) as $villeda_i => $villeda_s ) : ?>
<article class="vl-service-card"><span class="vl-value-card__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><?php echo $villeda_icons[ $villeda_i % 5 ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG paths. ?></svg></span><h2 class="vl-h3"><?php echo esc_html( $villeda_s['title'] ?? '' ); ?></h2><p class="vl-meta"><?php echo esc_html( $villeda_s['text'] ?? '' ); ?></p><div class="vl-service-card__meta"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><?php echo $villeda_clock; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG paths. ?></svg> <?php echo esc_html( $villeda_s['time'] ?? '' ); ?></span><span><?php echo esc_html( $villeda_s['price'] ?? '' ); ?></span></div></article>
<?php endforeach; ?>
<article class="vl-service-card vl-service-card--cta vl-on-dark"><p class="vl-eyebrow"><?php echo esc_html( $villeda_a['cardEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['cardTitle'] ); ?></h2><a class="vl-btn vl-btn--light" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>"><?php echo esc_html( $villeda_a['cardLabel'] ); ?></a></article>
</div></div></section>
<section class="vl-section vl-section--sand" data-vl-block="recorrido-pasos">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['stepsEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['stepsTitle'] ); ?></h2></div></div>
    <ol class="vl-feature-list vl-stagger">
<?php foreach ( (array) $villeda_a['steps'] as $villeda_st ) : ?>
      <li><span class="vl-feature-list__n"><?php echo esc_html( $villeda_st['n'] ?? '' ); ?></span><h3 class="vl-h3"><?php echo esc_html( $villeda_st['title'] ?? '' ); ?></h3><p class="vl-meta"><?php echo esc_html( $villeda_st['text'] ?? '' ); ?></p></li>
<?php endforeach; ?>
    </ol>
  </div>
</section>
<section class="vl-section" data-vl-block="banner-cta-visita"><div class="vl-container vl-container--wide"><div class="vl-cta-band vl-on-dark"><div class="vl-stack"><p class="vl-eyebrow"><?php echo esc_html( $villeda_a['ctaEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['ctaTitle'] ); ?></h2></div><div class="vl-row"><a class="vl-btn vl-btn--light" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a><a class="vl-btn vl-btn--ghost" href="<?php echo esc_url( villeda_wa_url( $villeda_a['waMessage'] ) ); ?>"><?php echo esc_html( $villeda_a['waLabel'] ); ?></a></div></div></div></section>
</div>
