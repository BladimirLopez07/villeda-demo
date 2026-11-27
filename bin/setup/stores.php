<?php
/**
 * Idempotent seed of the 7 stores (design/Tiendas.dc.html `const S`; second phone numbers from HANDOFF §2).
 * Matched by slug: a re-run updates the same posts and creates nothing twice. Hours Mon-Sun 10:00-20:00, 30 min slots,
 * capacity 2, 2 h notice, 30-day window, notification email info@joyeriasvilleda.com.
 *
 *   bin/wp plugin activate villeda-core
 *   bin/wp eval-file bin/setup/stores.php
 *
 * Database state (not in git): re-run on a new site.
 */

if ( ! defined( 'ABSPATH' ) || ! post_type_exists( 'vl_store' ) ) {
	WP_CLI::error( 'Activate villeda-core first: bin/wp plugin activate villeda-core' );
}

$stores = array(
	'oakland-place'         => array( 'Oakland Place', 'Zona 10', 'Diagonal 6 13-01, Zona 10, Ciudad de Guatemala', array( '2336-5696' ), '23365696', 'Oakland Place, Diagonal 6 13-01 Zona 10, Guatemala' ),
	'galerias-la-pradera'   => array( 'Galerías La Pradera', 'Zona 10', 'Blvd. Los Próceres / 20 Calle 25-85, Zona 10', array( '2385-4109', '2367-3544' ), '23854109', 'Galerías La Pradera, Zona 10, Guatemala' ),
	'cc-proceres'           => array( 'C.C. Próceres', 'Zona 10', '[16 Calle 2-00], Zona 10, Ciudad de Guatemala', array( '2332-8396' ), '23328396', 'Centro Comercial Próceres, Zona 10, Guatemala' ),
	'cc-miraflores'         => array( 'C.C. Miraflores', 'Zona 11', '21 Avenida 4-32, Zona 11, Ciudad de Guatemala', array( '2474-2671', '2470-3407' ), '24742671', 'Centro Comercial Miraflores, Guatemala' ),
	'cc-peri-roosevelt'     => array( 'C.C. Peri Roosevelt', 'Calzada Roosevelt', 'Calzada Roosevelt, Zona 7, Ciudad de Guatemala', array( '2464-9969' ), '24649969', 'Centro Comercial Peri Roosevelt, Guatemala' ),
	'cc-portales'           => array( 'C.C. Portales', 'Zona 17', 'Km 4.5 Carretera al Atlántico 3-20, Zona 17', array( '2256-2860', '2256-2800' ), '22562860', 'Centro Comercial Portales, Zona 17, Guatemala' ),
	'cc-pradera-concepcion' => array( 'C.C. Pradera Concepción', 'Carretera a El Salvador', 'Km 15.5 Carretera a El Salvador, Santa Catarina Pinula', array( '6633-9512', '6634-7205' ), '66339512', 'Pradera Concepción, Carretera a El Salvador, Guatemala' ),
);

$hours = array();
foreach ( array( 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun' ) as $day ) {
	$hours[ $day ] = array(
		'open'  => '10:00',
		'close' => '20:00',
	);
}

$order = 0;
foreach ( $stores as $slug => $s ) {
	$existing = get_posts(
		array(
			'post_type'      => 'vl_store',
			'name'           => $slug,
			'post_status'    => 'any',
			'posts_per_page' => 1,
			'fields'         => 'ids',
		)
	);
	$args     = array(
		'post_type'   => 'vl_store',
		'post_status' => 'publish',
		'post_title'  => $s[0],
		'post_name'   => $slug,
		'menu_order'  => ++$order,
	);
	if ( $existing ) {
		$args['ID'] = $existing[0];
		$id         = wp_update_post( $args, true );
		$verb       = 'updated';
	} else {
		$id   = wp_insert_post( $args, true );
		$verb = 'created';
	}
	if ( is_wp_error( $id ) ) {
		WP_CLI::error( $id->get_error_message() );
	}
	$meta = array(
		'vl_zone'           => $s[1],
		'vl_address'        => $s[2],
		'vl_phones'         => $s[3],
		'vl_tel'            => $s[4],
		'vl_waze'           => $s[5],
		'vl_hours'          => $hours,
		'vl_slot_length'    => 30,
		'vl_capacity'       => 2,
		'vl_min_notice'     => 2,
		'vl_booking_window' => 30,
		'vl_active'         => true,
		'vl_notify_email'   => 'info@joyeriasvilleda.com',
	);
	foreach ( $meta as $key => $value ) {
		update_post_meta( $id, $key, $value );
	}
	if ( '' === get_post_meta( $id, 'vl_closed_dates', true ) ) {
		update_post_meta( $id, 'vl_closed_dates', array() );
	}
	WP_CLI::log( "$verb $slug ($id)" );
}
WP_CLI::success( count( $stores ) . ' stores.' );
