<?php
/**
 * Mi cuenta block (villeda/mi-cuenta): /mi-cuenta/ from the Cuenta board (design/Cuenta.dc.html).
 * - Signed in: page hero ("Hola, <em>Name</em>" on the panel), the account nav and, per endpoint: the panel (summary
 *   cards, recent orders, "Mis citas", wishlist), Pedidos (orders table), Mis citas (the client's appointments, with
 *   cancel / reschedule through the booking page's manage links), Lista de deseos, and WooCommerce's own view-order / addresses / account forms.
 * - Signed out: sign-in and registration (WooCommerce's handlers and nonces), WooCommerce's lost-password form, and the
 *   wishlist (it lives in the browser, so the header's heart link works without an account).
 * The wishlist grids are filled by view.js from /wp-json/villeda/v1/tarjetas (inc/account.php).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'WC' ) ) {
	return;
}

$villeda_a     = $attributes;
$villeda_page  = wc_get_page_permalink( 'myaccount' );
$villeda_ep    = WC()->query->get_current_endpoint();
$villeda_user  = wp_get_current_user();
$villeda_items = wc_get_account_menu_items();
$villeda_icons = array(
	'dashboard'       => '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.2 7.5-5.2s6.3 1.6 7.5 5.2"/>',
	'orders'          => '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
	'mis-citas'       => '<rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
	'lista-de-deseos' => '<path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20Z"/>',
	'edit-address'    => '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
	'edit-account'    => '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2 18 18M6 18l1.8-1.8M16.2 7.8 18 6"/>',
	'customer-logout' => '<path d="M19 12H5m5-5-5 5 5 5"/>',
);
$villeda_wish_url = wc_get_endpoint_url( 'lista-de-deseos', '', $villeda_page );
$villeda_book_url = home_url( '/agendar-cita/' );

$villeda_wishlist = function ( $limit, $more ) use ( $villeda_a, $villeda_wish_url ) {
	?>
      <div class="vl-stack"><div class="vl-between"><h2 class="vl-h3">Lista de deseos</h2><?php if ( $more ) : ?><a class="vl-link" href="<?php echo esc_url( $villeda_wish_url ); ?>">Ver todo</a><?php endif; ?></div>
        <ul class="vl-product-grid vl-product-grid--3 products" data-vl-wishlist data-limit="<?php echo (int) $limit; ?>" aria-live="polite"></ul>
        <p class="vl-meta" data-vl-wishlist-empty hidden><?php echo esc_html( $villeda_a['wishEmpty'] ); ?> <a class="vl-link" href="<?php echo esc_url( wc_get_page_permalink( 'shop' ) ); ?>" style="min-height: auto">Ver relojes</a></p>
      </div>
	<?php
};
// The signed-in client's appointments (only those whose customer_user is them): upcoming active ones first, then the rest.
$villeda_appt_days   = array( 'domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado' );
$villeda_appt_months = array( 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre' );
$villeda_appt_badges = array(
	'pending'     => array( 'vl-badge vl-badge--low', 'Pendiente' ),
	'confirmed'   => array( 'vl-badge vl-badge--open', 'Confirmada' ),
	'rescheduled' => array( 'vl-badge vl-badge--open', 'Reprogramada' ),
	'arrived'     => array( 'vl-badge vl-badge--stock', 'Llegó' ),
	'purchased'   => array( 'vl-badge vl-badge--stock', 'Compró' ),
	'no-show'     => array( 'vl-badge vl-badge--soldout', 'No asistió' ),
	'cancelled'   => array( 'vl-badge vl-badge--soldout', 'Cancelada' ),
);
$villeda_appts = array( 'upcoming' => array(), 'past' => array() );
if ( is_user_logged_in() && function_exists( 'villeda_core_slot_ts' ) ) {
	$villeda_ids = get_posts( array( 'post_type' => 'vl_appointment', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_customer_user', 'meta_value' => (string) get_current_user_id() ) ); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key,WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- the user's own few appointments.
	foreach ( $villeda_ids as $villeda_id ) {
		$villeda_d  = villeda_core_appointment_data( $villeda_id, 'client' );
		$villeda_ts = villeda_core_slot_ts( $villeda_d['date'], $villeda_d['time'] );
		$villeda_dt = $villeda_ts ? ( new DateTimeImmutable( '@' . $villeda_ts ) )->setTimezone( villeda_core_tz() ) : null;
		if ( ! $villeda_dt ) {
			continue;
		}
		$villeda_w   = (int) $villeda_dt->format( 'w' );
		$villeda_mo  = (int) $villeda_dt->format( 'n' ) - 1;
		$villeda_day = (int) $villeda_dt->format( 'j' );
		$villeda_hm  = $villeda_dt->format( 'H:i' );
		$villeda_ref = $villeda_d['product']['ref'];
		if ( $villeda_d['product']['id'] && function_exists( 'wc_get_product' ) && wc_get_product( $villeda_d['product']['id'] ) ) {
			$villeda_p   = wc_get_product( $villeda_d['product']['id'] );
			$villeda_ref = trim( villeda_product_brand( $villeda_p->get_id() ) . ' ' . ( $villeda_p->get_sku() ? $villeda_p->get_sku() : $villeda_p->get_name() ) );
		}
		$villeda_active = in_array( $villeda_d['status'], array( 'pending', 'confirmed', 'rescheduled' ), true );
		$villeda_item   = array(
			'id'      => (int) $villeda_id,
			'ts'      => $villeda_ts,
			'status'  => $villeda_d['status'],
			'long'    => mb_convert_case( $villeda_appt_days[ $villeda_w ], MB_CASE_TITLE ) . ' ' . $villeda_day . ' de ' . $villeda_appt_months[ $villeda_mo ] . ' · ' . $villeda_hm,
			'short'   => mb_convert_case( mb_substr( $villeda_appt_days[ $villeda_w ], 0, 3 ), MB_CASE_TITLE ) . ' ' . $villeda_day . ' ' . mb_substr( $villeda_appt_months[ $villeda_mo ], 0, 3 ) . ' · ' . $villeda_hm,
			'store'   => $villeda_d['store'] ? $villeda_d['store']['name'] : '',
			'waze'    => $villeda_d['store'] ? $villeda_d['store']['waze'] : '',
			'ref'     => $villeda_ref,
			'manage'  => $villeda_active && $villeda_ts >= villeda_core_now(),
		);
		$villeda_appts[ $villeda_item['manage'] ? 'upcoming' : 'past' ][] = $villeda_item;
	}
	usort( $villeda_appts['upcoming'], fn( $a, $b ) => $a['ts'] <=> $b['ts'] );
	usort( $villeda_appts['past'], fn( $a, $b ) => $b['ts'] <=> $a['ts'] );
}
$villeda_appt_row = function ( $it ) use ( $villeda_appt_badges ) {
	$b = $villeda_appt_badges[ $it['status'] ] ?? array( 'vl-badge', $it['status'] );
	?>
        <article class="vl-store-row<?php echo $it['manage'] ? ' is-active' : ''; ?>"><div class="vl-stack" style="gap: .4rem"><span class="vl-eyebrow"><?php echo esc_html( $it['long'] ); ?></span><h3 class="vl-h3"><?php echo esc_html( $it['store'] ); ?></h3><?php if ( '' !== $it['ref'] ) : ?><p class="vl-meta">Para probar: <?php echo esc_html( $it['ref'] ); ?></p><?php endif; ?></div><span class="<?php echo esc_attr( $b[0] ); ?>"><?php echo esc_html( $b[1] ); ?></span>
<?php if ( $it['manage'] ) : ?>
          <div class="vl-store-row__actions"><a class="vl-btn vl-btn--sm vl-btn--secondary" href="<?php echo esc_url( villeda_core_manage_url( $it['id'], 'reprogramar' ) ); ?>">Reprogramar</a><a class="vl-link" href="<?php echo esc_url( $it['waze'] ); ?>" rel="noopener">Cómo llegar con Waze</a><a class="vl-link" href="<?php echo esc_url( villeda_core_manage_url( $it['id'], 'cancelar' ) ); ?>" data-vl-cancel="<?php echo (int) $it['id']; ?>" style="color: #A3432F">Cancelar</a></div>
<?php endif; ?>
        </article>
	<?php
};
$villeda_appointments = function ( $full ) use ( $villeda_a, $villeda_book_url, $villeda_appts, $villeda_appt_row ) {
	$up   = $villeda_appts['upcoming'];
	$past = $villeda_appts['past'];
	$all  = count( $up ) + count( $past );
	$show = $full ? $up : array_slice( $up, 0, 1 );
	?>
      <div class="vl-stack" data-vl-appts data-vl-api="<?php echo esc_url( rest_url( 'villeda/v1/' ) ); ?>" data-vl-nonce="<?php echo esc_attr( wp_create_nonce( 'wp_rest' ) ); ?>"><div class="vl-between"><h2 class="vl-h3">Mis citas</h2><?php if ( ! $full && $all > count( $show ) ) : ?><a class="vl-link" href="<?php echo esc_url( wc_get_account_endpoint_url( 'mis-citas' ) ); ?>">Ver todas</a><?php endif; ?></div>
<?php if ( $show ) : foreach ( $show as $it ) { $villeda_appt_row( $it ); } else : ?>
        <div class="vl-state" style="padding-block: 1.5rem; justify-items: start; text-align: left"><p class="vl-meta"><?php echo esc_html( $villeda_a['apptEmpty'] ); ?></p><a class="vl-btn vl-btn--secondary vl-btn--sm" href="<?php echo esc_url( $villeda_book_url ); ?>">Agendar visita</a></div>
<?php endif; ?>
<?php if ( $full && $past ) : ?>
        <h3 class="vl-h3" style="margin-top: 1.5rem">Anteriores</h3>
<?php foreach ( $past as $it ) { $villeda_appt_row( $it ); } endif; ?>
      </div>
	<?php
};
$villeda_orders_table = function ( $orders ) {
	?>
        <div class="vl-table-wrap"><table class="vl-table woocommerce-orders-table"><thead><tr><th>Pedido</th><th>Fecha</th><th>Estado</th><th>Total</th><th><span class="vl-sr">Acciones</span></th></tr></thead><tbody>
<?php foreach ( $orders as $o ) : $b = villeda_order_badge( $o->get_status() ); ?>
          <tr><td><?php echo esc_html( '#' . $o->get_order_number() ); ?></td><td><?php echo esc_html( mb_strtolower( wc_format_datetime( $o->get_date_created(), 'j M Y' ) ) ); // board: "18 nov 2026" ?></td><td><span class="<?php echo esc_attr( $b[0] ); ?>"><?php echo esc_html( $b[1] ); ?></span></td><td class="vl-price"><?php echo wc_price( (float) $o->get_total() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wc_price(). ?></td><td style="text-align: right"><a class="vl-link" href="<?php echo esc_url( $o->get_view_order_url() ); ?>" aria-label="<?php echo esc_attr( 'Ver el pedido #' . $o->get_order_number() ); ?>">Ver</a></td></tr>
<?php endforeach; ?>
        </tbody></table></div>
	<?php
};

$villeda_titles = array( 'orders' => 'Pedidos', 'view-order' => 'Pedido', 'mis-citas' => 'Mis citas', 'lista-de-deseos' => 'Lista de deseos', 'edit-address' => 'Direcciones', 'edit-account' => 'Detalles de la cuenta', 'lost-password' => 'Recuperar contraseña' );
$villeda_crumb  = $villeda_titles[ $villeda_ep ] ?? '';
?>
<div <?php echo get_block_wrapper_attributes( array( 'class' => 'vl-account-page' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core. ?>>
<section class="vl-page-hero vl-page-hero--light" style="padding-block: var(--wp--preset--spacing--50)" data-vl-block="hero-pagina"><div class="vl-container vl-container--wide vl-page-hero__inner"><nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><?php if ( $villeda_crumb ) : ?><li><a href="<?php echo esc_url( $villeda_page ); ?>">Mi cuenta</a></li><li aria-current="page"><?php echo esc_html( $villeda_crumb ); ?></li><?php else : ?><li aria-current="page">Mi cuenta</li><?php endif; ?></ol></nav>
<?php if ( is_user_logged_in() && '' === $villeda_ep ) : ?>
<h1 class="vl-h1">Hola, <em><?php echo esc_html( $villeda_user->first_name ? $villeda_user->first_name : $villeda_user->display_name ); ?></em></h1><p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
<?php elseif ( $villeda_crumb ) : ?>
<h1 class="vl-h1"><?php echo esc_html( $villeda_crumb ); ?></h1>
<?php else : ?>
<h1 class="vl-h1">Mi cuenta</h1><p class="vl-lead"><?php echo esc_html( $villeda_a['guestLead'] ); ?></p>
<?php endif; ?>
</div></section>
<section class="vl-section" style="padding-top: var(--wp--preset--spacing--50)" data-vl-block="mi-cuenta">
<?php if ( ! is_user_logged_in() ) : ?>
  <div class="vl-container vl-container--wide woocommerce">
    <?php villeda_wc_notices(); ?>
	<?php if ( 'lista-de-deseos' === $villeda_ep ) : ?>
    <?php $villeda_wishlist( 48, false ); ?>
	<?php elseif ( 'lost-password' === $villeda_ep ) : ?>
    <div class="vl-totals" style="max-width: 560px"><?php ob_start(); WC_Shortcode_My_Account::lost_password(); echo villeda_designify_account_html( ob_get_clean() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WooCommerce's escaped template output, classes added. ?></div>
	<?php else : ?>
    <div class="vl-account__cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); align-items: start">
      <form class="vl-totals woocommerce-form woocommerce-form-login" method="post" action="<?php echo esc_url( $villeda_page ); ?>">
        <h2 class="vl-h3">Inicia sesión</h2>
        <div class="vl-field"><label class="vl-label" for="lg-user">Correo electrónico</label><input id="lg-user" class="vl-input" name="username" autocomplete="username" required value="<?php echo esc_attr( isset( $_POST['username'] ) ? wc_clean( wp_unslash( $_POST['username'] ) ) : '' ); // phpcs:ignore WordPress.Security.NonceVerification.Missing -- repopulating. ?>"></div>
        <div class="vl-field"><label class="vl-label" for="lg-pass">Contraseña</label><input id="lg-pass" class="vl-input" type="password" name="password" autocomplete="current-password" required></div>
        <label class="vl-check"><input type="checkbox" name="rememberme" value="forever">Recordarme</label>
        <?php wp_nonce_field( 'woocommerce-login', 'woocommerce-login-nonce' ); ?>
        <button class="vl-btn vl-btn--block" type="submit" name="login" value="Ingresar">Ingresar</button>
        <a class="vl-link" href="<?php echo esc_url( wc_lostpassword_url() ); ?>" style="justify-self: start">¿Olvidaste tu contraseña?</a>
      </form>
		<?php if ( 'yes' === get_option( 'woocommerce_enable_myaccount_registration' ) ) : ?>
      <form class="vl-totals woocommerce-form woocommerce-form-register" method="post" action="<?php echo esc_url( $villeda_page ); ?>">
        <h2 class="vl-h3">Crea tu cuenta</h2>
        <div class="vl-field"><label class="vl-label" for="rg-email">Correo electrónico</label><input id="rg-email" class="vl-input" type="email" name="email" autocomplete="email" required value="<?php echo esc_attr( isset( $_POST['email'] ) ? sanitize_email( wp_unslash( $_POST['email'] ) ) : '' ); // phpcs:ignore WordPress.Security.NonceVerification.Missing -- repopulating. ?>"></div>
        <div class="vl-field"><label class="vl-label" for="rg-pass">Contraseña</label><input id="rg-pass" class="vl-input" type="password" name="password" autocomplete="new-password" required></div>
        <?php wp_nonce_field( 'woocommerce-register', 'woocommerce-register-nonce' ); ?>
        <button class="vl-btn vl-btn--secondary vl-btn--block" type="submit" name="register" value="Crear cuenta">Crear cuenta</button>
        <p class="vl-meta">Guarda tus pedidos, tus citas y tu lista de deseos.</p>
      </form>
		<?php endif; ?>
    </div>
	<?php endif; ?>
  </div>
<?php else : ?>
  <div class="vl-container vl-container--wide vl-account woocommerce">
    <nav class="woocommerce-MyAccount-navigation" aria-label="Mi cuenta"><ul>
<?php foreach ( $villeda_items as $villeda_key => $villeda_label ) : ?>
<?php $villeda_on = ( 'dashboard' === $villeda_key && '' === $villeda_ep ) || $villeda_key === $villeda_ep || ( 'orders' === $villeda_key && 'view-order' === $villeda_ep ); ?>
      <li class="<?php echo $villeda_on ? 'is-active' : ''; ?>"><a href="<?php echo esc_url( wc_get_account_endpoint_url( $villeda_key ) ); ?>"<?php echo $villeda_on ? ' aria-current="page"' : ''; ?>><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><?php echo $villeda_icons[ $villeda_key ] ?? ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG paths. ?></svg><?php echo esc_html( $villeda_label ); ?></a></li>
<?php endforeach; ?>
    </ul></nav>
    <div class="woocommerce-MyAccount-content vl-stack" style="gap: 3rem">
      <?php villeda_wc_notices(); ?>
<?php
if ( '' === $villeda_ep ) :
	$villeda_orders = wc_get_orders( array( 'customer_id' => get_current_user_id(), 'limit' => -1, 'orderby' => 'date', 'order' => 'DESC' ) );
	$villeda_open   = count( array_filter( $villeda_orders, fn( $o ) => in_array( $o->get_status(), array( 'pending', 'on-hold', 'processing' ), true ) ) );
	?>
      <div class="vl-account__cards vl-stagger">
        <div class="vl-account__card"><span class="vl-eyebrow">Pedidos</span><b><?php echo count( $villeda_orders ); ?></b><span class="vl-meta"><?php echo esc_html( $villeda_open ? $villeda_open . ' en curso' : 'Ninguno en curso' ); ?></span></div>
        <div class="vl-account__card"><span class="vl-eyebrow">Próxima cita</span><?php if ( $villeda_appts['upcoming'] ) : ?><b style="font-size: 1.6rem"><?php echo esc_html( $villeda_appts['upcoming'][0]['short'] ); ?></b><span class="vl-meta"><?php echo esc_html( $villeda_appts['upcoming'][0]['store'] ); ?></span><?php else : ?><b style="font-size: 1.6rem">Sin citas</b><a class="vl-meta" href="<?php echo esc_url( $villeda_book_url ); ?>">Agendar visita</a><?php endif; ?></div>
        <div class="vl-account__card"><span class="vl-eyebrow">Lista de deseos</span><b data-vl-wishlist-count>0</b><span class="vl-meta">piezas guardadas</span></div>
      </div>
      <div class="vl-stack"><div class="vl-between"><h2 class="vl-h3">Pedidos recientes</h2><a class="vl-link" href="<?php echo esc_url( wc_get_account_endpoint_url( 'orders' ) ); ?>">Ver todos</a></div>
		<?php if ( $villeda_orders ) : ?>
			<?php $villeda_orders_table( array_slice( $villeda_orders, 0, 3 ) ); ?>
		<?php else : ?>
        <p class="vl-meta">Aún no tienes pedidos. <a class="vl-link" href="<?php echo esc_url( wc_get_page_permalink( 'shop' ) ); ?>" style="min-height: auto">Ver relojes</a></p>
		<?php endif; ?>
      </div>
	<?php $villeda_appointments( false ); ?>
	<?php $villeda_wishlist( 3, true ); ?>
<?php elseif ( 'orders' === $villeda_ep ) : ?>
	<?php $villeda_all = wc_get_orders( array( 'customer_id' => get_current_user_id(), 'limit' => -1, 'orderby' => 'date', 'order' => 'DESC' ) ); ?>
	<?php if ( $villeda_all ) { $villeda_orders_table( $villeda_all ); } else { echo '<p class="vl-meta">Aún no tienes pedidos.</p>'; } ?>
<?php elseif ( 'mis-citas' === $villeda_ep ) : ?>
	<?php $villeda_appointments( true ); ?>
<?php elseif ( 'lista-de-deseos' === $villeda_ep ) : ?>
	<?php $villeda_wishlist( 48, false ); ?>
<?php else : ?>
      <div><?php ob_start(); do_action( 'woocommerce_account_content' ); echo villeda_designify_account_html( ob_get_clean() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WooCommerce's escaped template output, classes added. ?></div>
<?php endif; ?>
    </div>
  </div>
<?php endif; ?>
</section>
</div>
