<?php
/**
 * Agendar visita block (villeda/agendar-cita): the /agendar-cita/ page from the Agendar board (design/Agendar.dc.html):
 * page hero and the booking assistant. view.js builds the steps (store, day, time, watch, details, confirmation) from the
 * configuration printed here (stores from the villeda-core REST API, today's date in the business time zone, the REST
 * nonce, prefill from ?tienda= ?producto= ?motivo= ?origen= utm_*) and talks to /wp-json/villeda/v1 (slots, appointments).
 * Manage links (?cita=&token=&accion=cancelar|reprogramar): the token is checked here; a wrong one prints a polite
 * error and no appointment data. Without JavaScript only a message with WhatsApp and phone is shown.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'villeda_core_find_store' ) ) {
	return;
}

$villeda_a = $attributes;
$villeda_q = static function ( $key ) {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only prefill from the URL; the booking itself is protected by the REST nonce.
	return isset( $_GET[ $key ] ) && is_scalar( $_GET[ $key ] ) ? sanitize_text_field( wp_unslash( (string) $_GET[ $key ] ) ) : '';
};

// ---- Stores from the API ----------------------------------------------------------------------------------------
$villeda_res    = rest_do_request( new WP_REST_Request( 'GET', '/villeda/v1/stores' ) );
$villeda_stores = $villeda_res->is_error() ? array() : (array) $villeda_res->get_data();

// ---- Manage mode: the token is the credential --------------------------------------------------------------------
$villeda_manage = null;
$villeda_cita   = absint( $villeda_q( 'cita' ) );
if ( $villeda_cita ) {
	$villeda_token  = $villeda_q( 'token' );
	$villeda_action = 'reprogramar' === $villeda_q( 'accion' ) ? 'reprogramar' : ( 'cancelar' === $villeda_q( 'accion' ) ? 'cancelar' : '' );
	if ( villeda_core_token_ok( $villeda_cita, $villeda_token ) ) {
		$villeda_data   = villeda_core_appointment_data( $villeda_cita, 'client' );
		$villeda_manage = array(
			'id'         => $villeda_cita,
			'token'      => $villeda_token,
			'action'     => $villeda_action,
			'modifiable' => in_array( $villeda_data['status'], array( 'pending', 'confirmed', 'rescheduled' ), true ),
			'status'     => $villeda_data['status'],
			'appt'       => $villeda_data,
		);
	} else {
		$villeda_manage = array( 'error' => true );
	}
}

$villeda_product = null;
$villeda_sku     = $villeda_q( 'producto' );
if ( '' !== $villeda_sku && function_exists( 'wc_get_product_id_by_sku' ) ) {
	$villeda_pid = wc_get_product_id_by_sku( $villeda_sku );
	$villeda_p   = $villeda_pid ? wc_get_product( $villeda_pid ) : null;
	if ( $villeda_p && 'publish' === $villeda_p->get_status() ) {
		$villeda_img     = $villeda_p->get_image_id();
		// The booking interest of the product: its categories and their parents (oro > joyeria), else watches.
		$villeda_slugs = array();
		foreach ( (array) get_the_terms( $villeda_p->get_id(), 'product_cat' ) as $villeda_t ) {
			if ( $villeda_t instanceof WP_Term ) {
				$villeda_slugs[] = $villeda_t->slug;
				foreach ( get_ancestors( $villeda_t->term_id, 'product_cat', 'taxonomy' ) as $villeda_anc ) {
					$villeda_slugs[] = (string) get_term_field( 'slug', $villeda_anc, 'product_cat' );
				}
			}
		}
		$villeda_interest = in_array( 'boda-y-compromiso', $villeda_slugs, true ) ? 'wedding' : ( in_array( 'joyeria', $villeda_slugs, true ) ? 'jewelry' : 'watches' );
		$villeda_product = array(
			'id'    => $villeda_p->get_id(),
			'brand' => villeda_product_brand( $villeda_p->get_id() ),
			'title' => $villeda_p->get_name(),
			'ref'   => $villeda_p->get_sku(),
			'img'   => $villeda_img ? (string) wp_get_attachment_image_url( $villeda_img, 'thumbnail' ) : '',
			'interest' => $villeda_interest,
		);
	}
}

$villeda_utm = array();
foreach ( array( 'source', 'medium', 'campaign', 'term', 'content' ) as $villeda_k ) {
	$villeda_v = $villeda_q( 'utm_' . $villeda_k );
	if ( '' !== $villeda_v ) {
		$villeda_utm[ 'utm_' . $villeda_k ] = mb_substr( $villeda_v, 0, 100 );
	}
}

$villeda_config = array(
	'api'       => esc_url_raw( rest_url( 'villeda/v1' ) ),
	'nonce'     => wp_create_nonce( 'wp_rest' ),
	'today'     => villeda_core_format( villeda_core_now() ),
	'stores'    => $villeda_stores,
	'prefill'   => array(
		'store'   => sanitize_title( $villeda_q( 'tienda' ) ),
		'motivo'  => $villeda_q( 'motivo' ),
		'origen'  => sanitize_key( $villeda_q( 'origen' ) ),
		'product' => $villeda_product,
		'utm'     => $villeda_utm,
	),
	'manage'    => $villeda_manage && empty( $villeda_manage['error'] ) ? $villeda_manage : null,
	'accountUrl' => home_url( '/mi-cuenta/mis-citas/' ),
	'productsApi' => esc_url_raw( rest_url( 'villeda/v1/products/search' ) ),
	'confirm'   => array( 'title' => $villeda_a['confirmTitle'], 'text' => $villeda_a['confirmText'] ),
);

$villeda_title   = $villeda_manage ? 'Tu cita' : $villeda_a['title'];
$villeda_lead    = $villeda_manage ? 'Revisa los datos de tu visita y cámbiala o cancélala cuando lo necesites.' : $villeda_a['lead'];
$villeda_crumb   = $villeda_manage ? 'Tu cita' : 'Agendar visita';
$villeda_wa      = 'https://wa.me/50253444405?text=' . rawurlencode( 'Hola, quiero agendar una visita en tienda.' );
$villeda_wrapper = get_block_wrapper_attributes( array( 'class' => 'vl-section', 'data-vl-block' => 'agendar-cita', 'style' => 'padding-top: var(--wp--preset--spacing--50)' ) );
$villeda_wa_svg  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>';
?>
<section class="vl-page-hero vl-page-hero--light" style="padding-block: var(--wp--preset--spacing--50)" data-vl-block="hero-pagina">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page"><?php echo esc_html( $villeda_crumb ); ?></li></ol></nav>
    <h1 class="vl-h1"><?php echo esc_html( $villeda_title ); ?></h1>
    <p class="vl-lead"><?php echo esc_html( $villeda_lead ); ?></p>
  </div>
</section>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<?php if ( $villeda_manage && ! empty( $villeda_manage['error'] ) ) : ?>
  <div class="vl-container vl-container--wide">
    <div class="vl-confirm" role="alert">
      <h2 class="vl-h2">No pudimos verificar tu cita</h2>
      <p class="vl-lead" style="text-align: center">El enlace no es válido o venció. Usa el enlace de tu correo de confirmación, o escríbenos y la cambiamos por ti.</p>
      <div class="vl-row" style="justify-content: center"><a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( $villeda_wa ); ?>"><?php echo $villeda_wa_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>Escribir por WhatsApp</a><a class="vl-btn" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>">Agendar una visita nueva</a></div>
    </div>
  </div>
<?php else : ?>
  <div class="vl-container vl-container--wide vl-booking" data-vl-app data-vl-config="<?php echo esc_attr( wp_json_encode( $villeda_config ) ); ?>" hidden></div>
  <noscript>
    <div class="vl-container vl-container--wide">
      <div class="vl-confirm">
        <h2 class="vl-h2"><?php echo esc_html( $villeda_a['noScriptText'] ); ?></h2>
        <div class="vl-row" style="justify-content: center"><a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( $villeda_wa ); ?>"><?php echo $villeda_wa_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>WhatsApp 5344-4405</a><a class="vl-btn" href="<?php echo esc_url( 'tel:+50266719200', array( 'tel' ) ); ?>">Llamar al 6671-9200</a></div>
      </div>
    </div>
  </noscript>
<?php endif; ?>
</section>
