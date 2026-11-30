<?php
/**
 * Boda y compromiso block (villeda/boda-y-compromiso): the /boda-y-compromiso/ page from the Boda board
 * (design/Boda.dc.html): split dark hero, "El camino" steps, the two tiles (anillos / argollas) with WhatsApp, the real
 * wedding showcase pieces (category `boda-y-compromiso`, "search only", no price; inc/showcase.php; not on the board, see
 * block.json), the 4 C guide, the private-appointment form and the FAQ accordion.
 * The form is a summary request, not a booking: view.js posts it to villeda-core's POST /villeda/v1/leads (topic
 * `wedding`, the choices in `answers`) with the REST nonce and the honeypot, and shows Spanish errors and the confirmation.
 * Stores come from the `vl_store` post type (active ones, menu order), as on /tiendas/.
 * Copy is block attributes; their defaults (block.json) are the board's.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

$villeda_lines = static function ( $text ) {
	return array_values( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $text ) ), 'strlen' ) );
};

// ---- Stores (names for the select) ----------------------------------------------------------------------------------
$villeda_stores = array();
if ( function_exists( 'villeda_core_store_data' ) ) {
	foreach ( get_posts(
		array(
			'post_type'      => 'vl_store',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'orderby'        => 'menu_order title',
			'order'          => 'ASC',
		)
	) as $villeda_post ) {
		$villeda_d = villeda_core_store_data( $villeda_post );
		if ( $villeda_d && $villeda_d['active'] ) {
			$villeda_stores[] = $villeda_d['name'];
		}
	}
}

$villeda_today = function_exists( 'villeda_core_format' ) ? villeda_core_format( villeda_core_now() ) : wp_date( 'Y-m-d', null, new DateTimeZone( 'America/Guatemala' ) );
$villeda_texts = array(
	'message' => $villeda_a['pieceMessage'],
	'note'    => $villeda_a['pieceNote'],
	'button'  => $villeda_a['pieceLabel'],
);
$villeda_items = villeda_showcase_products( 'boda-y-compromiso' );

$villeda_config = array(
	'api'    => esc_url_raw( rest_url( 'villeda/v1' ) ),
	'nonce'  => wp_create_nonce( 'wp_rest' ),
	'source' => esc_url_raw( home_url( '/boda-y-compromiso/' ) ),
	'confirm' => array(
		'title' => $villeda_a['confirmTitle'],
		'text'  => $villeda_a['confirmText'],
	),
	'wa'     => array(
		'label' => $villeda_a['waLabel'],
		'url'   => villeda_wa_url( $villeda_a['waMessage'] ),
	),
);

$villeda_trust_icons = array(
	'<circle cx="12" cy="14.5" r="6"/><path d="m9.5 4 2.5 4 2.5-4-2.5-1.5Z"/>',
	'<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
	'<path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-2.5Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
	'<path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/>',
);
$villeda_roman = array( 'i.', 'ii.', 'iii.', 'iv.', 'v.', 'vi.', 'vii.', 'viii.' );

$villeda_wrapper = get_block_wrapper_attributes( array( 'data-vl-block' => 'boda-y-compromiso' ) );
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--split vl-on-dark" data-vl-block="hero-editorial-split">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <div class="vl-page-hero__copy">
      <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></li></ol></nav>
      <p class="vl-eyebrow vl-eyebrow--rule vl-fade-in"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
      <h1 class="vl-display" style="font-size: clamp(3rem, 1.6rem + 4.6vw, 6rem)"><span class="vl-split"><span><?php echo esc_html( $villeda_a['titleLine1'] ); ?></span></span> <span class="vl-split"><span><?php echo esc_html( $villeda_a['titleLine2'] ); ?></span></span> <span class="vl-split"><span><em><?php echo esc_html( $villeda_a['titleLine3'] ); ?></em></span></span></h1>
      <p class="vl-lead vl-fade-in" style="animation-delay: 500ms"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
      <div class="vl-row vl-fade-in" style="animation-delay: 700ms"><a class="vl-btn vl-btn--light" href="#cita"><?php echo esc_html( $villeda_a['primaryLabel'] ); ?></a><a class="vl-btn vl-btn--ghost" href="#guia"><?php echo esc_html( $villeda_a['secondaryLabel'] ); ?></a></div>
    </div>
    <div class="vl-page-hero__media"><img src="<?php echo villeda_block_image_src( $villeda_a['heroImage'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_a['heroImage']['alt'] ?? '' ); ?>"><span class="vl-page-hero__frame" aria-hidden="true"></span></div>
  </div>
</section>
<section class="vl-section" data-vl-block="recorrido-pasos">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head vl-reveal"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['stepsEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo wp_kses( $villeda_a['stepsTitle'], $villeda_em ); ?></h2></div></div>
    <ol class="vl-feature-list vl-stagger">
<?php foreach ( array_values( (array) $villeda_a['steps'] ) as $villeda_i => $villeda_step ) : ?>
      <li><span class="vl-feature-list__n"><?php echo esc_html( $villeda_roman[ $villeda_i ] ?? ( $villeda_i + 1 ) . '.' ); ?></span><h3 class="vl-h3"><?php echo esc_html( $villeda_step['title'] ?? '' ); ?></h3><p class="vl-meta"><?php echo esc_html( $villeda_step['text'] ?? '' ); ?></p></li>
<?php endforeach; ?>
    </ol>
  </div>
</section>
<section class="vl-section vl-section--sand" data-vl-block="categorias-visuales">
  <div class="vl-container vl-container--wide vl-grid-2" style="align-items: start">
<?php foreach ( array_values( (array) $villeda_a['tiles'] ) as $villeda_i => $villeda_t ) : ?>
    <div class="vl-tile vl-reveal"<?php echo 1 === $villeda_i ? ' style="margin-top: 6rem"' : ''; ?>><div class="vl-media vl-media--4x5"><img src="<?php echo villeda_block_image_src( $villeda_t['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_t['image']['alt'] ?? '' ); ?>"></div><div class="vl-tile__body"><p class="vl-eyebrow"><?php echo esc_html( $villeda_t['eyebrow'] ?? '' ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_t['title'] ?? '' ); ?></h2><p class="vl-meta"><?php echo esc_html( $villeda_t['text'] ?? '' ); ?></p><div class="vl-row" style="margin-top: .5rem"><a class="vl-btn vl-btn--whatsapp vl-btn--sm" href="<?php echo esc_url( villeda_wa_url( $villeda_t['waMessage'] ?? '' ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_t['waLabel'] ?? '' ); ?></a><a class="vl-link" href="#cita"><?php echo esc_html( $villeda_t['linkLabel'] ?? '' ); ?></a></div></div></div>
<?php endforeach; ?>
  </div>
</section>
<?php if ( $villeda_items ) : ?>
<section class="vl-section" data-vl-block="vitrina-boda">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['piecesEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo wp_kses( $villeda_a['piecesTitle'], $villeda_em ); ?></h2></div><p class="vl-meta" style="max-width: 44ch"><?php echo esc_html( $villeda_a['piecesText'] ); ?></p></div>
    <ul class="vl-product-grid vl-stagger">
<?php foreach ( $villeda_items as $villeda_p ) : ?>
<?php villeda_jewel_card( $villeda_p, villeda_showcase_material( $villeda_p, 'boda-y-compromiso' ), $villeda_texts ); ?>
<?php endforeach; ?>
    </ul>
  </div>
</section>
<?php endif; ?>
<section class="vl-section vl-section--dark vl-on-dark" id="guia" data-vl-block="guia-diamantes">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head vl-reveal"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['guideEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo wp_kses( $villeda_a['guideTitle'], $villeda_em ); ?></h2></div><p class="vl-lead" style="max-width: 46ch"><?php echo esc_html( $villeda_a['guideLead'] ); ?></p></div>
    <div class="vl-guide vl-stagger">
<?php foreach ( (array) $villeda_a['guide'] as $villeda_g ) : ?>
      <div class="vl-guide__item"><b><?php echo esc_html( $villeda_g['title'] ?? '' ); ?></b><p><?php echo esc_html( $villeda_g['text'] ?? '' ); ?></p></div>
<?php endforeach; ?>
    </div>
<?php if ( '' !== trim( (string) $villeda_a['guideLinkUrl'] ) ) : ?>
    <div class="vl-row" style="margin-top: 2.5rem"><a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['guideLinkUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['guideLinkLabel'] ); ?></a></div>
<?php endif; ?>
  </div>
</section>
<section class="vl-section" id="cita" data-vl-block="formulario-cita-privada">
  <div class="vl-container vl-container--wide vl-grid-2" style="align-items: start">
    <div class="vl-stack vl-stack--lg vl-reveal"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['formEyebrow'] ); ?></p><h2 class="vl-h1"><?php echo wp_kses( $villeda_a['formTitle'], $villeda_em ); ?></h2><p class="vl-lead"><?php echo esc_html( $villeda_a['formLead'] ); ?></p>
      <ul class="vl-trust-mini" style="border: 0; padding: 0">
<?php foreach ( array_values( (array) $villeda_a['trust'] ) as $villeda_i => $villeda_tr ) : ?>
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><?php echo $villeda_trust_icons[ $villeda_i % 4 ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG paths. ?></svg><span><b><?php echo esc_html( $villeda_tr['title'] ?? '' ); ?></b><?php echo esc_html( $villeda_tr['text'] ?? '' ); ?></span></li>
<?php endforeach; ?>
      </ul>
    </div>
    <div data-vl-config="<?php echo esc_attr( wp_json_encode( $villeda_config ) ); ?>">
    <form class="vl-booking__summary" style="position: static; padding: 2.25rem" action="#" novalidate>
      <div class="vl-form-grid">
        <div class="vl-field"><label class="vl-label" for="bn">Nombre</label><input id="bn" name="name" class="vl-input" autocomplete="name" required aria-required="true"></div>
        <div class="vl-field"><label class="vl-label" for="bw">WhatsApp</label><input id="bw" name="whatsapp" class="vl-input" type="tel" autocomplete="tel" required aria-required="true"></div>
        <div class="vl-field"><label class="vl-label" for="bt">Tienda</label><select id="bt" name="store" class="vl-select">
<?php foreach ( $villeda_stores as $villeda_s ) : ?>
          <option><?php echo esc_html( $villeda_s ); ?></option>
<?php endforeach; ?>
        </select></div>
        <div class="vl-field"><label class="vl-label" for="bf">Fecha preferida</label><input id="bf" name="date" class="vl-input" type="date" min="<?php echo esc_attr( $villeda_today ); ?>"></div>
        <div class="vl-field is-full"><label class="vl-label" for="bi">Me interesa</label><select id="bi" name="interest" class="vl-select">
<?php foreach ( $villeda_lines( $villeda_a['interestOptions'] ) as $villeda_o ) : ?>
          <option><?php echo esc_html( $villeda_o ); ?></option>
<?php endforeach; ?>
        </select></div>
        <div class="vl-field is-full"><label class="vl-label" for="bp">Presupuesto aproximado</label><select id="bp" name="budget" class="vl-select">
<?php foreach ( $villeda_lines( $villeda_a['budgetOptions'] ) as $villeda_o ) : ?>
          <option><?php echo esc_html( $villeda_o ); ?></option>
<?php endforeach; ?>
        </select></div>
        <div class="vl-sr" aria-hidden="true"><label>No llenes este campo<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      </div>
      <p class="vl-form-alert" role="alert" data-vl-alert hidden></p>
      <button class="vl-btn vl-btn--block" type="submit"><?php echo esc_html( $villeda_a['submitLabel'] ); ?></button>
      <a class="vl-btn vl-btn--whatsapp vl-btn--block" href="<?php echo esc_url( villeda_wa_url( $villeda_a['waMessage'] ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['waLabel'] ); ?></a>
    </form>
    </div>
  </div>
</section>
<section class="vl-section vl-section--sand" data-vl-block="acordeon-faq">
  <div class="vl-container" style="max-width: 920px">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['faqEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['faqTitle'] ); ?></h2></div></div>
    <div class="vl-faq">
<?php foreach ( array_values( (array) $villeda_a['faq'] ) as $villeda_i => $villeda_q ) : ?>
      <details<?php echo 0 === $villeda_i ? ' open' : ''; ?>><summary><?php echo esc_html( $villeda_q['question'] ?? '' ); ?> <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></summary><div class="vl-faq__answer"><p><?php echo esc_html( $villeda_q['answer'] ?? '' ); ?></p></div></details>
<?php endforeach; ?>
    </div>
  </div>
</section>
</div>
