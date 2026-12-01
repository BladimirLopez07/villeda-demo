<?php
/**
 * Historia block (villeda/historia): the /nuestra-historia/ page from the Historia board (design/Historia.dc.html):
 * page hero, timeline (a keyboard-focusable sideways scroll region), mission / vision / values, the family, the editorial
 * quote and the visit banner. No behaviour (the board has none): the timeline scrolls natively and its progress bar is CSS.
 * Years, names and photos in brackets are the board's placeholders (HANDOFF §7); they stay until Villeda confirms them.
 * Copy is block attributes; their defaults (block.json) are the board's.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

$villeda_title_lines = array_values( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $villeda_a['titleLines'] ) ), 'strlen' ) );
$villeda_value_icons = array(
	'<path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-2.5Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
	'<circle cx="12" cy="10" r="5.5"/><path d="m9.5 14.5-1.5 6 4-2 4 2-1.5-6"/>',
	'<path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20Z"/>',
);
?>
<div <?php echo get_block_wrapper_attributes( array( 'data-vl-block' => 'historia' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--light" style="padding-block: var(--wp--preset--spacing--70)" data-vl-block="hero-pagina">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page"><?php echo esc_html( get_the_title() ? get_the_title() : 'Nuestra historia' ); ?></li></ol></nav>
    <p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
    <h1 class="vl-display" style="max-width: 14ch"><?php foreach ( $villeda_title_lines as $villeda_line ) : ?><span class="vl-split"><span><?php echo wp_kses( $villeda_line, $villeda_em ); ?></span></span><?php endforeach; ?></h1>
    <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
  </div>
</section>
<section class="vl-section vl-section--dark vl-on-dark" style="padding-inline: 0" data-vl-block="linea-de-tiempo">
  <div class="vl-container vl-container--wide"><div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['timelineEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo wp_kses( $villeda_a['timelineTitle'], $villeda_em ); ?></h2></div><p class="vl-meta" style="color: #CFBFB0"><?php echo esc_html( $villeda_a['timelineHint'] ); ?></p></div></div>
  <div class="vl-timeline"><ol class="vl-timeline__track" tabindex="0" aria-label="<?php echo esc_attr( $villeda_a['timelineLabel'] ); ?>">
<?php foreach ( (array) $villeda_a['milestones'] as $villeda_m ) : ?>
    <li class="vl-timeline__item"><span class="vl-timeline__year"><?php echo esc_html( $villeda_m['year'] ?? '' ); ?></span><div class="vl-placeholder vl-timeline__photo"><?php echo esc_html( $villeda_a['photoLabel'] ); ?></div><h3 class="vl-h3"><?php echo esc_html( $villeda_m['title'] ?? '' ); ?></h3><p style="color: #CFBFB0"><?php echo esc_html( $villeda_m['text'] ?? '' ); ?></p></li>
<?php endforeach; ?>
  </ol><div class="vl-timeline__progress" aria-hidden="true"><span></span></div></div>
</section>
<section class="vl-section" data-vl-block="mision-vision-valores">
  <div class="vl-container vl-container--wide">
    <div class="vl-grid-2" style="align-items: start; margin-bottom: var(--wp--preset--spacing--60)">
      <div class="vl-stack vl-reveal"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['missionEyebrow'] ); ?></p><p class="vl-h3" style="font-weight: 400"><?php echo esc_html( $villeda_a['mission'] ); ?></p></div>
      <div class="vl-stack vl-reveal"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['visionEyebrow'] ); ?></p><p class="vl-h3" style="font-weight: 400"><?php echo esc_html( $villeda_a['vision'] ); ?></p></div>
    </div>
    <div class="vl-values vl-stagger">
<?php foreach ( array_values( (array) $villeda_a['values'] ) as $villeda_i => $villeda_v ) : ?>
      <article class="vl-value-card"><span class="vl-value-card__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><?php echo $villeda_value_icons[ $villeda_i % 3 ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG paths. ?></svg></span><h3 class="vl-h3"><?php echo esc_html( $villeda_v['title'] ?? '' ); ?></h3><p class="vl-meta"><?php echo esc_html( $villeda_v['text'] ?? '' ); ?></p></article>
<?php endforeach; ?>
    </div>
  </div>
</section>
<section class="vl-section vl-section--sand" data-vl-block="equipo">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['teamEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo wp_kses( $villeda_a['teamTitle'], $villeda_em ); ?></h2></div><p class="vl-meta" style="max-width: 40ch"><?php echo esc_html( $villeda_a['teamNote'] ); ?></p></div>
    <div class="vl-team vl-stagger">
<?php foreach ( (array) $villeda_a['team'] as $villeda_t ) : ?>
      <figure class="vl-stack" style="gap: .75rem"><div class="vl-placeholder vl-team__photo"><?php echo esc_html( $villeda_t['photo'] ?? '' ); ?></div><figcaption><b class="vl-h4"><?php echo esc_html( $villeda_t['name'] ?? '' ); ?></b><br><span class="vl-meta"><?php echo esc_html( $villeda_t['role'] ?? '' ); ?></span></figcaption></figure>
<?php endforeach; ?>
    </div>
  </div>
</section>
<section class="vl-section" data-vl-block="cita-editorial"><div class="vl-container"><p class="vl-quote vl-reveal"><?php echo esc_html( $villeda_a['quote'] ); ?></p></div></section>
<section class="vl-section" style="padding-top: 0" data-vl-block="banner-cta-visita"><div class="vl-container vl-container--wide"><div class="vl-cta-band vl-on-dark"><div class="vl-stack"><p class="vl-eyebrow"><?php echo esc_html( $villeda_a['ctaEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['ctaTitle'] ); ?></h2></div><a class="vl-btn vl-btn--light" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a></div></div></section>
</div>
