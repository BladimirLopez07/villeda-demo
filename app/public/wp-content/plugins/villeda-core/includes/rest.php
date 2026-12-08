<?php
/**
 * REST API /wp-json/villeda/v1 (HANDOFF §5). Validation is done by hand so every message is in Spanish.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

add_action( 'rest_api_init', 'villeda_core_register_routes' );
add_filter( 'rest_authentication_errors', 'villeda_core_spanish_nonce_error', 110 );

/**
 * A bad cookie nonce on this plugin's routes: WordPress answers "Cookie check failed" in English. Keep the code and the
 * 403, give the client the same Spanish message as the plugin's own nonce check.
 *
 * @param mixed $result Authentication result.
 * @return mixed
 */
function villeda_core_spanish_nonce_error( $result ) {
	if ( ! is_wp_error( $result ) || 'rest_cookie_invalid_nonce' !== $result->get_error_code() ) {
		return $result;
	}
	$route = isset( $GLOBALS['wp']->query_vars['rest_route'] ) ? (string) $GLOBALS['wp']->query_vars['rest_route'] : '';
	if ( 0 !== strpos( $route, '/villeda/v1' ) ) {
		return $result;
	}
	return villeda_core_error( 'rest_cookie_invalid_nonce', 'Tu sesión del formulario venció. Recarga la página e inténtalo de nuevo.', 403 );
}

/** Register the routes. */
function villeda_core_register_routes() {
	$ns = 'villeda/v1';

	register_rest_route( $ns, '/stores', array( 'methods' => 'GET', 'callback' => 'villeda_core_rest_stores', 'permission_callback' => '__return_true' ) );
	register_rest_route( $ns, '/products/search', array( 'methods' => 'GET', 'callback' => 'villeda_core_rest_product_search', 'permission_callback' => '__return_true' ) );
	register_rest_route( $ns, '/nonce', array( 'methods' => 'GET', 'callback' => 'villeda_core_rest_nonce', 'permission_callback' => '__return_true' ) );
	register_rest_route( $ns, '/slots', array( 'methods' => 'GET', 'callback' => 'villeda_core_rest_slots', 'permission_callback' => '__return_true' ) );
	register_rest_route( $ns, '/appointments', array( 'methods' => 'POST', 'callback' => 'villeda_core_rest_create_appointment', 'permission_callback' => 'villeda_core_nonce_permission' ) );
	register_rest_route( $ns, '/leads', array( 'methods' => 'POST', 'callback' => 'villeda_core_rest_create_lead', 'permission_callback' => 'villeda_core_nonce_permission' ) );
	register_rest_route( $ns, '/appointments/(?P<id>\d+)/cancel', array( 'methods' => 'POST', 'callback' => 'villeda_core_rest_client_cancel', 'permission_callback' => '__return_true' ) );
	register_rest_route( $ns, '/appointments/(?P<id>\d+)/reschedule', array( 'methods' => 'POST', 'callback' => 'villeda_core_rest_client_reschedule', 'permission_callback' => '__return_true' ) );
	register_rest_route( $ns, '/staff/appointments', array( 'methods' => 'GET', 'callback' => 'villeda_core_rest_staff_list', 'permission_callback' => 'villeda_core_staff_permission' ) );
	register_rest_route( $ns, '/staff/appointments/(?P<id>\d+)', array( 'methods' => 'PATCH', 'callback' => 'villeda_core_rest_staff_update', 'permission_callback' => 'villeda_core_staff_permission' ) );
}

// ---- Permissions and protections ---------------------------------------------------------------------------------

/**
 * Public POST routes: a valid WP REST nonce is required.
 *
 * @param WP_REST_Request $request Request.
 * @return true|WP_Error
 */
function villeda_core_nonce_permission( $request ) {
	$nonce = $request->get_header( 'X-WP-Nonce' );
	if ( ! $nonce || ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
		return villeda_core_error( 'villeda_bad_nonce', 'Tu sesión del formulario venció. Recarga la página e inténtalo de nuevo.', 403 );
	}
	return true;
}

/**
 * Staff routes: logged in with a Villeda staff capability.
 *
 * @return true|WP_Error
 */
function villeda_core_staff_permission() {
	if ( ! is_user_logged_in() ) {
		return villeda_core_error( 'villeda_not_logged_in', 'Inicia sesión para continuar.', 401 );
	}
	if ( ! current_user_can( 'vl_staff' ) ) {
		return villeda_core_error( 'villeda_forbidden', 'No tienes permiso para ver esto.', 403 );
	}
	return true;
}

/** Client IP. Only REMOTE_ADDR is trusted. */
function villeda_core_ip() {
	return isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '0.0.0.0';
}

/** Transient key of a rate-limit bucket. */
function villeda_core_rate_key( $ip, $bucket ) {
	return 'vl_rl_' . md5( $bucket . '|' . $ip );
}

/**
 * Count a request and refuse past the limit (default 5 per 10 minutes per IP and bucket).
 *
 * @param string $bucket Bucket name.
 * @return true|WP_Error
 */
function villeda_core_rate_limit( $bucket ) {
	$limit = (int) apply_filters( 'villeda_core_rate_limit', 5, $bucket );
	$key   = villeda_core_rate_key( villeda_core_ip(), $bucket );
	$count = (int) get_transient( $key );
	if ( $count >= $limit ) {
		return villeda_core_error( 'villeda_rate_limited', 'Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo.', 429 );
	}
	set_transient( $key, $count + 1, 10 * MINUTE_IN_SECONDS );
	return true;
}

/** Honeypot: a hidden field that humans leave empty. */
function villeda_core_honeypot_tripped( $request ) {
	return '' !== trim( (string) $request->get_param( 'website' ) );
}

// ---- Input helpers -------------------------------------------------------------------------------------------------

/** A text param, sanitised and trimmed to a length. */
function villeda_core_text_param( $request, $key, $max = 200 ) {
	$value = $request->get_param( $key );
	return is_scalar( $value ) ? mb_substr( trim( sanitize_text_field( (string) $value ) ), 0, $max ) : '';
}

/**
 * Validate the contact fields shared by appointments and leads.
 *
 * @param WP_REST_Request $request  Request.
 * @param bool            $required Whether name, WhatsApp and email are required.
 * @return array { values: array, errors: array<string,string> }
 */
function villeda_core_contact_fields( $request, $required ) {
	$errors    = array();
	$name      = villeda_core_text_param( $request, 'name', 120 );
	$wa        = villeda_core_digits( villeda_core_text_param( $request, 'whatsapp', 30 ) );
	$raw_email = villeda_core_text_param( $request, 'email', 120 );
	$email     = sanitize_email( $raw_email );

	if ( $required && mb_strlen( $name ) < 2 ) {
		$errors['name'] = 'Escribe tu nombre.';
	}
	if ( 8 === strlen( $wa ) ) {
		$wa = '502' . $wa;
	}
	if ( ( $required || '' !== $wa ) && ! preg_match( '/^\d{11,15}$/', $wa ) ) {
		$errors['whatsapp'] = 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).';
	}
	if ( ( $required || '' !== $raw_email ) && ! is_email( $email ) ) {
		$errors['email'] = 'Escribe un correo válido.';
	}
	return array(
		'values' => array(
			'name'     => $name,
			'whatsapp' => $wa,
			'email'    => $email,
		),
		'errors' => $errors,
	);
}

/**
 * Validate a product reference: a WooCommerce product ID (or none).
 *
 * @param WP_REST_Request $request Request.
 * @param array           $errors  Errors (by reference).
 * @return int Product ID (0 = none).
 */
function villeda_core_product_param( $request, &$errors ) {
	$pid = absint( $request->get_param( 'product_id' ) );
	if ( $pid && 'product' !== get_post_type( $pid ) ) {
		$errors['product_id'] = 'Ese producto no existe.';
		return 0;
	}
	return $pid;
}

// ---- Public routes -------------------------------------------------------------------------------------------------

/** Public fields of a store, with today's hours. */
function villeda_core_public_store( array $s ) {
	return array(
		'id'          => $s['id'],
		'slug'        => $s['slug'],
		'name'        => $s['name'],
		'zone'        => $s['zone'],
		'address'     => $s['address'],
		'phones'      => $s['phones'],
		'tel'         => $s['tel'],
		'waze'        => villeda_core_waze_url( $s ),
		'lat'         => $s['lat'],
		'lng'         => $s['lng'],
		'hours'       => $s['hours'],
		'closed'      => array_values( (array) ( $s['closed_dates'] ?? array() ) ),
		'today'       => villeda_core_hours_for_date( $s['hours'], villeda_core_format( villeda_core_now() ) ),
		'slot_length' => $s['slot_length'],
		'min_notice'  => $s['min_notice'],
		'window'      => $s['window'],
	);
}

/** GET /stores. */
function villeda_core_rest_stores() {
	$ids = get_posts(
		array(
			'post_type'      => 'vl_store',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'orderby'        => array(
				'menu_order' => 'ASC',
				'title'      => 'ASC',
			),
		)
	);
	$out = array();
	foreach ( $ids as $id ) {
		$s = villeda_core_store_data( $id );
		if ( $s && $s['active'] ) {
			$out[] = villeda_core_public_store( $s );
		}
	}
	return rest_ensure_response( $out );
}

/**
 * GET /nonce: a fresh wp_rest nonce for the assistant (it is on every page, so no page can carry one without becoming
 * uncacheable). Never cached. The nonce belongs to the signed-in user when there is one: a request without a nonce is
 * treated as anonymous by WordPress, but the next POST (with the nonce) is checked against the cookie's user.
 */
function villeda_core_rest_nonce() {
	$user = wp_validate_auth_cookie( '', 'logged_in' );
	wp_set_current_user( $user ? (int) $user : 0 );
	$response = rest_ensure_response( array( 'nonce' => wp_create_nonce( 'wp_rest' ) ) );
	$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0' );
	return $response;
}

/** GET /slots. */
function villeda_core_rest_slots( $request ) {
	$store = villeda_core_find_store( (string) $request->get_param( 'store' ) );
	$date  = (string) $request->get_param( 'date' );
	if ( ! $store || ! $store['active'] ) {
		return villeda_core_error( 'villeda_invalid', 'Elige una tienda válida.', 400, array( 'fields' => array( 'store' => 'Elige una tienda válida.' ) ) );
	}
	if ( ! villeda_core_valid_date( $date ) ) {
		return villeda_core_error( 'villeda_invalid', 'Elige una fecha válida.', 400, array( 'fields' => array( 'date' => 'Elige una fecha válida.' ) ) );
	}
	return rest_ensure_response(
		array(
			'store' => $store['id'],
			'date'  => $date,
			'slots' => villeda_core_free_slots( $store, $date ),
		)
	);
}

/**
 * GET /products/search?q=&store=&interest=: published products of the interest's type (watches, jewelry, wedding) that
 * are available at the store, for the booking form's combobox. Products hidden from search (catalog visibility
 * hidden or catalog) are left out; the showcase pieces are "search only", so they are listed.
 */
function villeda_core_rest_product_search( $request ) {
	if ( ! function_exists( 'wc_get_products' ) ) {
		return rest_ensure_response( array() );
	}
	$store    = villeda_core_find_store( (string) $request->get_param( 'store' ) );
	$interest = villeda_core_text_param( $request, 'interest', 20 );
	$cats     = villeda_core_interest_categories();
	if ( ! $store || ! $store['active'] ) {
		return villeda_core_error( 'villeda_invalid', 'Elige una tienda válida.', 400, array( 'fields' => array( 'store' => 'Elige una tienda válida.' ) ) );
	}
	if ( ! isset( $cats[ $interest ] ) ) {
		return villeda_core_error( 'villeda_invalid', 'Elige qué te interesa ver.', 400, array( 'fields' => array( 'interest' => 'Elige qué te interesa ver.' ) ) );
	}
	$q   = mb_substr( villeda_core_text_param( $request, 'q', 80 ), 0, 80 );
	$ids = wc_get_products(
		array(
			'status'   => 'publish',
			'limit'    => -1,
			'return'   => 'ids',
			'category' => array( $cats[ $interest ] ),
			'orderby'  => 'menu_order title',
			'order'    => 'ASC',
		)
	);
	if ( '' !== $q ) {
		$found = array_map( 'intval', (array) WC_Data_Store::load( 'product' )->search_products( $q, '', false, true ) );
		$terms = get_terms( array( 'taxonomy' => 'pa_marca', 'name__like' => $q, 'fields' => 'ids', 'hide_empty' => true ) );
		if ( ! is_wp_error( $terms ) && $terms ) {
			$found = array_merge( $found, array_map( 'intval', get_objects_in_term( $terms, 'pa_marca' ) ) );
		}
		$ids = array_values( array_intersect( $ids, $found ) );
	}
	$labels = villeda_core_availability_labels();
	$out    = array();
	foreach ( $ids as $id ) {
		$state = villeda_core_product_store_state( $id, $store['slug'] );
		if ( ! isset( $labels[ $state ] ) ) {
			continue;
		}
		$product = wc_get_product( $id );
		// WooCommerce's own "hidden from search" (catalog visibility hidden or catalog only) is respected here too.
		if ( ! $product || ! in_array( $product->get_catalog_visibility(), array( 'visible', 'search' ), true ) ) {
			continue;
		}
		$brand = wp_get_object_terms( $id, 'pa_marca', array( 'fields' => 'names' ) );
		$img   = $product->get_image_id();
		$out[] = array(
			'id'           => (int) $id,
			'brand'        => is_array( $brand ) && $brand ? (string) $brand[0] : '',
			'name'         => $product->get_name(),
			'sku'          => $product->get_sku(),
			'image'        => $img ? (string) wp_get_attachment_image_url( $img, 'thumbnail' ) : '',
			'availability' => $labels[ $state ],
			'url'          => get_permalink( $id ),
		);
		if ( count( $out ) >= 8 ) {
			break;
		}
	}
	return rest_ensure_response( $out );
}

/** POST /appointments. */
function villeda_core_rest_create_appointment( $request ) {
	$limit = villeda_core_rate_limit( 'appointments' );
	if ( is_wp_error( $limit ) ) {
		return $limit;
	}
	if ( villeda_core_honeypot_tripped( $request ) ) {
		return villeda_core_error( 'villeda_spam', 'No pudimos procesar tu solicitud.', 400 );
	}

	$contact = villeda_core_contact_fields( $request, true );
	$errors  = $contact['errors'];
	$store   = villeda_core_find_store( (string) $request->get_param( 'store' ) );
	$date    = (string) $request->get_param( 'date' );
	$time    = (string) $request->get_param( 'time' );
	if ( ! $store || ! $store['active'] ) {
		$errors['store'] = 'Elige una tienda válida.';
	}
	if ( ! villeda_core_valid_date( $date ) ) {
		$errors['date'] = 'Elige una fecha válida.';
	}
	if ( ! villeda_core_valid_time( $time ) ) {
		$errors['time'] = 'Elige una hora válida.';
	}
	$interest = villeda_core_text_param( $request, 'interest', 20 );
	$interest = '' === $interest ? 'watches' : $interest;
	if ( ! isset( villeda_core_interests()[ $interest ] ) ) {
		$errors['interest'] = 'Elige qué te interesa ver.';
	}
	$source = villeda_core_text_param( $request, 'source', 20 );
	$source = '' === $source ? 'booking_form' : $source;
	if ( ! isset( villeda_core_sources()[ $source ] ) ) {
		$source = 'other';
	}
	$product_id  = villeda_core_product_param( $request, $errors );
	$product_ref = villeda_core_text_param( $request, 'product_ref', 200 );
	if ( ! $product_id && '' === $product_ref ) {
		$errors['product_ref'] = 'Dinos qué producto o referencia te interesa.';
	}
	if ( $product_id && $store && '' === villeda_core_product_store_state( $product_id, $store['slug'] ) ) {
		$errors['product_id'] = sprintf( 'Esa pieza no está en %s; elige otra o escribe la referencia.', $store['name'] );
	}
	if ( $errors ) {
		return villeda_core_error( 'villeda_invalid', 'Revisa los datos marcados.', 400, array( 'fields' => $errors ) );
	}

	$utm = array();
	foreach ( array( 'source', 'medium', 'campaign', 'term', 'content' ) as $k ) {
		$utm[ $k ] = villeda_core_text_param( $request, 'utm_' . $k, 100 );
	}
	$id = villeda_core_create_appointment(
		array(
			'store'         => $store,
			'date'          => $date,
			'time'          => $time,
			'interest'      => $interest,
			'product_id'    => $product_id,
			'product_ref'   => $product_ref,
			'name'          => $contact['values']['name'],
			'whatsapp'      => $contact['values']['whatsapp'],
			'email'         => $contact['values']['email'],
			'notes'         => mb_substr( trim( sanitize_textarea_field( (string) $request->get_param( 'notes' ) ) ), 0, 1000 ),
			'source'        => $source,
			'utm'           => $utm,
			'customer_user' => get_current_user_id(),
		)
	);
	if ( is_wp_error( $id ) ) {
		return $id;
	}
	villeda_core_notify_client_created( $id );
	villeda_core_notify_store( $id, 'created' );

	$response = rest_ensure_response(
		array_merge(
			villeda_core_appointment_data( $id, 'client' ),
			array(
				'manage' => array(
					'token'          => get_post_meta( $id, 'vl_manage_token', true ),
					'cancel_url'     => villeda_core_manage_url( $id, 'cancelar' ),
					'reschedule_url' => villeda_core_manage_url( $id, 'reprogramar' ),
					'whatsapp_url'   => villeda_core_whatsapp_link( $id ),
				),
			)
		)
	);
	$response->set_status( 201 );
	return $response;
}

/** POST /leads. */
function villeda_core_rest_create_lead( $request ) {
	$limit = villeda_core_rate_limit( 'leads' );
	if ( is_wp_error( $limit ) ) {
		return $limit;
	}
	if ( villeda_core_honeypot_tripped( $request ) ) {
		return villeda_core_error( 'villeda_spam', 'No pudimos procesar tu solicitud.', 400 );
	}
	$contact = villeda_core_contact_fields( $request, false );
	$errors  = $contact['errors'];
	$topic = villeda_core_text_param( $request, 'topic', 20 );
	// A lead needs a name and at least one way to answer: a valid WhatsApp or a valid email (flag 65). The out-of-stock
	// "Avísame" form (Estados board) has one contact field and no name, so topic notify_me may skip the name; so may the
	// assistant's "Avísame cuando llegue uno así" (notify_search). The assistant's WhatsApp handoff (topic chatbot) has neither
	// name nor contact: the conversation goes on in WhatsApp, the lead only keeps what was asked.
	$nameless = array( 'notify_me', 'chatbot', 'notify_search' );
	if ( ! in_array( $topic, $nameless, true ) && mb_strlen( $contact['values']['name'] ) < 2 ) {
		$errors['name'] = 'Escribe tu nombre.';
	}
	if ( 'chatbot' !== $topic && ! isset( $errors['whatsapp'] ) && ! isset( $errors['email'] ) && '' === $contact['values']['whatsapp'] && '' === $contact['values']['email'] ) {
		$errors['whatsapp'] = 'Escribe un WhatsApp o un correo para que podamos responderte.';
		$errors['email']    = $errors['whatsapp'];
	}
	if ( ! isset( villeda_core_lead_topics()[ $topic ] ) ) {
		$errors['topic'] = 'Elige un tema válido.';
	}
	$answers = $request->get_param( 'answers' );
	if ( null !== $answers && ! is_array( $answers ) ) {
		$errors['answers'] = 'Las respuestas no tienen un formato válido.';
	}
	// The assistant's leads are only their answers: they are required (at least one non-empty value).
	if ( in_array( $topic, array( 'chatbot', 'notify_search' ), true ) && ! isset( $errors['answers'] ) && ! array_filter( array_map( 'strval', array_filter( (array) $answers, 'is_scalar' ) ), 'strlen' ) ) {
		$errors['answers'] = 'Faltan las respuestas de la conversación.';
	}
	$product_id = villeda_core_product_param( $request, $errors );
	if ( 'notify_me' === $topic && ! isset( $errors['product_id'] ) && ( ! $product_id || 'publish' !== get_post_status( $product_id ) ) ) {
		$errors['product_id'] = 'Ese producto no existe.';
	}
	if ( $errors ) {
		return villeda_core_error( 'villeda_invalid', 'Revisa los datos marcados.', 400, array( 'fields' => $errors ) );
	}
	$answers = map_deep( (array) $answers, 'sanitize_text_field' );
	if ( strlen( (string) wp_json_encode( $answers ) ) > 5000 ) {
		return villeda_core_error( 'villeda_invalid', 'Las respuestas son demasiado largas.', 400 );
	}
	$id = villeda_core_create_lead(
		array(
			'topic'       => $topic,
			'answers'     => $answers,
			'product_id'  => $product_id,
			'source_page' => esc_url_raw( (string) $request->get_param( 'source_page' ) ),
			'name'        => $contact['values']['name'],
			'whatsapp'    => $contact['values']['whatsapp'],
			'email'       => $contact['values']['email'],
		)
	);
	if ( is_wp_error( $id ) ) {
		return $id;
	}
	$response = rest_ensure_response(
		array(
			'id'     => $id,
			'status' => 'new',
		)
	);
	$response->set_status( 201 );
	return $response;
}

// ---- Client self-service ---------------------------------------------------------------------------------------------

/**
 * Authorise a client action on an appointment: its manage token, or the signed-in owner.
 *
 * @param WP_REST_Request $request Request.
 * @return int|WP_Error Appointment ID.
 */
function villeda_core_client_authorise( $request ) {
	$limit = villeda_core_rate_limit( 'manage' );
	if ( is_wp_error( $limit ) ) {
		return $limit;
	}
	$id    = (int) $request['id'];
	$token = (string) $request->get_param( 'token' );
	$owner = is_user_logged_in() && (int) get_post_meta( $id, 'vl_customer_user', true ) === get_current_user_id();
	if ( 'vl_appointment' !== get_post_type( $id ) || ! ( $owner || villeda_core_token_ok( $id, $token ) ) ) {
		return villeda_core_error( 'villeda_forbidden', 'No pudimos verificar tu cita. Usa el enlace de tu correo.', 403 );
	}
	if ( ! in_array( get_post_meta( $id, 'vl_status', true ), array( 'pending', 'confirmed', 'rescheduled' ), true ) ) {
		return villeda_core_error( 'villeda_closed', 'Esta cita ya no se puede modificar.', 409 );
	}
	return $id;
}

/** POST /appointments/{id}/cancel. */
function villeda_core_rest_client_cancel( $request ) {
	$id = villeda_core_client_authorise( $request );
	if ( is_wp_error( $id ) ) {
		return $id;
	}
	villeda_core_set_status( $id, 'cancelled' );
	villeda_core_notify_client_changed( $id, 'cancelled' );
	villeda_core_notify_store( $id, 'cancelled' );
	return rest_ensure_response( villeda_core_appointment_data( $id, 'client' ) );
}

/** POST /appointments/{id}/reschedule. */
function villeda_core_rest_client_reschedule( $request ) {
	$id = villeda_core_client_authorise( $request );
	if ( is_wp_error( $id ) ) {
		return $id;
	}
	$done = villeda_core_reschedule( $id, (string) $request->get_param( 'date' ), (string) $request->get_param( 'time' ) );
	if ( is_wp_error( $done ) ) {
		return $done;
	}
	villeda_core_notify_client_changed( $id, 'rescheduled' );
	villeda_core_notify_store( $id, 'rescheduled' );
	return rest_ensure_response( villeda_core_appointment_data( $id, 'client' ) );
}

// ---- Staff routes -----------------------------------------------------------------------------------------------------

/** GET /staff/appointments. */
function villeda_core_rest_staff_list( $request ) {
	$date = (string) $request->get_param( 'date' );
	$date = '' === $date ? villeda_core_format( villeda_core_now() ) : $date;
	if ( ! villeda_core_valid_date( $date ) ) {
		return villeda_core_error( 'villeda_invalid', 'Elige una fecha válida.', 400 );
	}
	$view = 'week' === $request->get_param( 'view' ) ? 'week' : 'day';
	$from = $date;
	$to   = $date;
	if ( 'week' === $view ) {
		$d    = new DateTimeImmutable( $date, villeda_core_tz() );
		$from = $d->modify( 'monday this week' )->format( 'Y-m-d' );
		$to   = $d->modify( 'sunday this week' )->format( 'Y-m-d' );
	}

	$allowed = villeda_core_user_store_ids();
	$store   = (string) $request->get_param( 'store' );
	$stores  = $allowed;
	if ( '' !== $store ) {
		$found = villeda_core_find_store( $store );
		if ( ! $found || ( null !== $allowed && ! in_array( $found['id'], $allowed, true ) ) ) {
			return villeda_core_error( 'villeda_forbidden', 'No tienes permiso para ver esa tienda.', 403 );
		}
		$stores = array( $found['id'] );
	}
	$meta = array(
		'relation' => 'AND',
		array(
			'key'     => 'vl_date',
			'value'   => array( $from, $to ),
			'compare' => 'BETWEEN',
		),
	);
	if ( null !== $stores ) {
		$meta[] = array(
			'key'     => 'vl_store_id',
			'value'   => $stores ? $stores : array( 0 ),
			'compare' => 'IN',
			'type'    => 'NUMERIC',
		);
	}
	$ids   = get_posts(
		array(
			'post_type'      => 'vl_appointment',
			'post_status'    => 'any',
			'posts_per_page' => 500,
			'fields'         => 'ids',
			'meta_query'     => $meta,
		)
	);
	$items = array_map(
		static function ( $id ) {
			return villeda_core_appointment_data( $id, 'staff' );
		},
		$ids
	);
	usort(
		$items,
		static function ( $a, $b ) {
			return strcmp( $a['date'] . $a['time'] . sprintf( '%09d', $a['id'] ), $b['date'] . $b['time'] . sprintf( '%09d', $b['id'] ) );
		}
	);
	return rest_ensure_response(
		array(
			'view'         => $view,
			'from'         => $from,
			'to'           => $to,
			'appointments' => $items,
		)
	);
}

/** PATCH /staff/appointments/{id}. */
function villeda_core_rest_staff_update( $request ) {
	$id   = (int) $request['id'];
	$user = get_current_user_id();
	if ( 'vl_appointment' !== get_post_type( $id ) || ! current_user_can( 'edit_post', $id ) ) {
		return villeda_core_error( 'villeda_forbidden', 'No tienes permiso para modificar esta cita.', 403 );
	}
	$manager = current_user_can( 'vl_manage_all_stores' );
	$errors  = array();
	$current = (int) get_post_meta( $id, 'vl_assigned_advisor', true );

	$status = $request->get_param( 'status' );
	if ( null !== $status ) {
		$allowed = $manager ? array_keys( villeda_core_statuses() ) : array( 'confirmed', 'arrived', 'purchased', 'no-show' );
		if ( ! in_array( $status, $allowed, true ) ) {
			$errors['status'] = 'Ese estado no es válido para tu rol.';
		}
	}
	$take = rest_sanitize_boolean( $request->get_param( 'take' ) );
	if ( $take && $current && $current !== $user ) {
		$errors['take'] = 'Esta cita ya la tomó otro asesor.';
	}
	$assign = $request->get_param( 'assigned_advisor' );
	if ( null !== $assign ) {
		$assign = absint( $assign );
		if ( ! $manager ) {
			$errors['assigned_advisor'] = 'Solo un gerente puede asignar a otra persona.';
		} elseif ( $assign && ( ! user_can( $assign, 'vl_staff' ) || ! villeda_core_user_can_store( $assign, (int) get_post_meta( $id, 'vl_store_id', true ) ) ) ) {
			$errors['assigned_advisor'] = 'Esa persona no atiende en esta tienda.';
		}
	}
	$order_id = $request->get_param( 'order_id' );
	if ( null !== $order_id ) {
		$order_id = absint( $order_id );
		if ( $order_id && ( ! function_exists( 'wc_get_order' ) || ! wc_get_order( $order_id ) ) ) {
			$errors['order_id'] = 'Ese pedido no existe.';
		}
	}
	$date = $request->get_param( 'date' );
	$time = $request->get_param( 'time' );
	if ( ( null !== $date || null !== $time ) && ( ! villeda_core_valid_date( (string) $date ) || ! villeda_core_valid_time( (string) $time ) ) ) {
		$errors['date'] = 'Para reprogramar envía una fecha y una hora válidas.';
	}
	if ( $errors ) {
		return villeda_core_error( 'villeda_invalid', 'Revisa los datos marcados.', isset( $errors['take'] ) ? 409 : 400, array( 'fields' => $errors ) );
	}

	if ( null !== $date ) {
		$done = villeda_core_reschedule( $id, $date, $time, $user );
		if ( is_wp_error( $done ) ) {
			return $done;
		}
		villeda_core_notify_client_changed( $id, 'rescheduled' );
		villeda_core_notify_store( $id, 'rescheduled' );
	}
	if ( null !== $status && get_post_meta( $id, 'vl_status', true ) !== $status ) {
		villeda_core_set_status( $id, $status, $user );
		if ( 'cancelled' === $status ) {
			villeda_core_notify_client_changed( $id, 'cancelled' );
			villeda_core_notify_store( $id, 'cancelled' );
		}
	}
	if ( $take ) {
		update_post_meta( $id, 'vl_assigned_advisor', $user );
		villeda_core_log( $id, 'assign', (string) $user, $user );
	} elseif ( null !== $assign ) {
		update_post_meta( $id, 'vl_assigned_advisor', $assign );
		villeda_core_log( $id, 'assign', (string) $assign, $user );
	}
	if ( null !== $order_id ) {
		update_post_meta( $id, 'vl_order_id', $order_id );
		villeda_core_log( $id, 'order', (string) $order_id, $user );
	}
	return rest_ensure_response( villeda_core_appointment_data( $id, 'staff' ) );
}
