<?php
/**
 * Availability: free slots for a store and date. The computation is a pure function of its arguments.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

/**
 * Normalised store settings.
 *
 * @param int|WP_Post $store Store post or ID.
 * @return array|null Null when it is not a store.
 */
function villeda_core_store_data( $store ) {
	$store = get_post( $store );
	if ( ! $store || 'vl_store' !== $store->post_type ) {
		return null;
	}
	$id    = $store->ID;
	$m     = static function ( $key ) use ( $id ) {
		return get_post_meta( $id, $key, true );
	};
	$int   = static function ( $key, $default ) use ( $m ) {
		$v = $m( $key );
		return '' === $v || null === $v ? $default : max( 0, (int) $v );
	};
	$phones = $m( 'vl_phones' );
	return array(
		'id'            => $id,
		'slug'          => $store->post_name,
		'name'          => $store->post_title,
		'zone'          => (string) $m( 'vl_zone' ),
		'address'       => (string) $m( 'vl_address' ),
		'phones'        => is_array( $phones ) ? $phones : array(),
		'tel'           => (string) $m( 'vl_tel' ),
		'waze'          => (string) $m( 'vl_waze' ),
		'lat'           => (string) $m( 'vl_lat' ),
		'lng'           => (string) $m( 'vl_lng' ),
		'hours'         => is_array( $m( 'vl_hours' ) ) ? $m( 'vl_hours' ) : array(),
		'slot_length'   => max( 5, $int( 'vl_slot_length', 30 ) ),
		'capacity'      => $int( 'vl_capacity', 1 ),
		'min_notice'    => $int( 'vl_min_notice', 2 ),
		'window'        => $int( 'vl_booking_window', 30 ),
		'active'        => metadata_exists( 'post', $id, 'vl_active' ) ? (bool) (int) $m( 'vl_active' ) : true,
		'notify_email'  => (string) $m( 'vl_notify_email' ),
		'closed_dates'  => is_array( $m( 'vl_closed_dates' ) ) ? $m( 'vl_closed_dates' ) : array(),
	);
}

/**
 * A store by ID or slug.
 *
 * @param int|string $ref ID or slug.
 * @return array|null
 */
function villeda_core_find_store( $ref ) {
	if ( is_numeric( $ref ) ) {
		return villeda_core_store_data( (int) $ref );
	}
	$ref = sanitize_title( (string) $ref );
	if ( '' === $ref ) {
		return null;
	}
	$found = get_posts(
		array(
			'post_type'      => 'vl_store',
			'name'           => $ref,
			'post_status'    => 'any',
			'posts_per_page' => 1,
			'fields'         => 'ids',
		)
	);
	return $found ? villeda_core_store_data( $found[0] ) : null;
}

/**
 * The opening hours of a store on a date.
 *
 * @param array  $hours Hours by weekday key.
 * @param string $date  YYYY-MM-DD.
 * @return array|null { open, close } or null when closed.
 */
function villeda_core_hours_for_date( array $hours, $date ) {
	if ( ! villeda_core_valid_date( $date ) ) {
		return null;
	}
	$days = villeda_core_weekdays();
	$day  = $days[ (int) ( new DateTimeImmutable( $date, villeda_core_tz() ) )->format( 'N' ) ];
	return isset( $hours[ $day ]['open'], $hours[ $day ]['close'] ) ? $hours[ $day ] : null;
}

/**
 * Slot start times between opening and closing: the last slot ends at closing time.
 *
 * @param string $open   HH:MM.
 * @param string $close  HH:MM.
 * @param int    $length Minutes.
 * @return string[] HH:MM starts.
 */
function villeda_core_build_slots( $open, $close, $length ) {
	$to_min = static function ( $t ) {
		list( $h, $m ) = array_map( 'intval', explode( ':', $t ) );
		return $h * 60 + $m;
	};
	$slots  = array();
	$length = max( 5, (int) $length );
	for ( $t = $to_min( $open ); $t + $length <= $to_min( $close ); $t += $length ) {
		$slots[] = sprintf( '%02d:%02d', intdiv( $t, 60 ), $t % 60 );
	}
	return $slots;
}

/**
 * Free slots of a store on a date. Pure: depends only on its arguments.
 *
 * @param array  $store  Normalised store data (see villeda_core_store_data()).
 * @param string $date   YYYY-MM-DD.
 * @param int    $now    Unix time of "now".
 * @param array  $counts Active appointments per HH:MM.
 * @return string[] Free HH:MM starts.
 */
function villeda_core_compute_free_slots( array $store, $date, $now, array $counts ) {
	if ( empty( $store['active'] ) || ! villeda_core_valid_date( $date ) ) {
		return array();
	}
	$today = new DateTimeImmutable( villeda_core_format( $now ), villeda_core_tz() );
	$day   = new DateTimeImmutable( $date, villeda_core_tz() );
	$diff  = (int) $today->diff( $day )->format( '%r%a' );
	if ( $diff < 0 || $diff > (int) $store['window'] ) {
		return array();
	}
	if ( in_array( $date, (array) $store['closed_dates'], true ) ) {
		return array();
	}
	$hours = villeda_core_hours_for_date( (array) $store['hours'], $date );
	if ( ! $hours ) {
		return array();
	}
	$earliest = $now + (int) $store['min_notice'] * HOUR_IN_SECONDS;
	$free     = array();
	foreach ( villeda_core_build_slots( $hours['open'], $hours['close'], $store['slot_length'] ) as $time ) {
		if ( villeda_core_slot_ts( $date, $time ) < $earliest ) {
			continue;
		}
		if ( isset( $counts[ $time ] ) && (int) $counts[ $time ] >= (int) $store['capacity'] ) {
			continue;
		}
		$free[] = $time;
	}
	return $free;
}

/**
 * Free slots of a store on a date, reading the clock and the bookings.
 *
 * @param array  $store      Store data.
 * @param string $date       YYYY-MM-DD.
 * @param int    $exclude_id An appointment to ignore (when rescheduling it).
 * @return string[]
 */
function villeda_core_free_slots( array $store, $date, $exclude_id = 0 ) {
	return villeda_core_compute_free_slots( $store, $date, villeda_core_now(), villeda_core_booked_counts( $store['id'], $date, $exclude_id ) );
}
