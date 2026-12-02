<?php
/**
 * Post types vl_store, vl_appointment, vl_lead and their typed meta (HANDOFF §5 "Data model").
 * None is public on the front end.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

add_action( 'init', 'villeda_core_register_post_types' );

/** Weekday keys, indexed by ISO day number (date 'N'). */
function villeda_core_weekdays() {
	return array(
		1 => 'mon',
		2 => 'tue',
		3 => 'wed',
		4 => 'thu',
		5 => 'fri',
		6 => 'sat',
		7 => 'sun',
	);
}

/** Appointment statuses (meta `vl_status`). */
function villeda_core_statuses() {
	return array(
		'pending'     => 'Pendiente',
		'confirmed'   => 'Confirmada',
		'arrived'     => 'Llegó',
		'purchased'   => 'Compró',
		'no-show'     => 'No se presentó',
		'cancelled'   => 'Cancelada',
		'rescheduled' => 'Reprogramada',
	);
}

/** Statuses that hold a slot. */
function villeda_core_active_statuses() {
	return array( 'pending', 'confirmed', 'arrived', 'rescheduled' );
}

/** Appointment sources. */
function villeda_core_sources() {
	return array(
		'product_page' => 'Página de producto',
		'chatbot'      => 'Chatbot',
		'boda_page'    => 'Página de Boda',
		'gift_guide'   => 'Guía de regalos',
		'booking_form' => 'Formulario de cita',
		'whatsapp'     => 'WhatsApp',
		'other'        => 'Otro',
	);
}

/** Appointment interests. */
function villeda_core_interests() {
	return array(
		'watches' => 'Relojes',
		'jewelry' => 'Joyería',
		'wedding' => 'Bodas y compromiso',
		'service' => 'Servicio de relojería',
	);
}

/** Lead topics. */
function villeda_core_lead_topics() {
	return array(
		'watches'   => 'Relojes',
		'jewelry'   => 'Joyería',
		'wedding'   => 'Bodas y compromiso',
		'service'   => 'Servicio de relojería',
		'notify_me' => 'Avísame cuando llegue',
		'notify_search' => 'Avísame (búsqueda del asistente)',
		'chatbot'   => 'Asistente virtual',
		'contact'   => 'Contacto',
	);
}

/** Lead statuses. */
function villeda_core_lead_statuses() {
	return array( 'new', 'contacted', 'closed' );
}

/**
 * Register the three post types and their meta.
 */
function villeda_core_register_post_types() {
	$common = array(
		'public'              => false,
		'publicly_queryable'  => false,
		'exclude_from_search' => true,
		'show_ui'             => true,
		'show_in_nav_menus'   => false,
		'show_in_rest'        => false,
		'rewrite'             => false,
		'query_var'           => false,
		'has_archive'         => false,
		'map_meta_cap'        => true,
		'supports'            => array( 'title' ),
	);

	register_post_type(
		'vl_store',
		array_merge(
			$common,
			array(
				'labels'          => array(
					'name'          => 'Tiendas',
					'singular_name' => 'Tienda',
					'add_new'       => 'Añadir tienda',
					'add_new_item'  => 'Añadir tienda',
					'edit_item'     => 'Editar tienda',
					'new_item'      => 'Nueva tienda',
					'view_item'     => 'Ver tienda',
					'search_items'  => 'Buscar tiendas',
					'not_found'     => 'No hay tiendas.',
					'all_items'     => 'Tiendas',
					'menu_name'     => 'Tiendas',
				),
				'menu_icon'       => 'dashicons-store',
				'menu_position'   => 26,
				'capability_type' => array( 'vl_store', 'vl_stores' ),
			)
		)
	);

	register_post_type(
		'vl_appointment',
		array_merge(
			$common,
			array(
				'labels'          => array(
					'name'          => 'Citas',
					'singular_name' => 'Cita',
					'edit_item'     => 'Cita',
					'search_items'  => 'Buscar citas',
					'not_found'     => 'No hay citas.',
					'all_items'     => 'Citas',
					'menu_name'     => 'Citas',
				),
				'menu_icon'       => 'dashicons-calendar-alt',
				'menu_position'   => 27,
				'capability_type' => array( 'vl_appointment', 'vl_appointments' ),
				'capabilities'    => array( 'create_posts' => 'do_not_allow' ),
			)
		)
	);

	register_post_type(
		'vl_lead',
		array_merge(
			$common,
			array(
				'labels'          => array(
					'name'          => 'Leads',
					'singular_name' => 'Lead',
					'edit_item'     => 'Lead',
					'search_items'  => 'Buscar leads',
					'not_found'     => 'No hay leads.',
					'all_items'     => 'Leads',
					'menu_name'     => 'Leads',
				),
				'menu_icon'       => 'dashicons-megaphone',
				'menu_position'   => 28,
				'capability_type' => array( 'vl_lead', 'vl_leads' ),
				'capabilities'    => array( 'create_posts' => 'do_not_allow' ),
			)
		)
	);

	villeda_core_register_meta();
}

/** Sanitizer: a plain text list from an array. */
function villeda_core_sanitize_text_list( $value ) {
	if ( is_string( $value ) ) {
		$value = preg_split( '/\R/', $value );
	}
	return array_values( array_filter( array_map( 'sanitize_text_field', (array) $value ), 'strlen' ) );
}

/** Sanitizer: closed dates, a list of valid YYYY-MM-DD. */
function villeda_core_sanitize_dates( $value ) {
	if ( is_string( $value ) ) {
		$value = preg_split( '/[\s,]+/', $value );
	}
	$dates = array_filter( array_map( 'trim', (array) $value ), 'villeda_core_valid_date' );
	sort( $dates );
	return array_values( array_unique( $dates ) );
}

/** Sanitizer: opening hours per weekday: { mon: { open, close } } (a missing or empty day is closed). */
function villeda_core_sanitize_hours( $value ) {
	$out = array();
	foreach ( villeda_core_weekdays() as $day ) {
		$d = is_array( $value ) && isset( $value[ $day ] ) && is_array( $value[ $day ] ) ? $value[ $day ] : array();
		if ( isset( $d['open'], $d['close'] ) && villeda_core_valid_time( $d['open'] ) && villeda_core_valid_time( $d['close'] ) && $d['open'] < $d['close'] ) {
			$out[ $day ] = array(
				'open'  => $d['open'],
				'close' => $d['close'],
			);
		}
	}
	return $out;
}

/** Sanitizer: a store availability map, store slug => stock|ask|order. */
function villeda_core_sanitize_store_availability( $value ) {
	$out = array();
	foreach ( (array) $value as $slug => $state ) {
		if ( in_array( $state, array( 'stock', 'ask', 'order' ), true ) ) {
			$out[ sanitize_title( $slug ) ] = $state;
		}
	}
	return $out;
}

/**
 * Register post meta. Nothing is exposed to the core REST API: the plugin has its own routes.
 */
function villeda_core_register_meta() {
	$text = 'sanitize_text_field';
	$int  = 'absint';

	$stores = array(
		'vl_zone'           => array( 'string', $text ),
		'vl_address'        => array( 'string', $text ),
		'vl_phones'         => array( 'array', 'villeda_core_sanitize_text_list' ),
		'vl_tel'            => array( 'string', 'villeda_core_digits' ),
		'vl_waze'           => array( 'string', $text ),
		'vl_lat'            => array( 'string', $text ),
		'vl_lng'            => array( 'string', $text ),
		'vl_hours'          => array( 'object', 'villeda_core_sanitize_hours' ),
		'vl_slot_length'    => array( 'integer', $int ),
		'vl_capacity'       => array( 'integer', $int ),
		'vl_min_notice'     => array( 'integer', $int ),
		'vl_booking_window' => array( 'integer', $int ),
		'vl_active'         => array( 'boolean', 'villeda_core_sanitize_flag' ),
		'vl_notify_email'   => array( 'string', 'sanitize_email' ),
		'vl_closed_dates'   => array( 'array', 'villeda_core_sanitize_dates' ),
	);
	foreach ( $stores as $key => $def ) {
		register_post_meta(
			'vl_store',
			$key,
			array(
				'type'              => $def[0],
				'single'            => true,
				'sanitize_callback' => $def[1],
				'show_in_rest'      => false,
			)
		);
	}

	$appointments = array(
		'vl_store_id'         => array( 'integer', $int ),
		'vl_date'             => array( 'string', $text ),
		'vl_time'             => array( 'string', $text ),
		'vl_interest'         => array( 'string', $text ),
		'vl_product_id'       => array( 'integer', $int ),
		'vl_product_ref'      => array( 'string', $text ),
		'vl_client_name'      => array( 'string', $text ),
		'vl_client_whatsapp'  => array( 'string', 'villeda_core_digits' ),
		'vl_client_email'     => array( 'string', 'sanitize_email' ),
		'vl_client_notes'     => array( 'string', 'sanitize_textarea_field' ),
		'vl_source'           => array( 'string', $text ),
		'vl_utm_source'       => array( 'string', $text ),
		'vl_utm_medium'       => array( 'string', $text ),
		'vl_utm_campaign'     => array( 'string', $text ),
		'vl_utm_term'         => array( 'string', $text ),
		'vl_utm_content'      => array( 'string', $text ),
		'vl_status'           => array( 'string', $text ),
		'vl_assigned_advisor' => array( 'integer', $int ),
		'vl_order_id'         => array( 'integer', $int ),
		'vl_customer_user'    => array( 'integer', $int ),
		'vl_manage_token'     => array( 'string', $text ),
		'vl_created'          => array( 'integer', $int ),
		'vl_reminder_sent'    => array( 'integer', $int ),
		'vl_status_log'       => array( 'array', null ),
	);
	foreach ( $appointments as $key => $def ) {
		$args = array(
			'type'         => $def[0],
			'single'       => true,
			'show_in_rest' => false,
		);
		if ( $def[1] ) {
			$args['sanitize_callback'] = $def[1];
		}
		register_post_meta( 'vl_appointment', $key, $args );
	}

	$leads = array(
		'vl_topic'          => array( 'string', $text ),
		'vl_answers'        => array( 'string', null ),
		'vl_product_id'     => array( 'integer', $int ),
		'vl_source_page'    => array( 'string', 'esc_url_raw' ),
		'vl_status'         => array( 'string', $text ),
		'vl_client_name'    => array( 'string', $text ),
		'vl_client_whatsapp' => array( 'string', 'villeda_core_digits' ),
		'vl_client_email'   => array( 'string', 'sanitize_email' ),
	);
	foreach ( $leads as $key => $def ) {
		$args = array(
			'type'         => $def[0],
			'single'       => true,
			'show_in_rest' => false,
		);
		if ( $def[1] ) {
			$args['sanitize_callback'] = $def[1];
		}
		register_post_meta( 'vl_lead', $key, $args );
	}
}

/** A boolean stored as 1 or 0 (a stored false would read back as an empty string). */
function villeda_core_sanitize_flag( $value ) {
	return (int) rest_sanitize_boolean( $value );
}

/** Keep only digits. */
function villeda_core_digits( $value ) {
	return preg_replace( '/\D+/', '', (string) $value );
}
