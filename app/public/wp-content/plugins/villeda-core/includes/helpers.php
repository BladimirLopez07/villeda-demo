<?php
/**
 * Small shared helpers: clock, dates, errors.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

/** The business time zone. */
function villeda_core_tz() {
	return new DateTimeZone( 'America/Guatemala' );
}

/**
 * Current Unix time. Tests fix it with the `villeda_core_now` filter.
 *
 * @return int
 */
function villeda_core_now() {
	return (int) apply_filters( 'villeda_core_now', time() );
}

/**
 * Format a timestamp in the business time zone.
 *
 * @param int    $ts     Unix time.
 * @param string $format Date format.
 * @return string
 */
function villeda_core_format( $ts, $format = 'Y-m-d' ) {
	return ( new DateTimeImmutable( '@' . (int) $ts ) )->setTimezone( villeda_core_tz() )->format( $format );
}

/** Whether $date is a real YYYY-MM-DD date. */
function villeda_core_valid_date( $date ) {
	if ( ! is_string( $date ) || ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $date ) ) {
		return false;
	}
	$d = DateTimeImmutable::createFromFormat( '!Y-m-d', $date, villeda_core_tz() );
	return $d && $d->format( 'Y-m-d' ) === $date;
}

/** Whether $time is a real HH:MM time. */
function villeda_core_valid_time( $time ) {
	return is_string( $time ) && (bool) preg_match( '/^([01]\d|2[0-3]):[0-5]\d$/', $time );
}

/**
 * Unix time of a local date and time, or 0.
 *
 * @param string $date YYYY-MM-DD.
 * @param string $time HH:MM.
 * @return int
 */
function villeda_core_slot_ts( $date, $time ) {
	$d = DateTimeImmutable::createFromFormat( 'Y-m-d H:i', $date . ' ' . $time, villeda_core_tz() );
	return $d ? $d->getTimestamp() : 0;
}

/**
 * A WP_Error shaped for the REST API.
 *
 * @param string $code    Error code.
 * @param string $message Spanish message.
 * @param int    $status  HTTP status.
 * @param array  $extra   Extra data (e.g. `fields`).
 * @return WP_Error
 */
function villeda_core_error( $code, $message, $status = 400, $extra = array() ) {
	return new WP_Error( $code, $message, array_merge( array( 'status' => $status ), $extra ) );
}

/**
 * Spanish long date, e.g. "martes 8 de diciembre de 2026".
 *
 * @param string $date YYYY-MM-DD.
 * @return string
 */
function villeda_core_long_date( $date ) {
	$ts = villeda_core_slot_ts( $date, '12:00' );
	return $ts ? wp_date( 'l j \d\e F \d\e Y', $ts, villeda_core_tz() ) : $date;
}

/**
 * Spanish date without the year, e.g. "sábado 12 de diciembre".
 *
 * @param string $date YYYY-MM-DD.
 * @return string
 */
function villeda_core_short_date( $date ) {
	$ts = villeda_core_slot_ts( $date, '12:00' );
	return $ts ? wp_date( 'l j \d\e F', $ts, villeda_core_tz() ) : $date;
}
