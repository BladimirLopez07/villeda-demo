<?php
/**
 * Check 13 (PHP half): villeda-core, run in-process with `bin/wp eval-file tests/lib/core_test.php`.
 * Every record the test creates (stores, appointments, leads, users, products) is deleted at the end; the end also
 * asserts that nothing is left. Prints "ok ..." / "FAIL ..." lines and a final "13-core: N passed, M failed" line.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}

$GLOBALS['t_pass']     = 0;
$GLOBALS['t_fail']     = 0;
$GLOBALS['t_posts']    = array();
$GLOBALS['t_users']    = array();
$GLOBALS['t_mail']     = array();
$GLOBALS['t_fake_ips'] = array();
$GLOBALS['t_orders']   = array();
$GLOBALS['t_terms']    = array();
$GLOBALS['t_mail_fail'] = false;

function t( $name, $cond, $detail = '' ) {
	if ( $cond ) {
		++$GLOBALS['t_pass'];
		echo "ok   $name\n";
	} else {
		++$GLOBALS['t_fail'];
		echo "FAIL $name" . ( '' !== $detail ? " -- $detail" : '' ) . "\n";
	}
}

function t_count( $type ) {
	return count( get_posts( array( 'post_type' => $type, 'post_status' => 'any', 'posts_per_page' => -1, 'fields' => 'ids' ) ) );
}

function t_ip( $ip ) {
	$_SERVER['REMOTE_ADDR'] = $ip;
	foreach ( array( 'appointments', 'leads', 'manage' ) as $b ) {
		delete_transient( villeda_core_rate_key( $ip, $b ) );
	}
	$GLOBALS['t_fake_ips'][] = $ip;
}

/** Call a route in-process. */
function t_req( $method, $route, $params = array(), $nonce = true ) {
	$r = new WP_REST_Request( $method, '/villeda/v1' . $route );
	foreach ( $params as $k => $v ) {
		$r->set_param( $k, $v );
	}
	if ( true === $nonce ) {
		$r->set_header( 'X-WP-Nonce', wp_create_nonce( 'wp_rest' ) );
	} elseif ( $nonce ) {
		$r->set_header( 'X-WP-Nonce', $nonce );
	}
	$res = rest_do_request( $r );
	return array( $res->get_status(), $res->get_data() );
}

function t_store( $name, $extra = array() ) {
	$id = wp_insert_post( array( 'post_type' => 'vl_store', 'post_status' => 'publish', 'post_title' => $name, 'post_name' => sanitize_title( $name ) ) );
	$hours = array();
	foreach ( array( 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun' ) as $d ) {
		$hours[ $d ] = array( 'open' => '10:00', 'close' => '20:00' );
	}
	$meta = array_merge(
		array(
			'vl_hours' => $hours, 'vl_slot_length' => 30, 'vl_capacity' => 2, 'vl_min_notice' => 2, 'vl_booking_window' => 30,
			'vl_active' => true, 'vl_notify_email' => 'vl-core-test-store@example.com', 'vl_closed_dates' => array(),
			'vl_address' => 'Calle 1', 'vl_waze' => 'Test, Guatemala',
		),
		$extra
	);
	foreach ( $meta as $k => $v ) {
		update_post_meta( $id, $k, $v );
	}
	$GLOBALS['t_posts'][] = $id;
	return $id;
}

function t_user( $role, $stores = array() ) {
	$login = 'vl-core-test-' . wp_generate_password( 6, false, false );
	$id    = wp_insert_user( array( 'user_login' => strtolower( $login ), 'user_email' => strtolower( $login ) . '@example.com', 'user_pass' => wp_generate_password( 24 ), 'role' => $role ) );
	$GLOBALS['t_users'][] = $id;
	if ( $stores ) {
		update_user_meta( $id, 'vl_stores', $stores );
	}
	return $id;
}

function t_book( $store, $date, $time, $extra = array() ) {
	list( $code, $data ) = t_req( 'POST', '/appointments', array_merge( array( 'store' => $store, 'date' => $date, 'time' => $time, 'product_ref' => 'Referencia de prueba', 'name' => 'Cliente Prueba', 'whatsapp' => '5555-1234', 'email' => 'vl-core-test-client@example.com' ), $extra ) );
	if ( 201 === $code ) {
		$GLOBALS['t_posts'][] = $data['id'];
	}
	return array( $code, $data );
}

function t_cleanup() {
	foreach ( array_unique( $GLOBALS['t_posts'] ) as $id ) {
		wp_delete_post( $id, true );
	}
	// Orders live in WooCommerce's own tables (HPOS): wp_delete_post() does not remove them.
	foreach ( array_unique( $GLOBALS['t_orders'] ) as $oid ) {
		$o = wc_get_order( $oid );
		if ( $o ) {
			$o->delete( true );
		}
	}
	foreach ( array_reverse( $GLOBALS['t_terms'] ) as $term ) {
		wp_delete_term( $term, 'product_cat' );
	}
	require_once ABSPATH . 'wp-admin/includes/user.php';
	foreach ( $GLOBALS['t_users'] as $id ) {
		wp_delete_user( $id );
	}
	foreach ( $GLOBALS['t_fake_ips'] as $ip ) {
		foreach ( array( 'appointments', 'leads', 'manage' ) as $b ) {
			delete_transient( villeda_core_rate_key( $ip, $b ) );
		}
	}
}

$start = array(
	'appointments' => t_count( 'vl_appointment' ),
	'leads'        => t_count( 'vl_lead' ),
	'stores'       => t_count( 'vl_store' ),
	'orders'       => count( wc_get_orders( array( 'limit' => -1, 'status' => 'any', 'return' => 'ids' ) ) ),
	'users'        => count( get_users( array( 'search' => 'vl-core-test-*', 'search_columns' => array( 'user_login' ) ) ) ),
);
// Leftovers of a crashed earlier run.
foreach ( get_users( array( 'search' => 'vl-core-test-*', 'search_columns' => array( 'user_login' ) ) ) as $u ) {
	require_once ABSPATH . 'wp-admin/includes/user.php';
	wp_delete_user( $u->ID );
}
foreach ( get_posts( array( 'post_type' => 'vl_store', 'post_status' => 'any', 'posts_per_page' => -1, 'post_name__in' => array( 'tienda-prueba-a', 'tienda-prueba-b', 'tienda-prueba' ) ) ) as $p ) {
	wp_delete_post( $p->ID, true );
}
$start['stores'] = t_count( 'vl_store' );
$start['users']  = 0;

// Capture every email instead of sending it.
add_filter(
	'pre_wp_mail',
	function ( $null, $atts ) {
		if ( $GLOBALS['t_mail_fail'] ) {
			return false; // A failed send (B4).
		}
		$GLOBALS['t_mail'][] = $atts;
		return true;
	},
	10,
	2
);
// A fixed clock: Monday 2026-12-07 08:00 in Guatemala.
$GLOBALS['t_now'] = ( new DateTimeImmutable( '2026-12-07 08:00', new DateTimeZone( 'America/Guatemala' ) ) )->getTimestamp();
add_filter( 'villeda_core_now', function () { return $GLOBALS['t_now']; } );
$set_now = function ( $s ) { $GLOBALS['t_now'] = ( new DateTimeImmutable( $s, new DateTimeZone( 'America/Guatemala' ) ) )->getTimestamp(); };

try {
	// ---- Plugin, post types -------------------------------------------------------------------------------------
	t( 'plugin is active', is_plugin_active( 'villeda-core/villeda-core.php' ) );
	foreach ( array( 'vl_store', 'vl_appointment', 'vl_lead' ) as $pt ) {
		$o = get_post_type_object( $pt );
		t( "$pt is registered and not public", $o && ! $o->public && ! $o->publicly_queryable && ! $o->show_in_rest && false === $o->rewrite );
	}
	t( 'cron: hourly reminders scheduled', (bool) wp_next_scheduled( 'villeda_core_send_reminders' ) && 'hourly' === wp_get_schedule( 'villeda_core_send_reminders' ) );
	t( 'roles exist', get_role( 'vl_manager' ) && get_role( 'vl_advisor' ) && get_role( 'administrator' )->has_cap( 'vl_manage_all_stores' ) );

	// ---- The 7 stores match the Tiendas board -------------------------------------------------------------------
	$html = file_get_contents( ABSPATH . '../../design/Tiendas.dc.html' );
	preg_match( '/const S = (\[.*?\]);\s*\n/s', $html, $mm );
	$board = $mm ? json_decode( $mm[1], true ) : array();
	t( 'board parsed: 7 stores', 7 === count( $board ) );
	$slugs = array( 'oak' => 'oakland-place', 'gpr' => 'galerias-la-pradera', 'pro' => 'cc-proceres', 'mir' => 'cc-miraflores', 'per' => 'cc-peri-roosevelt', 'por' => 'cc-portales', 'prc' => 'cc-pradera-concepcion' );
	$order = array();
	foreach ( $board as $row ) {
		$s = villeda_core_find_store( $slugs[ $row['id'] ] ?? 'x' );
		t( "store {$row['name']} exists", (bool) $s );
		if ( ! $s ) {
			continue;
		}
		$order[] = $s['id'];
		t( "store {$row['name']} fields match the board", $s['name'] === $row['name'] && $s['zone'] === $row['zone'] && $s['address'] === $row['address']
			&& implode( ' · ', $s['phones'] ) === $row['phone'] && $s['tel'] === $row['tel'] && $s['waze'] === $row['waze'],
			wp_json_encode( array( $s['name'], $s['zone'], $s['address'], $s['phones'], $s['tel'], $s['waze'] ) ) );
		$ok = true;
		foreach ( villeda_core_weekdays() as $d ) {
			$ok = $ok && ( $s['hours'][ $d ] ?? null ) === array( 'open' => '10:00', 'close' => '20:00' );
		}
		t( "store {$row['name']} settings (Mon-Sun 10-20, 30 min, cap 2, 2 h, 30 d, email)", $ok && 30 === $s['slot_length'] && 2 === $s['capacity'] && 2 === $s['min_notice'] && 30 === $s['window'] && $s['active'] && 'info@joyeriasvilleda.com' === $s['notify_email'] );
	}
	t( 'seed is idempotent: still 7 stores after a second run', 7 === $start['stores'] );
	list( $code, $list ) = t_req( 'GET', '/stores', array(), false );
	t( 'GET /stores public: 7 stores, no notification email', 200 === $code && 7 === count( $list ) && false === strpos( wp_json_encode( $list ), 'info@joyeriasvilleda.com' ) && array_key_exists( 'today', $list[0] ) );
	t( 'GET /stores follows the board order', wp_list_pluck( $list, 'id' ) === $order );

	// ---- Slots --------------------------------------------------------------------------------------------------
	t( 'build_slots 10-20 every 30 min = 20 slots, last 19:30', ( function () { $s = villeda_core_build_slots( '10:00', '20:00', 30 ); return 20 === count( $s ) && '10:00' === $s[0] && '19:30' === end( $s ); } )() );
	$A = t_store( 'Tienda Prueba A', array( 'vl_closed_dates' => array( '2026-12-09' ), 'vl_hours' => array(
		'mon' => array( 'open' => '10:00', 'close' => '20:00' ), 'tue' => array( 'open' => '11:00', 'close' => '13:00' ),
		'wed' => array( 'open' => '10:00', 'close' => '20:00' ), 'thu' => array( 'open' => '10:00', 'close' => '20:00' ),
		'fri' => array( 'open' => '10:00', 'close' => '20:00' ), 'sat' => array( 'open' => '10:00', 'close' => '20:00' ),
	) ) );
	$B = t_store( 'Tienda Prueba B' );
	$sa = villeda_core_store_data( $A );
	$slots = function ( $date ) use ( $A ) { return villeda_core_free_slots( villeda_core_store_data( $A ), $date ); };

	$set_now( '2026-12-07 08:00' );
	$s = $slots( '2026-12-07' );
	t( 'now 08:00 (notice 2 h): first slot 10:00 is allowed exactly at the notice boundary, last is 19:30, 20 slots', 20 === count( $s ) && '10:00' === $s[0] && '19:30' === end( $s ) && ! in_array( '20:00', $s, true ), implode( ',', $s ) );
	$set_now( '2026-12-07 08:01' );
	$s = $slots( '2026-12-07' );
	t( 'now 08:01: 10:00 is gone (under 2 h), first slot 10:30', '10:30' === $s[0] );
	$set_now( '2026-12-07 17:45' );
	$s = $slots( '2026-12-07' );
	t( 'now 17:45: only 19:45 onwards would qualify, so none (last slot 19:30)', array() === $s, implode( ',', $s ) );
	$set_now( '2026-12-07 17:30' );
	t( 'now 17:30: only 19:30 left', array( '19:30' ) === $slots( '2026-12-07' ) );
	$set_now( '2026-12-07 08:00' );
	t( 'Tuesday hours 11-13: 4 slots', array( '11:00', '11:30', '12:00', '12:30' ) === $slots( '2026-12-08' ) );
	t( 'closed date (holiday): no slots', array() === $slots( '2026-12-09' ) );
	t( 'sunday (no hours): no slots', array() === $slots( '2026-12-13' ) );
	t( 'yesterday: no slots', array() === $slots( '2026-12-06' ) );
	t( 'window: 30 days ahead (2027-01-06) has slots', count( $slots( '2027-01-06' ) ) > 0 );
	t( 'window: day 31 (2027-01-07) has none', array() === $slots( '2027-01-07' ) );
	update_post_meta( $A, 'vl_active', false );
	t( 'inactive store: no slots and not in GET /stores', array() === $slots( '2026-12-08' ) && ! in_array( $A, wp_list_pluck( t_req( 'GET', '/stores', array(), false )[1], 'id' ), true ) );
	update_post_meta( $A, 'vl_active', true );
	t( 'pure function: capacity counts', array( '11:30', '12:00', '12:30' ) === villeda_core_compute_free_slots( $sa, '2026-12-08', $GLOBALS['t_now'], array( '11:00' => 2 ) ) && in_array( '11:00', villeda_core_compute_free_slots( $sa, '2026-12-08', $GLOBALS['t_now'], array( '11:00' => 1 ) ), true ) );
	list( $code, $d ) = t_req( 'GET', '/slots', array( 'store' => 'tienda-prueba-a', 'date' => '2026-12-08' ), false );
	t( 'GET /slots public by slug', 200 === $code && array( '11:00', '11:30', '12:00', '12:30' ) === $d['slots'] );
	list( $code, $d ) = t_req( 'GET', '/slots', array( 'store' => $A, 'date' => '2026-02-31' ), false );
	t( 'GET /slots bad date: 400 in Spanish', 400 === $code && 'Elige una fecha válida.' === $d['message'] );

	// ---- POST /appointments ------------------------------------------------------------------------------------
	t_ip( '203.0.113.10' );
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-08', 'time' => '11:00', 'name' => 'X Y', 'whatsapp' => '55551234', 'email' => 'a@example.com' ), false );
	t( 'POST without nonce: 403 in Spanish', 403 === $code && false !== strpos( $d['message'], 'Recarga la página' ) );
	list( $code ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-08', 'time' => '11:00' ), 'badnonce' );
	t( 'POST with a wrong nonce: 403', 403 === $code );
	$GLOBALS['t_mail'] = array();
	list( $code, $a1 ) = t_book( $A, '2026-12-08', '11:00', array( 'source' => 'chatbot', 'utm_source' => 'ig', 'utm_campaign' => 'navidad', 'interest' => 'wedding', 'product_ref' => 'Anillo solitario', 'notes' => 'Prefiero la tarde' ) );
	t( 'POST with a nonce: 201', 201 === $code, wp_json_encode( $a1 ) );
	$id1 = $a1['id'] ?? 0;
	t( 'stored: pending, store, date, time, source, UTM, interest, product ref, token, created, log', 'pending' === get_post_meta( $id1, 'vl_status', true ) && (int) get_post_meta( $id1, 'vl_store_id', true ) === $A
		&& '2026-12-08' === get_post_meta( $id1, 'vl_date', true ) && '11:00' === get_post_meta( $id1, 'vl_time', true ) && 'chatbot' === get_post_meta( $id1, 'vl_source', true )
		&& 'ig' === get_post_meta( $id1, 'vl_utm_source', true ) && 'navidad' === get_post_meta( $id1, 'vl_utm_campaign', true ) && 'wedding' === get_post_meta( $id1, 'vl_interest', true )
		&& 'Anillo solitario' === get_post_meta( $id1, 'vl_product_ref', true ) && 32 === strlen( (string) get_post_meta( $id1, 'vl_manage_token', true ) )
		&& (int) get_post_meta( $id1, 'vl_created', true ) === $GLOBALS['t_now'] && 1 === count( get_post_meta( $id1, 'vl_status_log', true ) ) );
	t( 'whatsapp normalised with country code', '50255551234' === get_post_meta( $id1, 'vl_client_whatsapp', true ) );
	t( 'response: summary and manage links, no other client data', isset( $a1['manage']['cancel_url'], $a1['manage']['reschedule_url'], $a1['manage']['whatsapp_url'] ) && ! isset( $a1['client'] ) && ! isset( $a1['store']['notify_email'] ) && 'Tienda Prueba A' === $a1['store']['name'] );
	$to = wp_list_pluck( $GLOBALS['t_mail'], 'to' );
	t( 'emails: client confirmation + store notice', 2 === count( $GLOBALS['t_mail'] ) && in_array( 'vl-core-test-client@example.com', array_map( 'strval', array_map( function ( $x ) { return is_array( $x ) ? $x[0] : $x; }, $to ) ), true ) && in_array( 'vl-core-test-store@example.com', array_map( function ( $x ) { return is_array( $x ) ? $x[0] : $x; }, $to ), true ) );
	$client_mail = $GLOBALS['t_mail'][0]['message'] ?? '';
	t( 'client email: Spanish, store, date, time, address, Waze, manage links, WhatsApp +502 5344-4405 prefilled', false !== strpos( $client_mail, 'Tienda Prueba A' ) && false !== strpos( $client_mail, 'martes 8 de diciembre de 2026' ) && false !== strpos( $client_mail, '11:00' )
		&& false !== strpos( $client_mail, 'Calle 1' ) && false !== strpos( $client_mail, 'waze.com/ul?q=' ) && false !== strpos( $client_mail, 'accion=cancelar' ) && false !== strpos( $client_mail, 'accion=reprogramar' )
		&& false !== strpos( $client_mail, 'https://wa.me/50253444405?text=' ) && false !== strpos( $client_mail, 'Tu cita est' ) );
	$store_mail = $GLOBALS['t_mail'][1]['message'] ?? '';
	t( 'store email: client contact and notes', false !== strpos( $store_mail, 'Cliente Prueba' ) && false !== strpos( $store_mail, '50255551234' ) && false !== strpos( $store_mail, 'Prefiero la tarde' ) );

	t( 'store email: a wa.me link to the client with a prefilled message (B6)', 1 === preg_match( '#href="https://wa\.me/50255551234\?text=[^"]+"#', $store_mail ) );

	// Validation, in Spanish.
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => 'no-existe', 'date' => '2026-13-45', 'time' => '25:00', 'name' => '', 'whatsapp' => '12', 'email' => 'no-es-correo', 'interest' => 'x' ) );
	t( 'validation: 400 with Spanish messages per field', 400 === $code && 'Elige una tienda válida.' === $d['data']['fields']['store'] && 'Escribe tu nombre.' === $d['data']['fields']['name']
		&& 'Escribe un correo válido.' === $d['data']['fields']['email'] && isset( $d['data']['fields']['whatsapp'], $d['data']['fields']['date'], $d['data']['fields']['time'], $d['data']['fields']['interest'] ), wp_json_encode( $d ) );
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-08', 'time' => '09:00', 'product_ref' => 'Reloj', 'name' => 'Ana', 'whatsapp' => '55551234', 'email' => 'a@example.com' ) );
	t( 'a time outside the hours is rejected (409, Spanish)', 409 === $code && false !== strpos( $d['message'], 'ya no está disponible' ) );
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-09', 'time' => '11:00', 'product_ref' => 'Reloj', 'name' => 'Ana', 'whatsapp' => '55551234', 'email' => 'a@example.com' ) );
	t( 'a closed date is rejected', 409 === $code );
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-08', 'time' => '11:00', 'name' => 'Ana', 'whatsapp' => '55551234', 'email' => 'a@example.com', 'product_id' => $id1 ) );
	t( 'a product id that is not a product is rejected', 400 === $code && isset( $d['data']['fields']['product_id'] ) );

	t_ip( '203.0.113.12' );
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-11', 'time' => '16:00', 'name' => 'Ana', 'whatsapp' => '55551234', 'email' => 'a@example.com' ) );
	t( 'a booking with no product and no reference: 400 in Spanish, on the product_ref field', 400 === $code && 'Dinos qué producto o referencia te interesa.' === ( $d['data']['fields']['product_ref'] ?? '' ), wp_json_encode( $d ) );
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-11', 'time' => '16:00', 'interest' => 'service', 'product_ref' => '   ', 'name' => 'Ana', 'whatsapp' => '55551234', 'email' => 'a@example.com' ) );
	t( 'Servicio needs the model too (a blank reference is rejected)', 400 === $code && isset( $d['data']['fields']['product_ref'] ) );
	list( $code, $d ) = t_book( $A, '2026-12-11', '16:00', array( 'interest' => 'service', 'product_ref' => 'Omega Seamaster 1998' ) );
	t( 'Servicio with a typed model is accepted and stored', 201 === $code && 'Omega Seamaster 1998' === get_post_meta( $d['id'], 'vl_product_ref', true ) );
	$pw = new WC_Product_Simple();
	$pw->set_name( 'vl-core-test only id' );
	$pw->save();
	$GLOBALS['t_posts'][] = $pw->get_id();
	list( $code, $d ) = t_book( $A, '2026-12-11', '16:30', array( 'product_ref' => '', 'product_id' => $pw->get_id() ) );
	t( 'a product id alone satisfies the field', 201 === $code && $pw->get_id() === (int) get_post_meta( $d['id'], 'vl_product_id', true ) );

	// Capacity.
	t_ip( '203.0.113.11' );
	list( $code, $a2 ) = t_book( $A, '2026-12-08', '11:00', array( 'name' => 'Segunda Persona' ) );
	t( 'second booking at the same slot works (capacity 2)', 201 === $code );
	t( 'the slot is gone from GET /slots', ! in_array( '11:00', t_req( 'GET', '/slots', array( 'store' => $A, 'date' => '2026-12-08' ), false )[1]['slots'], true ) );
	$n = count( $GLOBALS['t_mail'] );
	list( $code, $d ) = t_book( $A, '2026-12-08', '11:00', array( 'name' => 'Tercera Persona' ) );
	t( 'third booking at that slot: 409 in Spanish, nothing stored, no email', 409 === $code && false !== strpos( $d['message'], 'ya no está disponible' ) && count( $GLOBALS['t_mail'] ) === $n && 2 === array_sum( villeda_core_booked_counts( $A, '2026-12-08' ) ) );
	list( $code ) = t_book( $B, '2026-12-08', '11:00' );
	t( 'same time at another store is independent', 201 === $code );

	// Honeypot and rate limit.
	t_ip( '203.0.113.20' );
	$before = t_count( 'vl_appointment' );
	list( $code, $d ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-08', 'time' => '12:00', 'name' => 'Bot Bot', 'whatsapp' => '55551234', 'email' => 'a@example.com', 'website' => 'http://spam' ) );
	t( 'honeypot filled: rejected, nothing stored', 400 === $code && 'villeda_spam' === $d['code'] && t_count( 'vl_appointment' ) === $before );
	t_ip( '203.0.113.30' );
	$codes = array();
	for ( $i = 0; $i < 6; $i++ ) {
		list( $c ) = t_req( 'POST', '/appointments', array( 'store' => $A, 'date' => '2026-12-10', 'time' => sprintf( '%02d:00', 10 + $i ), 'product_ref' => 'Reloj', 'name' => 'Rate Limit', 'whatsapp' => '55551234', 'email' => 'rl@example.com' ) );
		$codes[] = $c;
	}
	foreach ( get_posts( array( 'post_type' => 'vl_appointment', 'post_status' => 'any', 'posts_per_page' => -1, 'fields' => 'ids', 'meta_key' => 'vl_client_name', 'meta_value' => 'Rate Limit' ) ) as $rid ) {
		$GLOBALS['t_posts'][] = $rid;
	}
	t( 'rate limit: 5 accepted, the 6th gets 429 in Spanish', array( 201, 201, 201, 201, 201, 429 ) === $codes, implode( ',', $codes ) );
	t_ip( '203.0.113.31' );
	list( $code ) = t_book( $A, '2026-12-11', '10:00' );
	t( 'rate limit is per IP: another IP is accepted', 201 === $code );

	// ---- Leads -------------------------------------------------------------------------------------------------
	t_ip( '203.0.113.40' );
	list( $code ) = t_req( 'POST', '/leads', array( 'topic' => 'wedding' ), false );
	t( 'POST /leads without nonce: 403', 403 === $code );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'wedding', 'answers' => array( 'pieza' => 'anillo', 'cuando' => 'en 3 meses' ), 'name' => 'Lead Prueba', 'whatsapp' => '55550000', 'source_page' => 'https://example.com/boda/', 'email' => 'lead@example.com' ) );
	$lid = $d['id'] ?? 0;
	$GLOBALS['t_posts'][] = $lid;
	t( 'POST /leads: 201, stored with JSON answers, status new', 201 === $code && 'new' === get_post_meta( $lid, 'vl_status', true ) && array( 'pieza' => 'anillo', 'cuando' => 'en 3 meses' ) === json_decode( get_post_meta( $lid, 'vl_answers', true ), true ) && 'wedding' === get_post_meta( $lid, 'vl_topic', true ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'nope', 'email' => 'mal' ) );
	t( 'POST /leads validation in Spanish', 400 === $code && 'Elige un tema válido.' === $d['data']['fields']['topic'] && 'Escribe un correo válido.' === $d['data']['fields']['email'] );
	// Flag 65: a lead needs a name and at least one valid contact (WhatsApp or email).
	t_ip( '203.0.113.42' );
	$leads_before = t_count( 'vl_lead' );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact' ) );
	t( 'POST /leads without name or contact: 400 with Spanish field errors', 400 === $code && 'Escribe tu nombre.' === ( $d['data']['fields']['name'] ?? '' ) && 'Escribe un WhatsApp o un correo para que podamos responderte.' === ( $d['data']['fields']['whatsapp'] ?? '' ) && 'Escribe un WhatsApp o un correo para que podamos responderte.' === ( $d['data']['fields']['email'] ?? '' ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'name' => 'Lead Sin Contacto' ) );
	t( 'POST /leads with a name but no contact: 400', 400 === $code && ! isset( $d['data']['fields']['name'] ) && isset( $d['data']['fields']['whatsapp'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'whatsapp' => '55550000' ) );
	t( 'POST /leads with a contact but no name: 400 on name only', 400 === $code && 'Escribe tu nombre.' === ( $d['data']['fields']['name'] ?? '' ) && 1 === count( $d['data']['fields'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'name' => 'Lead Mal', 'whatsapp' => '123' ) );
	t( 'POST /leads with a bad WhatsApp and nothing else: 400 on WhatsApp', 400 === $code && isset( $d['data']['fields']['whatsapp'] ) );
	t( 'POST /leads rejected requests create no lead', t_count( 'vl_lead' ) === $leads_before );
	t_ip( '203.0.113.43' );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'name' => 'Lead Solo Correo', 'email' => 'solo@example.com' ) );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'POST /leads with a name and only an email: 201', 201 === $code );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'name' => 'Lead Solo WhatsApp', 'whatsapp' => '5555-0000' ) );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'POST /leads with a name and only a WhatsApp (the Boda form): 201', 201 === $code );
	// Estados board "Avísame cuando llegue": ONE contact field, no name. Only topic notify_me may skip the name; it needs a
	// contact and a published product.
	t_ip( '203.0.113.44' );
	$nm_prod = new WC_Product_Simple();
	$nm_prod->set_name( 'vl-core-test notify' );
	$nm_prod->set_status( 'publish' );
	$nm_prod->save();
	$nm_draft = new WC_Product_Simple();
	$nm_draft->set_name( 'vl-core-test notify draft' );
	$nm_draft->set_status( 'draft' );
	$nm_draft->save();
	$GLOBALS['t_posts'][] = $nm_prod->get_id();
	$GLOBALS['t_posts'][] = $nm_draft->get_id();
	$leads_before = t_count( 'vl_lead' );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_me', 'email' => 'avisar@example.com', 'product_id' => $nm_prod->get_id() ) );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'POST /leads notify_me with an email and a product, no name: 201', 201 === $code && (int) get_post_meta( $d['id'] ?? 0, 'vl_product_id', true ) === $nm_prod->get_id() );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_me', 'whatsapp' => '5555-0000', 'product_id' => $nm_prod->get_id() ) );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'POST /leads notify_me with a WhatsApp and a product, no name: 201', 201 === $code );
	t_ip( '203.0.113.45' );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_me', 'product_id' => $nm_prod->get_id() ) );
	t( 'POST /leads notify_me without contact: 400 on the contact, not on the name', 400 === $code && isset( $d['data']['fields']['whatsapp'] ) && ! isset( $d['data']['fields']['name'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_me', 'email' => 'avisar@example.com' ) );
	t( 'POST /leads notify_me without a product: 400 on product_id', 400 === $code && isset( $d['data']['fields']['product_id'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_me', 'email' => 'avisar@example.com', 'product_id' => $nm_draft->get_id() ) );
	t( 'POST /leads notify_me for an unpublished product: 400 on product_id', 400 === $code && isset( $d['data']['fields']['product_id'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_me', 'email' => 'avisar@example.com', 'product_id' => 999999999 ) );
	t( 'POST /leads notify_me for a product that does not exist: 400 on product_id', 400 === $code && isset( $d['data']['fields']['product_id'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'email' => 'avisar@example.com', 'product_id' => $nm_prod->get_id() ) );
	t( 'POST /leads: the name stays required for every other topic', 400 === $code && 'Escribe tu nombre.' === ( $d['data']['fields']['name'] ?? '' ) );
	t( 'POST /leads notify_me rejected requests create no lead', t_count( 'vl_lead' ) === $leads_before + 2 );
	t_ip( '203.0.113.40' );
	list( $code ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'website' => 'x' ) );
	t( 'POST /leads honeypot rejects', 400 === $code );
	t_ip( '203.0.113.41' );
	$codes = array();
	for ( $i = 0; $i < 6; $i++ ) {
		list( $c, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'contact', 'name' => 'Lead RL', 'email' => 'rl@example.com' ) );
		$codes[] = $c;
		if ( ! empty( $d['id'] ) ) {
			$GLOBALS['t_posts'][] = $d['id'];
		}
	}
	t( 'POST /leads rate limit: 6th gets 429', 429 === $codes[5] && 201 === $codes[4], implode( ',', $codes ) );

	// ---- Step 7: the assistant's leads, nonce and watch results ---------------------------------------------------------
	t_ip( '203.0.113.45' );
	$leads_before = t_count( 'vl_lead' );
	t( 'lead topics include chatbot and notify_search', isset( villeda_core_lead_topics()['chatbot'], villeda_core_lead_topics()['notify_search'] ) && 'Asistente virtual' === villeda_core_lead_topics()['chatbot'] );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot', 'answers' => array( 'message' => 'Hola, vengo del asistente del sitio.', 'source' => 'chatbot' ), 'source_page' => 'https://example.com/?vl-core-test=1' ) );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'POST /leads topic chatbot with answers and no name or contact: 201, stored with no name, WhatsApp or email', 201 === $code && 'chatbot' === get_post_meta( $d['id'] ?? 0, 'vl_topic', true ) && '' === get_post_meta( $d['id'], 'vl_client_name', true ) && '' === get_post_meta( $d['id'], 'vl_client_whatsapp', true ) && 'chatbot' === ( json_decode( get_post_meta( $d['id'], 'vl_answers', true ), true )['source'] ?? '' ) );
	$any_product = wc_get_products( array( 'limit' => 1, 'status' => 'publish', 'return' => 'ids' ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot', 'answers' => array( 'message' => 'x' ), 'product_id' => $any_product[0] ) );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'POST /leads topic chatbot with a product: 201 and the product is stored', 201 === $code && (int) get_post_meta( $d['id'] ?? 0, 'vl_product_id', true ) === $any_product[0] );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot' ) );
	t( 'POST /leads topic chatbot without answers: 400 on answers', 400 === $code && isset( $d['data']['fields']['answers'] ) && 1 === count( $d['data']['fields'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot', 'answers' => array( 'message' => '' ) ) );
	t( 'POST /leads topic chatbot with only empty answers: 400 on answers', 400 === $code && isset( $d['data']['fields']['answers'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot', 'answers' => array( 'message' => 'x' ), 'whatsapp' => '123' ) );
	t( 'POST /leads topic chatbot with a bad WhatsApp: 400 on WhatsApp (given contacts are still checked)', 400 === $code && isset( $d['data']['fields']['whatsapp'] ) );
	list( $code ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot', 'answers' => array( 'message' => 'x' ) ), false );
	t( 'POST /leads topic chatbot without nonce: 403', 403 === $code );
	t_ip( '203.0.113.70' );
	list( $code ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot', 'answers' => array( 'message' => 'x' ), 'website' => 'bot' ) );
	t( 'POST /leads topic chatbot with the honeypot filled: 400', 400 === $code );
	t_ip( '203.0.113.71' );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_search', 'answers' => array( 'genero' => 'mujer', 'marca' => 'Longines' ), 'email' => 'buscar@example.com' ) );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'POST /leads notify_search with the search answers and an email, no name: 201', 201 === $code && 'notify_search' === get_post_meta( $d['id'] ?? 0, 'vl_topic', true ) && 'buscar@example.com' === get_post_meta( $d['id'], 'vl_client_email', true ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_search', 'answers' => array( 'genero' => 'mujer' ) ) );
	t( 'POST /leads notify_search without a contact: 400 on the contact, not on the name', 400 === $code && isset( $d['data']['fields']['whatsapp'] ) && ! isset( $d['data']['fields']['name'] ) );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'notify_search', 'email' => 'buscar@example.com' ) );
	t( 'POST /leads notify_search without answers: 400 on answers', 400 === $code && isset( $d['data']['fields']['answers'] ) );
	t( 'POST /leads assistant rejected requests create no lead', t_count( 'vl_lead' ) === $leads_before + 3 );
	// GET /nonce: fresh, never cached, accepted by the POST routes.
	$r = new WP_REST_Request( 'GET', '/villeda/v1/nonce' );
	$res = rest_do_request( $r );
	$nonce = $res->get_data()['nonce'] ?? '';
	t( 'GET /nonce returns a wp_rest nonce with no-store headers', 200 === $res->get_status() && wp_verify_nonce( $nonce, 'wp_rest' ) && false !== strpos( (string) ( $res->get_headers()['Cache-Control'] ?? '' ), 'no-store' ) );
	t_ip( '203.0.113.46' );
	list( $code, $d ) = t_req( 'POST', '/leads', array( 'topic' => 'chatbot', 'answers' => array( 'message' => 'con el nonce de /nonce' ) ), $nonce );
	$GLOBALS['t_posts'][] = $d['id'] ?? 0;
	t( 'a nonce from /nonce is accepted by POST /leads', 201 === $code );
	// GET /relojes: the assistant's watch results: published, catalog-visible watches only.
	$relojes = get_term_by( 'slug', 'relojes', 'product_cat' );
	$mk = function ( $name, $status, $vis, $sku ) use ( $relojes ) {
		$p = new WC_Product_Simple();
		$p->set_name( $name );
		$p->set_status( $status );
		$p->set_regular_price( '1234' );
		$p->set_sku( $sku );
		$p->set_catalog_visibility( $vis );
		$p->set_category_ids( array( $relojes->term_id ) );
		$id = $p->save();
		$GLOBALS['t_posts'][] = $id;
		return $id;
	};
	$w_ok    = $mk( 'vl-core-test reloj visible', 'publish', 'visible', 'VLCT-RELOJ-1' );
	$w_cat   = $mk( 'vl-core-test reloj catalogo', 'publish', 'catalog', 'VLCT-RELOJ-2' );
	$w_hid   = $mk( 'vl-core-test reloj oculto', 'publish', 'hidden', 'VLCT-RELOJ-3' );
	$w_srch  = $mk( 'vl-core-test reloj solo busqueda', 'publish', 'search', 'VLCT-RELOJ-4' );
	$w_draft = $mk( 'vl-core-test reloj borrador', 'draft', 'visible', 'VLCT-RELOJ-5' );
	$rq = new WP_REST_Request( 'GET', '/villeda/v1/relojes' );
	$rq->set_param( 'pmin', 1200 );
	$rq->set_param( 'pmax', 1300 );
	$rq->set_param( 'limit', 12 );
	$rd  = rest_do_request( $rq )->get_data();
	$ids = wp_list_pluck( $rd['items'], 'id' );
	t( 'GET /relojes lists published watches visible in the catalog (visible and catalog)', in_array( $w_ok, $ids, true ) && in_array( $w_cat, $ids, true ) );
	t( 'GET /relojes leaves out hidden, search-only and draft watches', ! in_array( $w_hid, $ids, true ) && ! in_array( $w_srch, $ids, true ) && ! in_array( $w_draft, $ids, true ), implode( ',', $ids ) );
	$item = $rd['items'][ array_search( $w_ok, $ids, true ) ] ?? array();
	t( 'GET /relojes item: SKU, price, link, purchasable, stores null when the watch has no availability map (= every store)', 'VLCT-RELOJ-1' === ( $item['sku'] ?? '' ) && 1234.0 === ( $item['price'] ?? 0 ) && '1,234.00' === ( $item['priceFmt'] ?? '' ) && get_permalink( $w_ok ) === ( $item['url'] ?? '' ) && true === ( $item['purchasable'] ?? null ) && array_key_exists( 'stores', $item ) && null === $item['stores'] );
	update_post_meta( $w_ok, '_vl_store_availability', array( 'oakland-place' => 'stock', 'cc-miraflores' => 'order' ) );
	$item = rest_do_request( $rq )->get_data()['items'][ array_search( $w_ok, wp_list_pluck( rest_do_request( $rq )->get_data()['items'], 'id' ), true ) ] ?? array();
	t( 'GET /relojes item with an availability map lists only those stores', array( 'oakland-place', 'cc-miraflores' ) === array_values( array_intersect( $item['stores'] ?? array(), array( 'oakland-place', 'cc-miraflores' ) ) ) && 2 === count( $item['stores'] ?? array() ), wp_json_encode( $item['stores'] ?? null ) );
	$rq2 = new WP_REST_Request( 'GET', '/villeda/v1/relojes' );
	$rq2->set_param( 'pmax', 1 );
	t( 'GET /relojes with a filter that matches nothing returns an empty list, the brands and the catalog link', array() === rest_do_request( $rq2 )->get_data()['items'] && is_array( rest_do_request( $rq2 )->get_data()['marcas'] ) && false !== strpos( rest_do_request( $rq2 )->get_data()['catalogo'], 'pmax=1' ) );
	$rq3 = new WP_REST_Request( 'GET', '/villeda/v1/relojes' );
	$rq3->set_param( 'genero', 'mujer' );
	t( 'GET /relojes never lists jewelry or wedding pieces', ! array_intersect( wp_list_pluck( rest_do_request( $rq3 )->get_data()['items'], 'sku' ), array( 'J-ORO-001', 'B-ARO-001' ) ) );

	// ---- Roles and staff routes ----------------------------------------------------------------------------------
	t_ip( '203.0.113.50' );
	list( $code, $ap_b ) = t_book( $B, '2026-12-08', '15:00', array( 'name' => 'Cliente De B' ) );
	list( $code, $ap_a ) = t_book( $A, '2026-12-08', '12:00', array( 'name' => 'Cliente De A' ) );
	$advA = t_user( 'vl_advisor', array( $A ) );
	$advB = t_user( 'vl_advisor', array( $B ) );
	$mgr  = t_user( 'vl_manager' );
	wp_set_current_user( 0 );
	list( $code ) = t_req( 'GET', '/staff/appointments', array( 'date' => '2026-12-08' ), false );
	t( 'anonymous GET staff: 401', 401 === $code );
	list( $code ) = t_req( 'PATCH', '/staff/appointments/' . $ap_a['id'], array( 'status' => 'confirmed' ), false );
	t( 'anonymous PATCH staff: 401', 401 === $code );
	$cust = t_user( 'customer' );
	wp_set_current_user( $cust );
	list( $code ) = t_req( 'GET', '/staff/appointments', array(), false );
	t( 'a customer GET staff: 403', 403 === $code );

	wp_set_current_user( $advA );
	list( $code, $d ) = t_req( 'GET', '/staff/appointments', array( 'date' => '2026-12-08', 'view' => 'day' ), false );
	$stores_seen = array_unique( array_map( function ( $x ) { return $x['store']['id']; }, $d['appointments'] ?? array() ) );
	t( 'advisor of A: staff GET returns only store A', 200 === $code && array( $A ) === array_values( $stores_seen ) && count( $d['appointments'] ) >= 3, wp_json_encode( $stores_seen ) );
	list( $code ) = t_req( 'GET', '/staff/appointments', array( 'date' => '2026-12-08', 'store' => $B ), false );
	t( 'advisor of A asking for store B: 403', 403 === $code );
	list( $code, $d ) = t_req( 'GET', '/staff/appointments', array( 'date' => '2026-12-08', 'view' => 'week' ), false );
	t( 'week view: Monday to Sunday range, still only store A', 200 === $code && '2026-12-07' === $d['from'] && '2026-12-13' === $d['to'] && ! in_array( $B, array_map( function ( $x ) { return $x['store']['id']; }, $d['appointments'] ), true ) );
	list( $code ) = t_req( 'PATCH', '/staff/appointments/' . $ap_b['id'], array( 'status' => 'confirmed' ), false );
	t( 'advisor of A PATCH on a store-B appointment: 403', 403 === $code && 'pending' === get_post_meta( $ap_b['id'], 'vl_status', true ) );
	t( 'map_meta_cap: advisor A cannot edit/read the store-B appointment, can the store-A one', ! current_user_can( 'edit_post', $ap_b['id'] ) && ! current_user_can( 'read_post', $ap_b['id'] ) && current_user_can( 'edit_post', $ap_a['id'] ) && ! current_user_can( 'delete_post', $ap_a['id'] ) );
	t( 'advisor has no store or lead caps', ! current_user_can( 'edit_vl_stores' ) && ! current_user_can( 'edit_vl_leads' ) );
	list( $code, $d ) = t_req( 'PATCH', '/staff/appointments/' . $ap_a['id'], array( 'take' => true, 'status' => 'confirmed' ), false );
	t( 'advisor takes + confirms an own-store appointment', 200 === $code && $advA === $d['assigned_advisor']['id'] && 'confirmed' === $d['status'] );
	list( $code ) = t_req( 'PATCH', '/staff/appointments/' . $ap_a['id'], array( 'status' => 'cancelled' ), false );
	t( 'advisor cannot cancel (not in the advisor list)', 400 === $code );
	list( $code, $d ) = t_req( 'PATCH', '/staff/appointments/' . $ap_a['id'], array( 'status' => 'arrived' ), false );
	t( 'advisor marks arrived', 200 === $code && 'arrived' === $d['status'] && count( $d['log'] ) >= 3 );
	list( $code, $d ) = t_req( 'PATCH', '/staff/appointments/' . $ap_a['id'], array( 'date' => '2026-12-08', 'time' => '11:00' ), false );
	t( 'advisor reschedule into a full-capacity slot (11:00 holds 2) is rejected: 409, unchanged', 409 === $code && '12:00' === get_post_meta( $ap_a['id'], 'vl_time', true ) );
	list( $code, $d ) = t_req( 'PATCH', '/staff/appointments/' . $ap_a['id'], array( 'date' => '2026-12-08', 'time' => '12:30' ), false );
	t( 'advisor reschedules to a free slot: status rescheduled, new time', 200 === $code && 'rescheduled' === $d['status'] && '12:30' === $d['time'] );
	wp_set_current_user( $advB );
	list( $code, $d ) = t_req( 'PATCH', '/staff/appointments/' . $ap_a['id'], array( 'take' => true ), false );
	t( 'advisor of B cannot touch A\'s appointment', 403 === $code );
	wp_set_current_user( $mgr );
	list( $code, $d ) = t_req( 'GET', '/staff/appointments', array( 'date' => '2026-12-08' ), false );
	$stores_seen = array_values( array_unique( array_map( function ( $x ) { return $x['store']['id']; }, $d['appointments'] ?? array() ) ) );
	sort( $stores_seen );
	$exp = array( $A, $B );
	sort( $exp );
	t( 'manager sees all stores', 200 === $code && $exp === $stores_seen );
	list( $code, $d ) = t_req( 'GET', '/staff/appointments', array( 'date' => '2026-12-08', 'store' => 'tienda-prueba-b' ), false );
	t( 'manager filters by store slug', 200 === $code && 1 <= count( $d['appointments'] ) && $B === $d['appointments'][0]['store']['id'] );
	list( $code ) = t_req( 'PATCH', '/staff/appointments/' . $ap_b['id'], array( 'assigned_advisor' => $advA ), false );
	t( 'manager cannot assign an advisor of another store (400)', 400 === $code );
	list( $code, $d ) = t_req( 'PATCH', '/staff/appointments/' . $ap_b['id'], array( 'assigned_advisor' => $advB, 'status' => 'cancelled' ), false );
	t( 'manager assigns an advisor of the store and cancels', 200 === $code && $advB === $d['assigned_advisor']['id'] && 'cancelled' === $d['status'] );
	list( $code ) = t_req( 'PATCH', '/staff/appointments/' . $ap_b['id'], array( 'order_id' => 99999999 ), false );
	t( 'order_id must be an existing order (400)', 400 === $code );
	$ord = wc_create_order();
	$GLOBALS['t_orders'][] = $ord->get_id();
	list( $code, $d ) = t_req( 'PATCH', '/staff/appointments/' . $ap_b['id'], array( 'order_id' => $ord->get_id(), 'status' => 'purchased' ), false );
	t( 'order_id recorded', 200 === $code && $ord->get_id() === $d['order_id'] );
	t( 'manager can edit stores and leads', current_user_can( 'edit_vl_stores' ) && current_user_can( 'edit_vl_leads' ) && current_user_can( 'edit_post', $A ) );
	wp_set_current_user( 0 );

	// ---- Client self-service ---------------------------------------------------------------------------------
	t_ip( '203.0.113.60' );
	list( $code, $c1 ) = t_book( $A, '2026-12-10', '14:00' );
	$tok = $c1['manage']['token'];
	$GLOBALS['t_mail'] = array();
	list( $code ) = t_req( 'POST', '/appointments/' . $c1['id'] . '/cancel', array( 'token' => 'x' . substr( $tok, 1 ) ), false );
	t( 'client cancel with a wrong token: 403, still pending', 403 === $code && 'pending' === get_post_meta( $c1['id'], 'vl_status', true ) );
	list( $code ) = t_req( 'POST', '/appointments/' . $c1['id'] . '/cancel', array(), false );
	t( 'client cancel with no token: 403', 403 === $code );
	list( $code, $d ) = t_req( 'POST', '/appointments/' . $c1['id'] . '/reschedule', array( 'token' => $tok, 'date' => '2026-12-10', 'time' => '15:00' ), false );
	t( 'client reschedule with the token: status rescheduled, new time, 2 emails', 200 === $code && 'rescheduled' === $d['status'] && '15:00' === $d['time'] && 2 === count( $GLOBALS['t_mail'] ) );
	$GLOBALS['t_mail'] = array();
	list( $code, $d ) = t_req( 'POST', '/appointments/' . $c1['id'] . '/cancel', array( 'token' => $tok ), false );
	t( 'client cancel with the token: cancelled, emails to client and store', 200 === $code && 'cancelled' === $d['status'] && 2 === count( $GLOBALS['t_mail'] ) && false !== strpos( $GLOBALS['t_mail'][0]['subject'], 'cancelada' ) );
	t( 'the cancelled slot is free again', in_array( '15:00', villeda_core_free_slots( villeda_core_store_data( $A ), '2026-12-10' ), true ) );
	list( $code ) = t_req( 'POST', '/appointments/' . $c1['id'] . '/cancel', array( 'token' => $tok ), false );
	t( 'cancelling twice: 409', 409 === $code );
	// Signed-in owner (no token).
	t_ip( '203.0.113.61' );
	$owner = t_user( 'customer' );
	wp_set_current_user( $owner );
	list( $code, $o1 ) = t_book( $A, '2026-12-10', '16:00' );
	t( 'signed in: customer_user is linked', $owner === (int) get_post_meta( $o1['id'], 'vl_customer_user', true ) );
	wp_set_current_user( $cust );
	list( $code ) = t_req( 'POST', '/appointments/' . $o1['id'] . '/cancel', array(), false );
	t( 'another signed-in user cannot cancel it', 403 === $code );
	wp_set_current_user( $owner );
	list( $code, $d ) = t_req( 'POST', '/appointments/' . $o1['id'] . '/cancel', array(), false );
	t( 'the signed-in owner cancels without a token', 200 === $code && 'cancelled' === $d['status'] );
	wp_set_current_user( 0 );

	// ---- Reminders -------------------------------------------------------------------------------------------
	$set_now( '2026-12-07 08:00' );
	t_ip( '203.0.113.70' );
	list( $code, $r1 ) = t_book( $A, '2026-12-08', '11:30', array( 'name' => 'Recordar Uno' ) );
	$GLOBALS['t_mail'] = array();
	$set_now( '2026-12-07 09:30' );
	$sent = villeda_core_send_due_reminders();
	t( 'reminder: an appointment 25 h ahead is not due yet', 0 === $sent );
	$set_now( '2026-12-07 11:30' );
	$sent = villeda_core_send_due_reminders();
	$mails = array_filter( $GLOBALS['t_mail'], function ( $m ) { return false !== strpos( $m['subject'], 'Recordatorio' ) && false !== strpos( $m['message'], 'Recordar Uno' ); } );
	t( 'reminder: due 24 h before (11:30 the day before) is sent once', $sent >= 1 && 1 === count( $mails ) && (int) get_post_meta( $r1['id'], 'vl_reminder_sent', true ) > 0, "sent=$sent" );
	$set_now( '2026-12-07 13:00' );
	list( $code, $r3 ) = t_book( $A, '2026-12-08', '12:30', array( 'name' => 'Recordar Tres' ) );
	$GLOBALS['t_mail'] = array();
	$sent = villeda_core_send_due_reminders();
	t( 'reminder: booked less than 24 h ahead gets no reminder (it just got the confirmation) and is flagged', 201 === $code && 0 === count( array_filter( $GLOBALS['t_mail'], function ( $m ) { return false !== strpos( $m['message'], 'Recordar Tres' ) && false !== strpos( $m['subject'], 'Recordatorio' ); } ) ) && (int) get_post_meta( $r3['id'], 'vl_reminder_sent', true ) > 0 );
	$GLOBALS['t_mail'] = array();
	$set_now( '2026-12-07 11:45' );
	villeda_core_send_due_reminders();
	t( 'reminder: not sent twice', 0 === count( array_filter( $GLOBALS['t_mail'], function ( $m ) { return false !== strpos( $m['message'], 'Recordar Uno' ); } ) ) );


	// ---- A bad REST nonce, in Spanish (B5) -----------------------------------------------------------------------
	$GLOBALS['wp']->query_vars['rest_route'] = '/villeda/v1/appointments';
	$err = apply_filters( 'rest_authentication_errors', new WP_Error( 'rest_cookie_invalid_nonce', 'Cookie check failed', array( 'status' => 403 ) ) );
	t( 'a bad cookie nonce on a villeda/v1 route: Spanish message, same code and 403', is_wp_error( $err ) && 'rest_cookie_invalid_nonce' === $err->get_error_code() && false !== strpos( $err->get_error_message(), 'Recarga la página' ) && 403 === ( $err->get_error_data()['status'] ?? 0 ), is_wp_error( $err ) ? $err->get_error_message() : 'no error' );
	$GLOBALS['wp']->query_vars['rest_route'] = '/wp/v2/posts';
	$err = apply_filters( 'rest_authentication_errors', new WP_Error( 'rest_cookie_invalid_nonce', 'Cookie check failed', array( 'status' => 403 ) ) );
	t( 'a bad cookie nonce on another namespace is left alone', is_wp_error( $err ) && 'Cookie check failed' === $err->get_error_message() );
	unset( $GLOBALS['wp']->query_vars['rest_route'] );

	// ---- Reminders: a failed send is retried, and the text says the real day (B4) ---------------------------------
	$set_now( '2026-12-07 08:00' );
	t_ip( '203.0.113.71' );
	list( $code, $r4 ) = t_book( $A, '2026-12-10', '12:00', array( 'name' => 'Recordar Fallo' ) );
	$set_now( '2026-12-09 12:00' );
	$GLOBALS['t_mail']      = array();
	$GLOBALS['t_mail_fail'] = true;
	$sent                   = villeda_core_send_due_reminders();
	$GLOBALS['t_mail_fail'] = false;
	t( 'reminder: when wp_mail fails it is not marked as sent', 201 === $code && 0 === $sent && 0 === (int) get_post_meta( $r4['id'], 'vl_reminder_sent', true ) );
	$sent  = villeda_core_send_due_reminders();
	$mails = array_values( array_filter( $GLOBALS['t_mail'], function ( $m ) { return false !== strpos( $m['subject'], 'Recordatorio' ) && false !== strpos( $m['message'], 'Recordar Fallo' ); } ) );
	t( 'reminder: the next run retries and marks it sent', $sent >= 1 && 1 === count( $mails ) && (int) get_post_meta( $r4['id'], 'vl_reminder_sent', true ) > 0 );
	t( 'reminder: for tomorrow it says "mañana" and gives the date and time', $mails && false !== strpos( $mails[0]['message'], 'de mañana' ) && false !== strpos( $mails[0]['message'], 'jueves 10 de diciembre a las 12:00' ), $mails ? $mails[0]['message'] : 'no mail' );
	$set_now( '2026-12-06 08:00' );
	t_ip( '203.0.113.72' );
	list( $code, $r5 ) = t_book( $A, '2026-12-10', '17:00', array( 'name' => 'Recordar Hoy' ) );
	$set_now( '2026-12-10 09:00' );
	$GLOBALS['t_mail'] = array();
	$sent              = villeda_core_send_due_reminders();
	$mails             = array_values( array_filter( $GLOBALS['t_mail'], function ( $m ) { return false !== strpos( $m['subject'], 'Recordatorio' ) && false !== strpos( $m['message'], 'Recordar Hoy' ); } ) );
	t( 'reminder: the same day it does not say "de mañana": it says the date', 201 === $code && 1 === count( $mails ) && false === strpos( $mails[0]['message'], 'de mañana' ) && false !== strpos( $mails[0]['message'], 'jueves 10 de diciembre a las 17:00' ), $mails ? $mails[0]['message'] : "sent=$sent" );
	$set_now( '2026-12-07 08:00' );

	// ---- GET /products/search (A3) ------------------------------------------------------------------------------
	$term = function ( $slug, $name, $parent = 0 ) {
		$t = get_term_by( 'slug', $slug, 'product_cat' );
		if ( $t ) {
			return (int) $t->term_id;
		}
		$r = wp_insert_term( $name, 'product_cat', array( 'slug' => $slug, 'parent' => $parent ) );
		$GLOBALS['t_terms'][] = (int) $r['term_id'];
		return (int) $r['term_id'];
	};
	$c_rel = $term( 'relojes', 'Relojes' );
	$c_joy = $term( 'joyeria', 'Joyería' );
	$c_oro = $term( 'oro', 'Oro', $c_joy );
	$c_bod = $term( 'boda-y-compromiso', 'Boda y compromiso' );
	// Test products are "search only": found by search, kept out of the shop and /relojes/ (like the showcase pieces).
	$mk    = function ( $name, $sku, $cats, $avail, $status = 'publish', $visibility = 'search' ) {
		$p = new WC_Product_Simple();
		$p->set_name( $name );
		$p->set_sku( $sku );
		$p->set_status( $status );
		$p->set_category_ids( $cats );
		$p->set_catalog_visibility( $visibility );
		$p->save();
		if ( null !== $avail ) {
			update_post_meta( $p->get_id(), '_vl_store_availability', $avail );
		}
		$GLOBALS['t_posts'][] = $p->get_id();
		return $p->get_id();
	};
	$sa_slug = 'tienda-prueba-a';
	$sb_slug = 'tienda-prueba-b';
	$w1 = $mk( 'vl-core-test Reloj Alfa', 'VLTEST-ALFA-1', array( $c_rel ), array( $sa_slug => 'stock' ) );
	$w2 = $mk( 'vl-core-test Reloj Beta', 'VLTEST-BETA-2', array( $c_rel ), array( $sb_slug => 'ask' ) );
	$w3 = $mk( 'vl-core-test Reloj Gama', 'VLTEST-GAMA-3', array( $c_rel ), null );
	$w4 = $mk( 'vl-core-test Reloj Borrador', 'VLTEST-DRAFT-4', array( $c_rel ), array( $sa_slug => 'stock' ), 'draft' );
	$j1 = $mk( 'vl-core-test Cadena Oro', 'VLTEST-J-1', array( $c_oro ), array( $sa_slug => 'order' ) );
	$b1 = $mk( 'vl-core-test Anillo Boda', 'VLTEST-B-1', array( $c_bod ), array( $sa_slug => 'ask' ) );
	$h1 = $mk( 'vl-core-test Reloj Oculto', 'VLTEST-HID-1', array( $c_rel ), array( $sa_slug => 'stock' ), 'publish', 'hidden' );
	$h2 = $mk( 'vl-core-test Reloj Solo Catalogo', 'VLTEST-CAT-1', array( $c_rel ), array( $sa_slug => 'stock' ), 'publish', 'catalog' );
	$ids_of = function ( $params ) {
		list( $code, $d ) = t_req( 'GET', '/products/search', $params, false );
		return array( $code, is_array( $d ) && isset( $d[0] ) ? wp_list_pluck( $d, 'id' ) : $d );
	};
	list( $code, $got ) = $ids_of( array( 'q' => 'vl-core-test', 'store' => $sa_slug, 'interest' => 'watches' ) );
	t( 'products/search watches at store A: the published watch there and the one with no map; not the other store, not the draft, not jewelry', 200 === $code && array( $w1, $w3 ) === ( is_array( $got ) ? array_values( array_intersect( $got, array( $w1, $w2, $w3, $w4, $j1, $b1 ) ) ) : array() ) && ! in_array( $w2, (array) $got, true ) && ! in_array( $w4, (array) $got, true ) && ! in_array( $j1, (array) $got, true ), wp_json_encode( $got ) );
	t( 'products/search: a published product hidden from search (visibility hidden or catalog only) never shows', ! array_intersect( (array) $got, array( $h1, $h2 ) ), wp_json_encode( $got ) );
	list( , $got ) = $ids_of( array( 'q' => 'VLTEST-HID', 'store' => $sa_slug, 'interest' => 'watches' ) );
	list( , $got2 ) = $ids_of( array( 'q' => '', 'store' => $sa_slug, 'interest' => 'watches' ) );
	t( 'products/search: hidden products stay out by SKU and with an empty query too', array() === $got && ! array_intersect( (array) $got2, array( $h1, $h2 ) ), wp_json_encode( array( $got, $got2 ) ) );
	list( , $got ) = $ids_of( array( 'q' => 'vl-core-test', 'store' => $sb_slug, 'interest' => 'watches' ) );
	t( 'products/search watches at store B: Beta and Gama', array( $w2, $w3 ) === array_values( array_intersect( (array) $got, array( $w1, $w2, $w3 ) ) ) );
	list( , $got ) = $ids_of( array( 'q' => 'vl-core-test', 'store' => $sa_slug, 'interest' => 'jewelry' ) );
	t( 'products/search jewelry takes the children of joyeria (oro)', array( $j1 ) === array_values( array_intersect( (array) $got, array( $w1, $w3, $j1, $b1 ) ) ) );
	list( , $got ) = $ids_of( array( 'q' => 'vl-core-test', 'store' => $sa_slug, 'interest' => 'wedding' ) );
	t( 'products/search wedding', array( $b1 ) === array_values( array_intersect( (array) $got, array( $w1, $w3, $j1, $b1 ) ) ) );
	list( , $got ) = $ids_of( array( 'q' => 'vl-core-test', 'store' => $sb_slug, 'interest' => 'jewelry' ) );
	t( 'products/search jewelry at store B: none of the test pieces (they are only at A)', array() === array_intersect( (array) $got, array( $j1, $b1 ) ) );
	list( , $got ) = $ids_of( array( 'q' => 'VLTEST-ALFA', 'store' => $sa_slug, 'interest' => 'watches' ) );
	t( 'products/search finds by SKU', array( $w1 ) === $got );
	list( , $got ) = $ids_of( array( 'q' => 'gama', 'store' => (string) $A, 'interest' => 'watches' ) );
	t( 'products/search accepts the store ID and finds by name', array( $w3 ) === $got );
	list( $code, $d ) = t_req( 'GET', '/products/search', array( 'q' => 'vl-core-test', 'store' => $sa_slug, 'interest' => 'watches' ), false );
	$row = $d[0] ?? array();
	t( 'products/search fields: id, brand, name, sku, image, availability label, url', 200 === $code && array( 'availability', 'brand', 'id', 'image', 'name', 'sku', 'url' ) === ( function ( $k ) { sort( $k ); return $k; } )( array_keys( $row ) ) && 'Disponible' === $row['availability'] && 'vl-core-test Reloj Alfa' === $row['name'] && 'VLTEST-ALFA-1' === $row['sku'] && '' === $row['brand'] && 0 === strpos( $row['url'], 'http' ), wp_json_encode( $row ) );
	list( , $d ) = t_req( 'GET', '/products/search', array( 'q' => 'vl-core-test', 'store' => $sa_slug, 'interest' => 'jewelry' ), false );
	list( , $d2 ) = t_req( 'GET', '/products/search', array( 'q' => 'vl-core-test', 'store' => $sa_slug, 'interest' => 'wedding' ), false );
	t( 'availability labels: order = Bajo pedido, ask = Consultar', 'Bajo pedido' === ( $d[0]['availability'] ?? '' ) && 'Consultar' === ( $d2[0]['availability'] ?? '' ) );
	list( $code, $d ) = t_req( 'GET', '/products/search', array( 'q' => 'x', 'store' => 'no-existe', 'interest' => 'watches' ), false );
	t( 'products/search: unknown store is a Spanish 400', 400 === $code && 'Elige una tienda válida.' === $d['message'] );
	list( $code, $d ) = t_req( 'GET', '/products/search', array( 'q' => 'x', 'store' => $sa_slug, 'interest' => 'service' ), false );
	t( 'products/search: an interest without a catalog (Servicio) is a Spanish 400', 400 === $code && 'Elige qué te interesa ver.' === $d['message'] );
	// A product that is not available at the booking's store is rejected (same rule as the search; no map = everywhere).
	t_ip( '203.0.113.73' );
	list( $code, $d ) = t_book( $A, '2026-12-11', '17:00', array( 'product_id' => $w2 ) );
	t( 'POST /appointments: a product that is only at another store is a Spanish 400 on product_id', 400 === $code && false !== strpos( $d['data']['fields']['product_id'] ?? '', 'no está en Tienda Prueba A' ), wp_json_encode( $d ) );
	list( $code ) = t_book( $B, '2026-12-11', '17:00', array( 'product_id' => $w2 ) );
	t( 'the same product at its own store is accepted', 201 === $code );
	list( $code ) = t_book( $A, '2026-12-11', '17:30', array( 'product_id' => $w3 ) );
	t( 'a product with no map is accepted at any store', 201 === $code );
	update_post_meta( $w1, '_vl_store_availability', array() );
	list( , $got ) = $ids_of( array( 'q' => 'ALFA', 'store' => $sa_slug, 'interest' => 'watches' ) );
	t( 'a product whose map is empty counts as available everywhere', array( $w1 ) === $got );

	// ---- Product meta -------------------------------------------------------------------------------------
	$cheap = new WC_Product_Simple();
	$cheap->set_name( 'vl-core-test cheap' );
	$cheap->set_regular_price( '5000' );
	$cheap->save();
	$dear = new WC_Product_Simple();
	$dear->set_name( 'vl-core-test dear' );
	$dear->set_regular_price( '10000' );
	$dear->save();
	$free = new WC_Product_Simple();
	$free->set_name( 'vl-core-test noprice' );
	$free->save();
	foreach ( array( $cheap, $dear, $free ) as $p ) {
		$GLOBALS['t_posts'][] = $p->get_id();
	}
	t( '_vl_buy_online defaults by price: Q5,000 yes, Q10,000 (at the threshold) no, no price no', true === (bool) get_post_meta( $cheap->get_id(), '_vl_buy_online', true ) && false === (bool) get_post_meta( $dear->get_id(), '_vl_buy_online', true ) && false === (bool) get_post_meta( $free->get_id(), '_vl_buy_online', true ) );
	update_option( 'villeda_core_buy_online_threshold', 20000 );
	t( '_vl_buy_online follows the threshold option', true === (bool) get_post_meta( $dear->get_id(), '_vl_buy_online', true ) );
	delete_option( 'villeda_core_buy_online_threshold' );
	update_post_meta( $cheap->get_id(), '_vl_buy_online', false );
	t( '_vl_buy_online: a saved value wins over the default', false === (bool) get_post_meta( $cheap->get_id(), '_vl_buy_online', true ) );
	update_post_meta( $cheap->get_id(), '_vl_store_availability', array( 'oakland-place' => 'stock', 'cc-miraflores' => 'ask', 'x' => 'bogus' ) );
	t( '_vl_store_availability sanitises to stock|ask|order', array( 'oakland-place' => 'stock', 'cc-miraflores' => 'ask' ) === get_post_meta( $cheap->get_id(), '_vl_store_availability', true ) );
	t( 'product meta registered', registered_meta_key_exists( 'post', '_vl_buy_online', 'product' ) && registered_meta_key_exists( 'post', '_vl_store_availability', 'product' ) );

	// ---- Gateway ---------------------------------------------------------------------------------------------
	t( 'Visa link gateway is available from the plugin', isset( WC()->payment_gateways()->payment_gateways()['villeda_visa_link'] ) && class_exists( 'Villeda_Gateway_Visa_Link' ) );
	$rc = new ReflectionClass( 'Villeda_Gateway_Visa_Link' );
	t( 'gateway class lives in the plugin file', false !== strpos( $rc->getFileName(), 'plugins/villeda-core/includes/gateway-visa-link.php' ) );
	t( 'gateway is gone from the theme', ! file_exists( get_theme_root() . '/villeda/inc/gateway-visa-link.php' ) && false === strpos( file_get_contents( get_theme_root() . '/villeda/functions.php' ), 'gateway-visa-link' ) );
} finally {
	wp_set_current_user( 0 );
	t_cleanup();
}

// ---- Cleanup ---------------------------------------------------------------------------------------------------------
t( 'cleanup: no appointments left', t_count( 'vl_appointment' ) === $start['appointments'] );
t( 'cleanup: no leads left', t_count( 'vl_lead' ) === $start['leads'] );
t( 'cleanup: only the 7 stores left', 7 === t_count( 'vl_store' ) );
t( 'cleanup: the order count is unchanged (no empty pending order left behind)', count( wc_get_orders( array( 'limit' => -1, 'status' => 'any', 'return' => 'ids' ) ) ) === $start['orders'] );
t( 'cleanup: no test users left', 0 === count( get_users( array( 'search' => 'vl-core-test-*', 'search_columns' => array( 'user_login' ) ) ) ) );
t( 'cleanup: no test products left', 0 === count( get_posts( array( 'post_type' => 'product', 'post_status' => 'any', 's' => 'vl-core-test', 'posts_per_page' => -1, 'fields' => 'ids' ) ) ) );

echo "13-core php: {$GLOBALS['t_pass']} passed, {$GLOBALS['t_fail']} failed\n";
exit( $GLOBALS['t_fail'] ? 1 : 0 );
