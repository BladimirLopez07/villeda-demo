<?php
/**
 * Emails (phase 1): client confirmation, store notice, 24 h reminder, cancel and reschedule. Plain HTML via wp_mail.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

add_action( 'villeda_core_send_reminders', 'villeda_core_send_due_reminders' );
add_action( 'init', 'villeda_core_schedule_cron' );

/** WhatsApp number of the shop (HANDOFF §2). */
const VILLEDA_CORE_WHATSAPP = '50253444405';

/** Schedule the hourly reminder job once. */
function villeda_core_schedule_cron() {
	if ( ! wp_next_scheduled( 'villeda_core_send_reminders' ) ) {
		wp_schedule_event( time() + 60, 'hourly', 'villeda_core_send_reminders' );
	}
}

/**
 * Send one HTML email.
 *
 * @param string $to      Recipient.
 * @param string $subject Subject.
 * @param string $title   Heading.
 * @param string $html    Body HTML (already escaped by the caller).
 * @return bool
 */
function villeda_core_mail( $to, $subject, $title, $html ) {
	if ( ! is_email( $to ) ) {
		return false;
	}
	$body = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1b1b1b;max-width:560px">'
		. '<h1 style="font-size:22px;margin:0 0 16px">' . esc_html( $title ) . '</h1>' . $html
		. '<p style="margin-top:24px;color:#666;font-size:14px">Joyerías Villeda · PBX (+502) 6671-9200</p></div>';
	return wp_mail( $to, $subject, $body, array( 'Content-Type: text/html; charset=UTF-8' ) );
}

/**
 * Details block (store, date, time, address, Waze) of an appointment, as HTML.
 *
 * @param int $id Appointment ID.
 * @return string
 */
function villeda_core_appointment_summary_html( $id ) {
	$a    = villeda_core_appointment_data( $id, 'staff' );
	$rows = array(
		'Tienda'    => $a['store']['name'] ?? '',
		'Dirección' => $a['store']['address'] ?? '',
		'Fecha'     => villeda_core_long_date( $a['date'] ),
		'Hora'      => $a['time'],
	);
	$html = '<table style="border-collapse:collapse">';
	foreach ( $rows as $label => $value ) {
		$html .= '<tr><td style="padding:4px 12px 4px 0;color:#666">' . esc_html( $label ) . '</td><td style="padding:4px 0"><strong>' . esc_html( $value ) . '</strong></td></tr>';
	}
	$html .= '</table>';
	if ( ! empty( $a['store'] ) ) {
		$html .= '<p><a href="' . esc_url( $a['store']['waze'] ) . '">Cómo llegar (Waze)</a></p>';
	}
	return $html;
}

/**
 * WhatsApp link with the appointment prefilled.
 *
 * @param int $id Appointment ID.
 * @return string
 */
function villeda_core_whatsapp_link( $id ) {
	$a    = villeda_core_appointment_data( $id, 'staff' );
	$text = sprintf(
		'Hola, soy %s. Tengo una cita en %s el %s a las %s (cita #%d).',
		$a['client']['name'],
		$a['store']['name'] ?? 'la tienda',
		villeda_core_long_date( $a['date'] ),
		$a['time'],
		$id
	);
	return 'https://wa.me/' . VILLEDA_CORE_WHATSAPP . '?text=' . rawurlencode( $text );
}

/** Manage links and WhatsApp link block for the client. */
function villeda_core_client_links_html( $id ) {
	return '<p><a href="' . esc_url( villeda_core_manage_url( $id, 'reprogramar' ) ) . '">Reprogramar mi cita</a> · '
		. '<a href="' . esc_url( villeda_core_manage_url( $id, 'cancelar' ) ) . '">Cancelar mi cita</a></p>'
		. '<p><a href="' . esc_url( villeda_core_whatsapp_link( $id ) ) . '">Escríbenos por WhatsApp (+502 5344-4405)</a></p>';
}

/**
 * Client's confirmation of a new appointment.
 *
 * @param int $id Appointment ID.
 * @return bool
 */
function villeda_core_notify_client_created( $id ) {
	$name = get_post_meta( $id, 'vl_client_name', true );
	$html = '<p>Hola ' . esc_html( $name ) . ', recibimos tu solicitud de cita. Te esperamos:</p>'
		. villeda_core_appointment_summary_html( $id ) . villeda_core_client_links_html( $id );
	return villeda_core_mail( get_post_meta( $id, 'vl_client_email', true ), 'Tu cita en Joyerías Villeda', 'Tu cita está registrada', $html );
}

/**
 * Email to the store's team: the client's contact and what they want.
 *
 * @param int    $id    Appointment ID.
 * @param string $event created | cancelled | rescheduled.
 * @return bool
 */
function villeda_core_notify_store( $id, $event = 'created' ) {
	$store = villeda_core_store_data( (int) get_post_meta( $id, 'vl_store_id', true ) );
	if ( ! $store || ! $store['notify_email'] ) {
		return false;
	}
	$titles = array(
		'created'     => 'Nueva cita',
		'cancelled'   => 'Cita cancelada',
		'rescheduled' => 'Cita reprogramada',
	);
	$a      = villeda_core_appointment_data( $id, 'staff' );
	$ref    = $a['product']['id'] ? get_the_title( $a['product']['id'] ) : $a['product']['ref'];
	$wa_num = $a['client']['whatsapp'];
	$wa_link = $wa_num ? 'https://wa.me/' . $wa_num . '?text=' . rawurlencode( sprintf( 'Hola %s, te escribimos de Joyerías Villeda sobre tu cita del %s a las %s.', $a['client']['name'], villeda_core_short_date( $a['date'] ), $a['time'] ) ) : '';
	$html   = villeda_core_appointment_summary_html( $id )
		. '<p>Cliente: <strong>' . esc_html( $a['client']['name'] ) . '</strong><br>WhatsApp: ' . esc_html( $a['client']['whatsapp'] )
		. '<br>Correo: ' . esc_html( $a['client']['email'] ) . ( $wa_link ? '<br><a href="' . esc_url( $wa_link ) . '">Escribirle por WhatsApp</a>' : '' ) . '<br>Interés: ' . esc_html( villeda_core_interests()[ $a['interest'] ] ?? $a['interest'] )
		. ( $ref ? '<br>Producto: ' . esc_html( $ref ) : '' )
		. ( $a['client']['notes'] ? '<br>Notas: ' . esc_html( $a['client']['notes'] ) : '' ) . '</p>';
	return villeda_core_mail( $store['notify_email'], $titles[ $event ] . ' · ' . $store['name'] . ' · ' . $a['date'] . ' ' . $a['time'], $titles[ $event ], $html );
}

/**
 * Cancellation or reschedule notice to the client.
 *
 * @param int    $id    Appointment ID.
 * @param string $event cancelled | rescheduled.
 * @return bool
 */
function villeda_core_notify_client_changed( $id, $event ) {
	$name = get_post_meta( $id, 'vl_client_name', true );
	if ( 'cancelled' === $event ) {
		$html = '<p>Hola ' . esc_html( $name ) . ', tu cita fue cancelada. Si quieres, agenda otra cuando gustes.</p>'
			. villeda_core_appointment_summary_html( $id )
			. '<p><a href="' . esc_url( home_url( '/agendar-cita/' ) ) . '">Agendar una nueva cita</a></p>';
		return villeda_core_mail( get_post_meta( $id, 'vl_client_email', true ), 'Tu cita fue cancelada', 'Cita cancelada', $html );
	}
	$html = '<p>Hola ' . esc_html( $name ) . ', tu cita quedó reprogramada:</p>' . villeda_core_appointment_summary_html( $id ) . villeda_core_client_links_html( $id );
	return villeda_core_mail( get_post_meta( $id, 'vl_client_email', true ), 'Tu cita fue reprogramada', 'Cita reprogramada', $html );
}

/**
 * Send every reminder that is due: appointments starting within 24 h, once each. Appointments booked less than 24 h
 * ahead are marked as reminded without an email (the client just got the confirmation).
 *
 * @param int|null $now Unix time (default: villeda_core_now()).
 * @return int Reminders sent.
 */
function villeda_core_send_due_reminders( $now = null ) {
	$now   = $now ? (int) $now : villeda_core_now();
	$dates = array();
	for ( $i = 0; $i <= 2; $i++ ) {
		$dates[] = villeda_core_format( $now + $i * DAY_IN_SECONDS );
	}
	$ids  = get_posts(
		array(
			'post_type'      => 'vl_appointment',
			'post_status'    => 'any',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'meta_query'     => array(
				'relation' => 'AND',
				array(
					'key'     => 'vl_date',
					'value'   => $dates,
					'compare' => 'IN',
				),
				array(
					'key'     => 'vl_status',
					'value'   => array( 'pending', 'confirmed', 'rescheduled' ),
					'compare' => 'IN',
				),
				array(
					'key'     => 'vl_reminder_sent',
					'value'   => 0,
					'compare' => '<=',
					'type'    => 'NUMERIC',
				),
			),
		)
	);
	$sent = 0;
	foreach ( $ids as $id ) {
		$ts = villeda_core_slot_ts( get_post_meta( $id, 'vl_date', true ), get_post_meta( $id, 'vl_time', true ) );
		if ( $ts <= $now || $ts - $now > DAY_IN_SECONDS ) {
			continue;
		}
		if ( (int) get_post_meta( $id, 'vl_created', true ) >= $ts - DAY_IN_SECONDS ) {
			update_post_meta( $id, 'vl_reminder_sent', $now );
			continue;
		}
		$name = get_post_meta( $id, 'vl_client_name', true );
		$date = (string) get_post_meta( $id, 'vl_date', true );
		$when = villeda_core_short_date( $date ) . ' a las ' . get_post_meta( $id, 'vl_time', true );
		$day  = $date === villeda_core_format( $now + DAY_IN_SECONDS ) ? 'de mañana, el ' : 'para el ';
		$html = '<p>Hola ' . esc_html( $name ) . ', te recordamos tu cita ' . esc_html( $day . $when ) . ':</p>' . villeda_core_appointment_summary_html( $id ) . villeda_core_client_links_html( $id );
		// Marked as sent only after wp_mail succeeds, so a failed send is retried on the next run.
		if ( villeda_core_mail( get_post_meta( $id, 'vl_client_email', true ), 'Recordatorio de tu cita en Joyerías Villeda', 'Te esperamos pronto', $html ) ) {
			update_post_meta( $id, 'vl_reminder_sent', $now );
			++$sent;
		}
	}
	return $sent;
}
