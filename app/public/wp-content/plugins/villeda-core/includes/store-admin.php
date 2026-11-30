<?php
/**
 * wp-admin editing of a store (administrators and managers): one metabox with every field.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

add_action( 'add_meta_boxes_vl_store', 'villeda_core_store_metabox' );
add_action( 'save_post_vl_store', 'villeda_core_store_save', 10, 2 );

/** Add the metabox. */
function villeda_core_store_metabox() {
	add_meta_box( 'villeda-store', 'Datos de la tienda', 'villeda_core_store_metabox_render', 'vl_store', 'normal', 'high' );
}

/**
 * Render the metabox.
 *
 * @param WP_Post $post Store.
 */
function villeda_core_store_metabox_render( $post ) {
	$s = villeda_core_store_data( $post );
	wp_nonce_field( 'villeda_store_' . $post->ID, 'villeda_store_nonce' );
	$text = array(
		'vl_zone'         => array( 'Zona', $s['zone'] ),
		'vl_address'      => array( 'Dirección', $s['address'] ),
		'vl_phones'       => array( 'Teléfonos (uno por línea)', implode( "\n", $s['phones'] ) ),
		'vl_tel'          => array( 'Teléfono para el botón de llamar (solo dígitos)', $s['tel'] ),
		'vl_waze'         => array( 'Búsqueda en Waze', $s['waze'] ),
		'vl_lat'          => array( 'Latitud (opcional)', $s['lat'] ),
		'vl_lng'          => array( 'Longitud (opcional)', $s['lng'] ),
		'vl_notify_email' => array( 'Correo para avisos de citas', $s['notify_email'] ),
	);
	echo '<table class="form-table"><tbody>';
	foreach ( $text as $key => $def ) {
		echo '<tr><th><label for="' . esc_attr( $key ) . '">' . esc_html( $def[0] ) . '</label></th><td>';
		if ( 'vl_phones' === $key ) {
			echo '<textarea class="large-text" rows="2" id="' . esc_attr( $key ) . '" name="' . esc_attr( $key ) . '">' . esc_textarea( $def[1] ) . '</textarea>';
		} else {
			echo '<input class="regular-text" type="text" id="' . esc_attr( $key ) . '" name="' . esc_attr( $key ) . '" value="' . esc_attr( $def[1] ) . '">';
		}
		echo '</td></tr>';
	}
	$labels = array(
		'mon' => 'Lunes',
		'tue' => 'Martes',
		'wed' => 'Miércoles',
		'thu' => 'Jueves',
		'fri' => 'Viernes',
		'sat' => 'Sábado',
		'sun' => 'Domingo',
	);
	echo '<tr><th>Horario (vacío = cerrado)</th><td>';
	foreach ( $labels as $day => $label ) {
		$open  = $s['hours'][ $day ]['open'] ?? '';
		$close = $s['hours'][ $day ]['close'] ?? '';
		echo '<p><span style="display:inline-block;width:6em">' . esc_html( $label ) . '</span>'
			. '<input type="time" name="vl_hours[' . esc_attr( $day ) . '][open]" value="' . esc_attr( $open ) . '" aria-label="' . esc_attr( $label . ': abre' ) . '"> a '
			. '<input type="time" name="vl_hours[' . esc_attr( $day ) . '][close]" value="' . esc_attr( $close ) . '" aria-label="' . esc_attr( $label . ': cierra' ) . '"></p>';
	}
	echo '</td></tr>';
	$numbers = array(
		'vl_slot_length'    => array( 'Duración de cada cita (minutos)', $s['slot_length'] ),
		'vl_capacity'       => array( 'Citas por horario (asesores)', $s['capacity'] ),
		'vl_min_notice'     => array( 'Aviso mínimo (horas)', $s['min_notice'] ),
		'vl_booking_window' => array( 'Ventana de reserva (días)', $s['window'] ),
	);
	foreach ( $numbers as $key => $def ) {
		echo '<tr><th><label for="' . esc_attr( $key ) . '">' . esc_html( $def[0] ) . '</label></th><td><input type="number" min="0" id="' . esc_attr( $key ) . '" name="' . esc_attr( $key ) . '" value="' . esc_attr( $def[1] ) . '"></td></tr>';
	}
	echo '<tr><th><label for="vl_closed_dates">Días cerrados (feriados), uno por línea, AAAA-MM-DD</label></th><td><textarea class="large-text" rows="3" id="vl_closed_dates" name="vl_closed_dates">' . esc_textarea( implode( "\n", $s['closed_dates'] ) ) . '</textarea></td></tr>';
	echo '<tr><th>Activa</th><td><label><input type="checkbox" name="vl_active" value="1"' . checked( $s['active'], true, false ) . '> Recibe citas</label></td></tr>';
	echo '</tbody></table>';
}

/**
 * Save the metabox.
 *
 * @param int     $post_id Store ID.
 * @param WP_Post $post    Store.
 */
function villeda_core_store_save( $post_id, $post ) {
	if ( ! isset( $_POST['villeda_store_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['villeda_store_nonce'] ) ), 'villeda_store_' . $post_id ) ) {
		return;
	}
	if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || ! current_user_can( 'edit_post', $post_id ) ) {
		return;
	}
	$text_keys = array( 'vl_zone', 'vl_address', 'vl_phones', 'vl_tel', 'vl_waze', 'vl_lat', 'vl_lng', 'vl_notify_email', 'vl_slot_length', 'vl_capacity', 'vl_min_notice', 'vl_booking_window', 'vl_closed_dates' );
	foreach ( $text_keys as $key ) {
		if ( isset( $_POST[ $key ] ) ) {
			// Each key's registered sanitize_callback runs inside update_post_meta().
			update_post_meta( $post_id, $key, wp_unslash( $_POST[ $key ] ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		}
	}
	update_post_meta( $post_id, 'vl_hours', isset( $_POST['vl_hours'] ) && is_array( $_POST['vl_hours'] ) ? wp_unslash( $_POST['vl_hours'] ) : array() ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	update_post_meta( $post_id, 'vl_active', ! empty( $_POST['vl_active'] ) );
}
