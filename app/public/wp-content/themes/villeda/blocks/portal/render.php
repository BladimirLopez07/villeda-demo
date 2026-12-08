<?php
/**
 * Portal de asesores block (villeda/portal): /portal/ from the Staff boards (design/Staff.dc.html, StaffTablet, StaffMobile).
 * - Signed out: the WordPress sign-in form (redirects back to /portal/). No appointment data.
 * - Signed in without a staff role (customers): a polite "no access" message. No appointment data.
 * - Staff (vl_manager, vl_advisor, administrator: capability `vl_staff`): the shell. The appointments, the numbers, the week and
 *   the pieces to prepare are filled by view.js from the nonce-authenticated /villeda/v1/staff/appointments routes, which apply the
 *   store restriction server-side. The leads inbox is rendered here for users who may edit leads (managers, administrators);
 *   leads have no store, so advisors do not get it.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'villeda_core_user_store_ids' ) ) {
	return;
}

$villeda_portal = home_url( '/portal/' );
$villeda_logo   = get_theme_file_uri( 'assets/img/logo-ivory.png' );

// ---- Not allowed in -------------------------------------------------------------------------------------------------
if ( ! is_user_logged_in() ) {
	?>
<div class="vl-staff__gate" data-vl-block="portal-asesores-gate">
  <form class="vl-staff__gate-card" method="post" action="<?php echo esc_url( wp_login_url() ); ?>">
    <span class="vl-eyebrow">Portal de asesores</span>
    <h1 class="vl-h2">Inicia sesión</h1>
    <p class="vl-meta">Este portal es solo para el equipo de Joyerías Villeda. Ingresa con tu usuario o correo.</p>
    <div class="vl-field"><label class="vl-label" for="vl-portal-user">Usuario o correo electrónico</label><input id="vl-portal-user" class="vl-input" name="log" autocomplete="username" required></div>
    <div class="vl-field"><label class="vl-label" for="vl-portal-pass">Contraseña</label><input id="vl-portal-pass" class="vl-input" type="password" name="pwd" autocomplete="current-password" required></div>
    <input type="hidden" name="redirect_to" value="<?php echo esc_url( $villeda_portal ); ?>">
    <button class="vl-btn vl-btn--block" type="submit">Ingresar</button>
    <a class="vl-link" href="<?php echo esc_url( wp_lostpassword_url( $villeda_portal ) ); ?>" style="justify-self: start">¿Olvidaste tu contraseña?</a>
  </form>
</div>
	<?php
	return;
}
if ( ! current_user_can( 'vl_staff' ) ) {
	?>
<div class="vl-staff__gate" data-vl-block="portal-asesores-gate">
  <div class="vl-staff__gate-card">
    <span class="vl-eyebrow">Portal de asesores</span>
    <h1 class="vl-h2">No tienes acceso a esta página</h1>
    <p class="vl-meta">El portal es solo para gerentes y asesores de Joyerías Villeda. Si crees que deberías entrar, escríbele a tu gerente.</p>
    <a class="vl-btn vl-btn--secondary vl-btn--block" href="<?php echo esc_url( function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'myaccount' ) : home_url( '/' ) ); ?>">Ir a mi cuenta</a>
    <a class="vl-link" href="<?php echo esc_url( home_url( '/' ) ); ?>" style="justify-self: start">Volver a la tienda</a>
  </div>
</div>
	<?php
	return;
}

// ---- Staff ----------------------------------------------------------------------------------------------------------
$villeda_user    = wp_get_current_user();
$villeda_all     = null === villeda_core_user_store_ids();
$villeda_allowed = villeda_core_user_store_ids();
$villeda_stores  = array();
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
	if ( $villeda_d && $villeda_d['active'] && ( $villeda_all || in_array( (int) $villeda_d['id'], (array) $villeda_allowed, true ) ) ) {
		$villeda_stores[] = array(
			'id'   => (int) $villeda_d['id'],
			'slug' => $villeda_d['slug'],
			'name' => $villeda_d['name'],
		);
	}
}
$villeda_leads_ok = current_user_can( 'edit_vl_leads' );
$villeda_config   = array(
	'stores'      => $villeda_stores,
	'manager'     => current_user_can( 'vl_manage_all_stores' ),
	'userId'      => get_current_user_id(),
	'statuses'    => villeda_core_statuses(),
	'interests'   => villeda_core_interests(),
	'sources'     => villeda_core_sources(),
	'placeholder' => get_theme_file_uri( 'assets/img/watch-steel-blue.svg' ),
	'shop'        => home_url( '/' ),
);
$villeda_ico      = array(
	'agenda' => '<rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
	'bag'    => '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
	'chat'   => '<path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/>',
	'pin'    => '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
);
$villeda_svg      = static function ( $key ) use ( $villeda_ico ) {
	return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">' . $villeda_ico[ $key ] . '</svg>';
};
$villeda_role     = current_user_can( 'vl_manage_all_stores' ) ? 'Gerente' : 'Asesor';
$villeda_scope    = $villeda_all ? 've las ' . count( $villeda_stores ) . ' tiendas' : 'solo ' . implode( ', ', wp_list_pluck( $villeda_stores, 'name' ) );

// Newest leads (managers only).
$villeda_leads = array();
if ( $villeda_leads_ok ) {
	$villeda_topics = villeda_core_lead_topics();
	foreach ( get_posts(
		array(
			'post_type'      => 'vl_lead',
			'post_status'    => 'any',
			'posts_per_page' => 20,
			'orderby'        => 'date',
			'order'          => 'DESC',
		)
	) as $villeda_lead ) {
		$villeda_topic = (string) get_post_meta( $villeda_lead->ID, 'vl_topic', true );
		$villeda_wa    = (string) get_post_meta( $villeda_lead->ID, 'vl_client_whatsapp', true );
		$villeda_em    = (string) get_post_meta( $villeda_lead->ID, 'vl_client_email', true ); // email-only leads must be answerable too
		$villeda_pid   = (int) get_post_meta( $villeda_lead->ID, 'vl_product_id', true );
		$villeda_ans   = json_decode( (string) get_post_meta( $villeda_lead->ID, 'vl_answers', true ), true );
		$villeda_bits  = array();
		foreach ( is_array( $villeda_ans ) ? $villeda_ans : array() as $villeda_v ) {
			if ( is_scalar( $villeda_v ) && '' !== (string) $villeda_v ) {
				$villeda_bits[] = (string) $villeda_v;
			}
		}
		$villeda_leads[] = array(
			'title' => ( $villeda_topics[ $villeda_topic ] ?? 'Contacto' ) . ( $villeda_pid && get_the_title( $villeda_pid ) ? ' · ' . get_the_title( $villeda_pid ) : '' ) . ( get_post_meta( $villeda_lead->ID, 'vl_client_name', true ) ? ' · ' . get_post_meta( $villeda_lead->ID, 'vl_client_name', true ) : '' ),
			'meta'  => trim( implode( ' · ', array_filter( array( implode( ', ', array_slice( $villeda_bits, 0, 3 ) ), $villeda_wa ? 'WhatsApp +' . $villeda_wa : '', $villeda_em, 'hace ' . human_time_diff( get_post_time( 'U', true, $villeda_lead ), time() ) ) ) ) ),
			'wa'    => preg_replace( '/\D/', '', $villeda_wa ),
		);
	}
}
$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'          => 'vl-staff',
		'data-vl-block'  => 'portal-asesores',
		'data-vl-api'    => esc_url_raw( rest_url( 'villeda/v1/' ) ),
		'data-vl-wc-api' => esc_url_raw( rest_url( 'wc/store/v1/' ) ),
		'data-vl-nonce'  => villeda_rest_nonce(),
		'data-vl-today'  => villeda_core_format( villeda_core_now() ),
		'data-vl-config' => wp_json_encode( $villeda_config ),
	)
);
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <aside class="vl-staff__side vl-on-dark" aria-label="Portal de asesores">
    <div class="vl-stack" style="gap: .5rem"><img src="<?php echo esc_url( $villeda_logo ); ?>" alt="Villeda Joyerías" style="height: 38px; width: auto"><span class="vl-eyebrow" style="font-size: .625rem">Portal de asesores</span></div>
    <nav class="vl-staff__nav" aria-label="Portal">
      <a href="#agenda" class="is-active" aria-current="location"><?php echo $villeda_svg( 'agenda' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>Agenda<span class="vl-count" data-vl-count="agenda">0</span></a>
      <a href="#piezas"><?php echo $villeda_svg( 'bag' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>Reservas de piezas<span class="vl-count" data-vl-count="piezas">0</span></a>
<?php if ( $villeda_leads_ok ) : ?>
      <a href="#leads"><?php echo $villeda_svg( 'chat' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>Leads de WhatsApp<span class="vl-count"><?php echo (int) count( $villeda_leads ); ?></span></a>
<?php endif; ?>
    </nav>
    <div class="vl-staff__who"><span class="vl-eyebrow" style="font-size: .625rem">Sesión</span><b><?php echo esc_html( $villeda_user->display_name ); ?></b><span><?php echo esc_html( $villeda_role . ' · ' . $villeda_scope ); ?></span><a href="<?php echo esc_url( wp_logout_url( $villeda_portal ) ); ?>">Cerrar sesión</a></div>
  </aside>
  <div class="vl-staff__main">
    <div class="vl-staff__top" id="agenda">
      <div class="vl-stack" style="gap: .35rem"><p class="vl-eyebrow" data-vl-date-label></p><h1 class="vl-h2">Agenda de citas</h1></div>
      <div class="vl-row">
<?php if ( count( $villeda_stores ) > 1 ) : ?>
        <label class="vl-sr" for="stf">Tienda</label><select id="stf" class="vl-select" style="width: auto; min-height: 44px" data-vl-store><option value="all"><?php echo $villeda_all ? 'Todas las tiendas' : 'Todas mis tiendas'; ?></option>
<?php foreach ( $villeda_stores as $villeda_s ) : ?>
          <option value="<?php echo esc_attr( $villeda_s['slug'] ); ?>"><?php echo esc_html( $villeda_s['name'] ); ?></option>
<?php endforeach; ?>
        </select>
<?php elseif ( $villeda_stores ) : ?>
        <span class="vl-badge vl-badge--instore"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/></svg> <?php echo esc_html( $villeda_stores[0]['name'] ); ?></span>
<?php endif; ?>
        <div class="vl-staff__date">
          <button class="vl-btn vl-btn--secondary vl-btn--sm" type="button" data-vl-step="-1" aria-label="Día anterior"><span aria-hidden="true">‹</span></button>
          <label class="vl-sr" for="vl-date">Fecha</label><input id="vl-date" class="vl-input" type="date" data-vl-date>
          <button class="vl-btn vl-btn--secondary vl-btn--sm" type="button" data-vl-step="1" aria-label="Día siguiente"><span aria-hidden="true">›</span></button>
        </div>
        <div class="vl-tabs" role="tablist" aria-label="Vista" style="border: 0">
          <button class="vl-tabs__tab" type="button" role="tab" id="vl-tab-day" aria-selected="true" aria-controls="vl-view-day" data-vl-view="day">Hoy</button>
          <button class="vl-tabs__tab" type="button" role="tab" id="vl-tab-week" aria-selected="false" aria-controls="vl-view-week" tabindex="-1" data-vl-view="week">Semana</button>
        </div>
      </div>
    </div>
    <p class="vl-meta vl-staff__live" role="status" aria-live="polite" data-vl-live></p>
    <div class="vl-staff__kpis" data-vl-kpis aria-label="Resumen de hoy" role="group"></div>
    <div id="vl-view-day" role="tabpanel" aria-labelledby="vl-tab-day">
      <div class="vl-staff__grid">
        <section class="vl-panel" aria-label="Agenda del día">
          <div class="vl-panel__head"><h2 class="vl-h4" data-vl-day-title>Hoy · por hora</h2><div class="vl-row" style="gap: .4rem"><span class="vl-status vl-status--pendiente">Por confirmar</span><span class="vl-status vl-status--confirmada">Confirmada</span><span class="vl-status vl-status--llego">Llegó</span><span class="vl-status vl-status--compro">Compró</span><span class="vl-status vl-status--noasistio">No asistió</span></div></div>
          <div class="vl-agenda" data-vl-agenda></div>
        </section>
        <aside class="vl-panel vl-detail" aria-label="Detalle de la cita" data-vl-detail></aside>
      </div>
    </div>
    <div id="vl-view-week" role="tabpanel" aria-labelledby="vl-tab-week" hidden>
      <section class="vl-panel" aria-label="Semana"><div class="vl-panel__head"><h2 class="vl-h4" data-vl-week-title>Semana</h2><span class="vl-meta" data-vl-week-note></span></div>
        <div class="vl-week" data-vl-week></div>
      </section>
    </div>
    <div class="vl-grid-2" style="gap: 1.25rem; align-items: start">
      <section class="vl-panel" id="piezas" aria-label="Piezas para preparar"><div class="vl-panel__head"><h2 class="vl-h4">Piezas para preparar hoy</h2><span class="vl-meta">Reservadas desde el sitio</span></div>
        <ul class="vl-prep" data-vl-prep></ul></section>
<?php if ( $villeda_leads_ok ) : ?>
      <section class="vl-panel" id="leads" aria-label="Leads de WhatsApp"><div class="vl-panel__head"><h2 class="vl-h4">Leads del sitio (WhatsApp)</h2><span class="vl-meta">Joyería, boda y relojes</span></div>
        <ul class="vl-leads">
<?php foreach ( $villeda_leads as $villeda_l ) : ?>
          <li><b><?php echo esc_html( $villeda_l['title'] ); ?></b><span class="vl-meta"><?php echo esc_html( $villeda_l['meta'] ); ?></span></li>
<?php endforeach; ?>
<?php if ( ! $villeda_leads ) : ?>
          <li><span class="vl-meta">Aún no hay leads.</span></li>
<?php endif; ?>
        </ul></section>
<?php endif; ?>
    </div>
  </div>
</div>
