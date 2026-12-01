<?php
/**
 * Regalos block (villeda/regalos): the /regalos/ page from the Regalos board (design/Regalos.dc.html): split dark hero
 * with the season tabs, "Por presupuesto", "¿Para quién es?", "Relojes para regalar" (real watches through
 * villeda_product_card()), the jewelry-gift guide and the gift services.
 * Seasons: the first is rendered on the server; view.js (tabs, board DCLogic `pick`) swaps eyebrow, h1, lead and image
 * from data-vl-seasons. The guide ("¿Prefieres regalar joyería?") has two selects (who, budget) that fill the board's
 * "Es para: ___ · Presupuesto: ___" WhatsApp message; unanswered stays "___". /regalos/?para=ella|el preselects "Es para".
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

$villeda_seasons = array_values( array_filter( (array) $villeda_a['seasons'], 'is_array' ) );
$villeda_first   = $villeda_seasons[0] ?? array( 'label' => '', 'title' => '', 'sub' => '', 'image' => array() );
$villeda_data    = array();
foreach ( $villeda_seasons as $villeda_s ) {
	$villeda_data[] = array(
		'id'    => (string) ( $villeda_s['id'] ?? '' ),
		'label' => (string) ( $villeda_s['label'] ?? '' ),
		'title' => (string) ( $villeda_s['title'] ?? '' ),
		'sub'   => (string) ( $villeda_s['sub'] ?? '' ),
		'img'   => html_entity_decode( villeda_block_image_src( $villeda_s['image'] ?? array() ), ENT_QUOTES ),
		'alt'   => (string) ( $villeda_s['image']['alt'] ?? '' ),
	);
}

$villeda_who     = $villeda_lines( $villeda_a['whoOptions'] );
$villeda_budgets = $villeda_lines( $villeda_a['budgetOptions'] );
// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only preselection from the URL (home links).
$villeda_para = isset( $_GET['para'] ) ? sanitize_key( wp_unslash( $_GET['para'] ) ) : '';
$villeda_pick = array( 'ella' => 0, 'el' => 1 )[ $villeda_para ] ?? -1;
$villeda_pick = isset( $villeda_who[ $villeda_pick ] ) ? $villeda_pick : -1;
$villeda_msg  = static function ( $para, $budget ) use ( $villeda_a ) {
	return strtr( $villeda_a['ctaMessage'], array( '{para}' => '' !== $para ? $para : '___', '{presupuesto}' => '' !== $budget ? $budget : '___' ) );
};
$villeda_cta  = array(
	'template' => $villeda_a['ctaMessage'],
	'base'     => 'https://wa.me/50253444405?text=',
);

$villeda_watches = function_exists( 'wc_get_products' ) ? wc_get_products(
	array(
		'status'  => 'publish',
		'limit'   => 4,
		'category' => array( 'relojes' ),
		'orderby' => 'menu_order',
		'order'   => 'ASC',
	)
) : array();

$villeda_svc_icons = array(
	'<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18M12 9v11M12 9c-1.5-3-5-4-5-1.5S10 9 12 9Zm0 0c1.5-3 5-4 5-1.5S14 9 12 9Z"/>',
	'<circle cx="12" cy="10" r="5.5"/><path d="m9.5 14.5-1.5 6 4-2 4 2-1.5-6"/>',
	'<path d="M3 8h11v8H3zM14 11h4l3 3v2h-7z"/><circle cx="7" cy="17.5" r="1.6"/>',
);

$villeda_wrapper = get_block_wrapper_attributes( array( 'data-vl-block' => 'regalos', 'data-vl-seasons' => wp_json_encode( $villeda_data ) ) );
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--split vl-on-dark" data-vl-block="guia-regalos-temporada">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <div class="vl-page-hero__copy">
      <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page">Regalos</li></ol></nav>
      <div class="vl-tabs" role="tablist" aria-label="<?php echo esc_attr( $villeda_a['seasonsLabel'] ); ?>" style="width: 100%" data-vl-tabs hidden>
<?php foreach ( $villeda_data as $villeda_i => $villeda_s ) : ?>
        <button class="vl-tabs__tab" type="button" role="tab" aria-selected="<?php echo 0 === $villeda_i ? 'true' : 'false'; ?>"<?php echo 0 === $villeda_i ? '' : ' tabindex="-1"'; ?> data-vl-season="<?php echo (int) $villeda_i; ?>"><?php echo esc_html( $villeda_s['label'] ); ?></button>
<?php endforeach; ?>
      </div>
      <p class="vl-eyebrow vl-eyebrow--rule" data-vl-eyebrow><?php echo esc_html( $villeda_a['eyebrow'] . ' · ' . $villeda_first['label'] ); ?></p>
      <h1 class="vl-display" style="font-size: clamp(2.8rem, 1.6rem + 4vw, 5.5rem)"><span class="vl-split"><span data-vl-title><?php echo esc_html( $villeda_first['title'] ); ?></span></span></h1>
      <p class="vl-lead vl-fade-in" data-vl-sub><?php echo esc_html( $villeda_first['sub'] ); ?></p>
      <div class="vl-row"><a class="vl-btn vl-btn--light" href="#ideas"><?php echo esc_html( $villeda_a['ideasLabel'] ); ?></a><a class="vl-btn vl-btn--ghost" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>"><?php echo esc_html( $villeda_a['adviceLabel'] ); ?></a></div>
    </div>
    <div class="vl-page-hero__media"><img src="<?php echo villeda_block_image_src( $villeda_first['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_first['image']['alt'] ?? '' ); ?>" data-vl-img><span class="vl-page-hero__frame" aria-hidden="true"></span></div>
  </div>
</section>
<section class="vl-section" id="ideas" data-vl-block="regalos-presupuesto">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['budgetEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo wp_kses( $villeda_a['budgetTitle'], $villeda_em ); ?></h2></div></div>
    <div class="vl-budget vl-stagger">
<?php foreach ( (array) $villeda_a['budgets'] as $villeda_b ) : ?>
      <a href="<?php echo villeda_block_url( $villeda_b['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><span class="vl-eyebrow"><?php echo esc_html( $villeda_b['eyebrow'] ?? '' ); ?></span><b><?php echo esc_html( $villeda_b['title'] ?? '' ); ?></b><span class="vl-meta"><?php echo esc_html( $villeda_b['text'] ?? '' ); ?></span></a>
<?php endforeach; ?>
    </div>
  </div>
</section>
<section class="vl-section vl-section--sand" data-vl-block="regalos-persona">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['personEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['personTitle'] ); ?></h2></div></div>
    <div class="vl-grid-4 vl-stagger">
<?php foreach ( (array) $villeda_a['people'] as $villeda_p ) : ?>
      <a class="vl-tile" href="<?php echo villeda_block_url( $villeda_p['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><div class="vl-media vl-media--4x5"><img src="<?php echo villeda_block_image_src( $villeda_p['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_p['image']['alt'] ?? '' ); ?>"></div><div class="vl-tile__body"><h3 class="vl-h3"><?php echo esc_html( $villeda_p['title'] ?? '' ); ?></h3><span class="vl-link"><?php echo esc_html( $villeda_p['linkLabel'] ?? '' ); ?></span></div></a>
<?php endforeach; ?>
    </div>
  </div>
</section>
<section class="vl-section" data-vl-block="carrusel-productos">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['watchesEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['watchesTitle'] ); ?></h2></div><a class="vl-link" href="<?php echo esc_url( home_url( '/relojes/' ) ); ?>"><?php echo esc_html( $villeda_a['watchesLinkLabel'] ); ?></a></div>
    <ul class="vl-product-grid products">
<?php
foreach ( $villeda_watches as $villeda_w ) {
	villeda_product_card( $villeda_w );
}
?>
    </ul>
    <div class="vl-wa-cta" style="margin-top: var(--wp--preset--spacing--50)"><span class="vl-wa-cta__icon"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></span><div class="vl-stack" style="gap: .35rem"><h3 class="vl-h3"><?php echo esc_html( $villeda_a['ctaTitle'] ); ?></h3><p class="vl-meta"><?php echo esc_html( $villeda_a['ctaText'] ); ?></p>
      <div class="vl-row vl-gift-guide" data-vl-guide data-vl-wa="<?php echo esc_attr( wp_json_encode( $villeda_cta ) ); ?>">
        <div class="vl-field"><label class="vl-label" for="vl-gift-who"><?php echo esc_html( $villeda_a['whoLabel'] ); ?></label><select id="vl-gift-who" class="vl-select"><option value=""></option>
<?php foreach ( $villeda_who as $villeda_i => $villeda_o ) : ?>
          <option value="<?php echo esc_attr( $villeda_o ); ?>"<?php echo $villeda_i === $villeda_pick ? ' selected' : ''; ?>><?php echo esc_html( $villeda_o ); ?></option>
<?php endforeach; ?>
        </select></div>
        <div class="vl-field"><label class="vl-label" for="vl-gift-budget"><?php echo esc_html( $villeda_a['budgetLabel'] ); ?></label><select id="vl-gift-budget" class="vl-select"><option value=""></option>
<?php foreach ( $villeda_budgets as $villeda_o ) : ?>
          <option value="<?php echo esc_attr( $villeda_o ); ?>"><?php echo esc_html( $villeda_o ); ?></option>
<?php endforeach; ?>
        </select></div>
      </div></div><a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( villeda_wa_url( $villeda_msg( $villeda_pick >= 0 ? $villeda_who[ $villeda_pick ] : '', '' ) ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a></div>
  </div>
</section>
<section class="vl-section vl-section--sand" style="padding-block: var(--wp--preset--spacing--60)" data-vl-block="servicios-regalo">
  <div class="vl-container vl-container--wide">
    <ul class="vl-trust vl-gift-services vl-stagger">
<?php foreach ( array_values( (array) $villeda_a['services'] ) as $villeda_i => $villeda_sv ) : ?>
      <li class="vl-trust__item"><span class="vl-gift-services__icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><?php echo $villeda_svc_icons[ $villeda_i % 3 ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG paths. ?></svg></span><h3 class="vl-h4"><?php echo esc_html( $villeda_sv['title'] ?? '' ); ?></h3><p class="vl-meta"><?php echo esc_html( $villeda_sv['text'] ?? '' ); ?></p></li>
<?php endforeach; ?>
    </ul>
  </div>
</section>
</div>
