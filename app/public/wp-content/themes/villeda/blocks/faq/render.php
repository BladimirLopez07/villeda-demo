<?php
/**
 * FAQ block (villeda/faq): the /preguntas-frecuentes/ page from the FAQ board (design/FAQ.dc.html), also used by
 * /contacto/ (same template and block; see bin/setup/pages.php): page hero with the FAQ search, topics nav, the accordion
 * (the policies of HANDOFF §2 where the board has them; text in brackets is the board's "to confirm") and the contact
 * section. The contact form is a summary request: view.js posts it to villeda-core's POST /villeda/v1/leads (topic
 * `contact`; the reason, message and the typed phone in `answers`) with the REST nonce and the honeypot, and shows
 * Spanish errors and the confirmation. The lead reaches the leads inbox of /portal/.
 * Answers: one paragraph per line; lines starting with "- " are list items; <b> and <em> are allowed.
 * Copy is block attributes; their defaults (block.json) are the board's.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em   = array( 'em' => array() );
$villeda_rich = array( 'b' => array(), 'em' => array() );
$villeda_a    = $attributes;

$villeda_lines = static function ( $text ) {
	return array_values( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $text ) ), 'strlen' ) );
};

/** Print an answer: paragraphs and "- " lists. */
$villeda_answer = static function ( $text ) use ( $villeda_lines, $villeda_rich ) {
	$list = false;
	foreach ( $villeda_lines( $text ) as $line ) {
		$is_item = 0 === strpos( $line, '- ' );
		if ( $list && ! $is_item ) {
			echo '</ul>';
			$list = false;
		}
		if ( $is_item && ! $list ) {
			echo '<ul>';
			$list = true;
		}
		echo $is_item ? '<li>' . wp_kses( substr( $line, 2 ), $villeda_rich ) . '</li>' : '<p>' . wp_kses( $line, $villeda_rich ) . '</p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by wp_kses().
	}
	if ( $list ) {
		echo '</ul>';
	}
};

$villeda_groups = array_values( array_filter( (array) $villeda_a['groups'], 'is_array' ) );
$villeda_plus   = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
$villeda_icons  = array(
	'wa'    => villeda_wa_icon(),
	'phone' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6.5 4h3l1.5 4-2 1.2a10 10 0 0 0 5.8 5.8L16 13l4 1.5v3A2.5 2.5 0 0 1 17.5 20 13.5 13.5 0 0 1 4 6.5 2.5 2.5 0 0 1 6.5 4Z"/></svg>',
	'mail'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="1"/><path d="m4 6.5 8 6 8-6"/></svg>',
	'clock' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>',
);

$villeda_config = array(
	'api'     => esc_url_raw( rest_url( 'villeda/v1' ) ),
	'nonce'   => wp_create_nonce( 'wp_rest' ),
	'source'  => esc_url_raw( home_url( '/preguntas-frecuentes/' ) ),
	'confirm' => array(
		'title' => $villeda_a['confirmTitle'],
		'text'  => $villeda_a['confirmText'],
	),
	'wa'      => array(
		'label' => $villeda_a['waLabel'],
		'url'   => villeda_wa_url( $villeda_a['waMessage'] ),
	),
);
?>
<div <?php echo get_block_wrapper_attributes( array( 'data-vl-block' => 'faq' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--light" data-vl-block="hero-pagina">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page">Preguntas frecuentes y contacto</li></ol></nav>
    <h1 class="vl-h1"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h1>
    <div class="vl-search" style="width: min(100%, 640px)"><div class="vl-search__field"><label class="vl-sr" for="fq"><?php echo esc_html( $villeda_a['searchLabel'] ); ?></label><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg><input id="fq" type="search" placeholder="<?php echo esc_attr( $villeda_a['searchPlaceholder'] ); ?>" data-vl-faq-search></div></div>
  </div>
</section>
<section class="vl-section" data-vl-block="acordeon-faq"><div class="vl-container vl-container--wide vl-faq-layout"><nav class="vl-faq-nav" aria-label="<?php echo esc_attr( $villeda_a['topicsLabel'] ); ?>">
<?php foreach ( $villeda_groups as $villeda_i => $villeda_g ) : ?>
<a href="#<?php echo esc_attr( $villeda_g['id'] ?? '' ); ?>" aria-current="<?php echo 0 === $villeda_i ? 'true' : 'false'; ?>"><?php echo esc_html( $villeda_g['title'] ?? '' ); ?></a>
<?php endforeach; ?>
</nav><div>
<?php foreach ( $villeda_groups as $villeda_g ) : ?>
<div id="<?php echo esc_attr( $villeda_g['id'] ?? '' ); ?>" class="vl-stack" style="gap: 1rem; margin-bottom: 3rem" data-vl-faq-group><h2 class="vl-h3"><?php echo esc_html( $villeda_g['title'] ?? '' ); ?></h2><div class="vl-faq">
<?php foreach ( array_values( (array) ( $villeda_g['items'] ?? array() ) ) as $villeda_j => $villeda_q ) : ?>
<details<?php echo 0 === $villeda_j ? ' open' : ''; ?>><summary><?php echo esc_html( $villeda_q['question'] ?? '' ); ?> <?php echo $villeda_plus; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></summary><div class="vl-faq__answer"><?php $villeda_answer( $villeda_q['answer'] ?? '' ); ?></div></details>
<?php endforeach; ?>
</div></div>
<?php endforeach; ?>
<p class="vl-lead" role="status" data-vl-faq-empty hidden><?php echo esc_html( $villeda_a['searchEmpty'] ); ?></p>
</div></div></section>
<section class="vl-section vl-section--sand" id="contacto" data-vl-block="contacto">
  <div class="vl-container vl-container--wide vl-contact">
    <form class="vl-stack vl-stack--lg" action="#" novalidate data-vl-config="<?php echo esc_attr( wp_json_encode( $villeda_config ) ); ?>">
      <div class="vl-stack"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['contactEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['contactTitle'] ); ?></h2><p class="vl-lead"><?php echo esc_html( $villeda_a['contactLead'] ); ?></p></div>
      <div class="vl-form-grid">
        <div class="vl-field"><label class="vl-label" for="cn">Nombre</label><input id="cn" name="name" class="vl-input" autocomplete="name" required aria-required="true"></div>
        <div class="vl-field"><label class="vl-label" for="ce">Correo electrónico</label><input id="ce" name="email" class="vl-input" type="email" autocomplete="email"></div>
        <div class="vl-field"><label class="vl-label" for="ct">Teléfono</label><input id="ct" name="phone" class="vl-input" type="tel" autocomplete="tel"></div>
        <div class="vl-field"><label class="vl-label" for="cs">Motivo</label><select id="cs" name="reason" class="vl-select">
<?php foreach ( $villeda_lines( $villeda_a['reasons'] ) as $villeda_o ) : ?>
          <option><?php echo esc_html( $villeda_o ); ?></option>
<?php endforeach; ?>
        </select></div>
        <div class="vl-field is-full"><label class="vl-label" for="cm">Mensaje</label><textarea id="cm" name="message" class="vl-input vl-textarea"></textarea></div>
        <div class="vl-sr" aria-hidden="true"><label>No llenes este campo<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      </div>
      <p class="vl-form-alert" role="alert" data-vl-alert hidden></p>
      <div class="vl-row"><button class="vl-btn" type="submit"><?php echo esc_html( $villeda_a['submitLabel'] ); ?></button><a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( villeda_wa_url( $villeda_a['waMessage'] ) ); ?>"><?php echo $villeda_icons['wa']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['waLabel'] ); ?></a></div>
    </form>
    <aside class="vl-contact__card vl-on-dark" aria-label="Datos de contacto">
      <p class="vl-eyebrow"><?php echo esc_html( $villeda_a['cardEyebrow'] ); ?></p>
      <p class="vl-contact__line"><?php echo $villeda_icons['wa']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><span>WhatsApp<br><a href="<?php echo esc_url( villeda_wa_url( $villeda_a['waCardMessage'] ) ); ?>"><?php echo esc_html( $villeda_a['waNumberLabel'] ); ?></a></span></p>
      <p class="vl-contact__line"><?php echo $villeda_icons['phone']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><span>Teléfono<br><a href="<?php echo esc_url( $villeda_a['phoneHref'], array( 'tel' ) ); ?>"><?php echo esc_html( $villeda_a['phone'] ); ?></a></span></p>
      <p class="vl-contact__line"><?php echo $villeda_icons['mail']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><span>Correo<br><a href="mailto:<?php echo esc_attr( $villeda_a['email'] ); ?>"><?php echo esc_html( $villeda_a['email'] ); ?></a></span></p>
      <p class="vl-contact__line"><?php echo $villeda_icons['clock']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><span>Horario<br><?php echo esc_html( $villeda_a['hours'] ); ?></span></p>
      <a class="vl-btn vl-btn--light" href="<?php echo esc_url( home_url( '/tiendas/' ) ); ?>"><?php echo esc_html( $villeda_a['storesLabel'] ); ?></a>
    </aside>
  </div>
</section>
</div>
