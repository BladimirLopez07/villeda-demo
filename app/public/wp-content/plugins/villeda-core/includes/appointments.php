<?php
/**
 * Appointment and lead records: creation, capacity, status log, reschedule, serialisation.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

/**
 * Active appointments per time for a store and date.
 *
 * @param int    $store_id   Store ID.
 * @param string $date       YYYY-MM-DD.
 * @param int    $exclude_id Appointment to ignore.
 * @return array<string,int>
 */
function villeda_core_booked_counts( $store_id, $date, $exclude_id = 0 ) {
	$ids    = get_posts(
		array(
			'post_type'      => 'vl_appointment',
			'post_status'    => 'any',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'post__not_in'   => $exclude_id ? array( (int) $exclude_id ) : array(),
			'meta_query'     => array(
				'relation' => 'AND',
				array(
					'key'   => 'vl_store_id',
					'value' => (int) $store_id,
					'type'  => 'NUMERIC',
				),
				array(
					'key'   => 'vl_date',
					'value' => $date,
				),
				array(
					'key'     => 'vl_status',
					'value'   => villeda_core_active_statuses(),
					'compare' => 'IN',
				),
			),
		)
	);
	$counts = array();
	foreach ( $ids as $id ) {
		$time            = (string) get_post_meta( $id, 'vl_time', true );
		$counts[ $time ] = ( $counts[ $time ] ?? 0 ) + 1;
	}
	return $counts;
}

/**
 * Run a callback holding a MySQL lock on one store and date, so two requests cannot take the last slot together.
 *
 * @param int      $store_id Store ID.
 * @param string   $date     YYYY-MM-DD.
 * @param callable $fn       Callback.
 * @return mixed
 */
function villeda_core_with_lock( $store_id, $date, $fn ) {
	global $wpdb;
	$name = 'vl_slot_' . (int) $store_id . '_' . $date;
	$wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, 5)', $name ) );
	try {
		return $fn();
	} finally {
		$wpdb->get_var( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $name ) );
	}
}

/**
 * Check that a slot is bookable right now.
 *
 * @param array  $store      Store data.
 * @param string $date       YYYY-MM-DD.
 * @param string $time       HH:MM.
 * @param int    $exclude_id Appointment being moved.
 * @return true|WP_Error
 */
function villeda_core_check_slot( array $store, $date, $time, $exclude_id = 0 ) {
	if ( in_array( $time, villeda_core_free_slots( $store, $date, $exclude_id ), true ) ) {
		return true;
	}
	return villeda_core_error( 'villeda_slot_unavailable', 'Ese horario ya no está disponible. Elige otro, por favor.', 409 );
}

/**
 * Append an entry to the status log.
 *
 * @param int    $id     Appointment ID.
 * @param string $event  Short event key (created, status, reschedule, assign, order).
 * @param string $detail Text.
 * @param int    $user   Actor user ID (0 = client or system).
 */
function villeda_core_log( $id, $event, $detail = '', $user = 0 ) {
	$log   = get_post_meta( $id, 'vl_status_log', true );
	$log   = is_array( $log ) ? $log : array();
	$log[] = array(
		'at'     => villeda_core_now(),
		'event'  => $event,
		'detail' => $detail,
		'user'   => (int) $user,
	);
	update_post_meta( $id, 'vl_status_log', $log );
}

/**
 * Create an appointment (already validated). Re-checks the slot under a lock.
 *
 * @param array $d { store (array), date, time, interest, product_id, product_ref, name, whatsapp, email, notes, source, utm (array), customer_user }.
 * @return int|WP_Error Appointment ID.
 */
function villeda_core_create_appointment( array $d ) {
	return villeda_core_with_lock(
		$d['store']['id'],
		$d['date'],
		static function () use ( $d ) {
			$ok = villeda_core_check_slot( $d['store'], $d['date'], $d['time'] );
			if ( is_wp_error( $ok ) ) {
				return $ok;
			}
			$id = wp_insert_post(
				array(
					'post_type'   => 'vl_appointment',
					'post_status' => 'publish',
					'post_title'  => sprintf( '%s — %s %s %s', $d['name'], $d['store']['name'], $d['date'], $d['time'] ),
				),
				true
			);
			if ( is_wp_error( $id ) ) {
				return villeda_core_error( 'villeda_create_failed', 'No pudimos guardar tu cita. Inténtalo de nuevo.', 500 );
			}
			$meta = array(
				'vl_store_id'        => $d['store']['id'],
				'vl_date'            => $d['date'],
				'vl_time'            => $d['time'],
				'vl_interest'        => $d['interest'],
				'vl_product_id'      => $d['product_id'],
				'vl_product_ref'     => $d['product_ref'],
				'vl_client_name'     => $d['name'],
				'vl_client_whatsapp' => $d['whatsapp'],
				'vl_client_email'    => $d['email'],
				'vl_client_notes'    => $d['notes'],
				'vl_source'          => $d['source'],
				'vl_status'          => 'pending',
				'vl_customer_user'   => $d['customer_user'],
				'vl_manage_token'    => wp_generate_password( 32, false, false ),
				'vl_created'         => villeda_core_now(),
				'vl_reminder_sent'   => 0,
			);
			foreach ( array( 'source', 'medium', 'campaign', 'term', 'content' ) as $k ) {
				$meta[ 'vl_utm_' . $k ] = $d['utm'][ $k ] ?? '';
			}
			foreach ( $meta as $key => $value ) {
				update_post_meta( $id, $key, $value );
			}
			villeda_core_log( $id, 'created', 'pending' );
			return $id;
		}
	);
}

/**
 * Change the status and log it.
 *
 * @param int    $id     Appointment ID.
 * @param string $status New status.
 * @param int    $user   Actor.
 */
function villeda_core_set_status( $id, $status, $user = 0 ) {
	$old = get_post_meta( $id, 'vl_status', true );
	if ( $old === $status ) {
		return;
	}
	update_post_meta( $id, 'vl_status', $status );
	villeda_core_log( $id, 'status', $old . ' > ' . $status, $user );
}

/**
 * Move an appointment to another slot (capacity re-checked under the lock) and mark it rescheduled.
 *
 * @param int    $id   Appointment ID.
 * @param string $date YYYY-MM-DD.
 * @param string $time HH:MM.
 * @param int    $user Actor.
 * @return true|WP_Error
 */
function villeda_core_reschedule( $id, $date, $time, $user = 0 ) {
	$store = villeda_core_store_data( (int) get_post_meta( $id, 'vl_store_id', true ) );
	if ( ! $store ) {
		return villeda_core_error( 'villeda_no_store', 'La tienda de esta cita ya no existe.', 409 );
	}
	if ( ! villeda_core_valid_date( $date ) || ! villeda_core_valid_time( $time ) ) {
		return villeda_core_error( 'villeda_invalid', 'Elige una fecha y una hora válidas.', 400 );
	}
	return villeda_core_with_lock(
		$store['id'],
		$date,
		static function () use ( $id, $store, $date, $time, $user ) {
			$ok = villeda_core_check_slot( $store, $date, $time, $id );
			if ( is_wp_error( $ok ) ) {
				return $ok;
			}
			$from = get_post_meta( $id, 'vl_date', true ) . ' ' . get_post_meta( $id, 'vl_time', true );
			update_post_meta( $id, 'vl_date', $date );
			update_post_meta( $id, 'vl_time', $time );
			update_post_meta( $id, 'vl_reminder_sent', 0 );
			villeda_core_set_status( $id, 'rescheduled', $user );
			villeda_core_log( $id, 'reschedule', $from . ' > ' . $date . ' ' . $time, $user );
			return true;
		}
	);
}

/**
 * Link a client uses to manage an appointment (the front page for it comes with the theme).
 *
 * @param int    $id     Appointment ID.
 * @param string $action cancelar | reprogramar.
 * @return string
 */
function villeda_core_manage_url( $id, $action ) {
	return add_query_arg(
		array(
			'cita'   => (int) $id,
			'token'  => get_post_meta( $id, 'vl_manage_token', true ),
			'accion' => $action,
		),
		home_url( '/agendar-cita/' )
	);
}

/**
 * Whether a token is the appointment's.
 *
 * @param int    $id    Appointment ID.
 * @param string $token Token.
 * @return bool
 */
function villeda_core_token_ok( $id, $token ) {
	$real = (string) get_post_meta( $id, 'vl_manage_token', true );
	return 'vl_appointment' === get_post_type( $id ) && '' !== $real && is_string( $token ) && hash_equals( $real, $token );
}

/**
 * An appointment as plain data.
 *
 * @param int    $id      Appointment ID.
 * @param string $context 'staff' (everything but the token) or 'client' (the owner's own summary).
 * @return array
 */
function villeda_core_appointment_data( $id, $context = 'client' ) {
	$m     = static function ( $key ) use ( $id ) {
		return get_post_meta( $id, $key, true );
	};
	$store = villeda_core_store_data( (int) $m( 'vl_store_id' ) );
	$data  = array(
		'id'      => (int) $id,
		'status'  => (string) $m( 'vl_status' ),
		'date'    => (string) $m( 'vl_date' ),
		'time'    => (string) $m( 'vl_time' ),
		'interest' => (string) $m( 'vl_interest' ),
		'store'   => $store ? array(
			'id'      => $store['id'],
			'slug'    => $store['slug'],
			'name'    => $store['name'],
			'address' => $store['address'],
			'waze'    => villeda_core_waze_url( $store ),
		) : null,
		'product' => array(
			'id'  => (int) $m( 'vl_product_id' ),
			'ref' => (string) $m( 'vl_product_ref' ),
		),
	);
	if ( 'staff' !== $context ) {
		return $data;
	}
	$advisor = (int) $m( 'vl_assigned_advisor' );
	return array_merge(
		$data,
		array(
			'client'           => array(
				'name'     => (string) $m( 'vl_client_name' ),
				'whatsapp' => (string) $m( 'vl_client_whatsapp' ),
				'email'    => (string) $m( 'vl_client_email' ),
				'notes'    => (string) $m( 'vl_client_notes' ),
			),
			'source'           => (string) $m( 'vl_source' ),
			'utm'              => array(
				'source'   => (string) $m( 'vl_utm_source' ),
				'medium'   => (string) $m( 'vl_utm_medium' ),
				'campaign' => (string) $m( 'vl_utm_campaign' ),
				'term'     => (string) $m( 'vl_utm_term' ),
				'content'  => (string) $m( 'vl_utm_content' ),
			),
			'assigned_advisor' => $advisor ? array(
				'id'   => $advisor,
				'name' => (string) get_the_author_meta( 'display_name', $advisor ),
			) : null,
			'order_id'         => (int) $m( 'vl_order_id' ),
			'customer_user'    => (int) $m( 'vl_customer_user' ),
			'created'          => (int) $m( 'vl_created' ),
			'log'              => is_array( $m( 'vl_status_log' ) ) ? $m( 'vl_status_log' ) : array(),
		)
	);
}

/**
 * Waze link of a store.
 *
 * @param array $store Store data.
 * @return string
 */
function villeda_core_waze_url( array $store ) {
	return 'https://waze.com/ul?q=' . rawurlencode( $store['waze'] ? $store['waze'] : $store['name'] . ', Guatemala' ) . '&navigate=yes';
}

/**
 * Create a lead.
 *
 * @param array $d { topic, answers (array), product_id, source_page, name, whatsapp, email }.
 * @return int|WP_Error
 */
function villeda_core_create_lead( array $d ) {
	$id = wp_insert_post(
		array(
			'post_type'   => 'vl_lead',
			'post_status' => 'publish',
			'post_title'  => sprintf( '%s — %s', $d['topic'], $d['name'] ? $d['name'] : 'Anónimo' ),
		),
		true
	);
	if ( is_wp_error( $id ) ) {
		return villeda_core_error( 'villeda_create_failed', 'No pudimos guardar tu mensaje. Inténtalo de nuevo.', 500 );
	}
	update_post_meta( $id, 'vl_topic', $d['topic'] );
	update_post_meta( $id, 'vl_answers', wp_json_encode( $d['answers'], JSON_UNESCAPED_UNICODE ) );
	update_post_meta( $id, 'vl_product_id', $d['product_id'] );
	update_post_meta( $id, 'vl_source_page', $d['source_page'] );
	update_post_meta( $id, 'vl_status', 'new' );
	update_post_meta( $id, 'vl_client_name', $d['name'] );
	update_post_meta( $id, 'vl_client_whatsapp', $d['whatsapp'] );
	update_post_meta( $id, 'vl_client_email', $d['email'] );
	return $id;
}
