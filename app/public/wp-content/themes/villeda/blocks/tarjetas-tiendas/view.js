/**
 * villeda/tarjetas-tiendas — vanilla, no dependencies. Initialised per [data-vl-block="tarjetas-tiendas"].
 *
 * Open-now badge: the hour in America/Guatemala (Intl.DateTimeFormat, no DST) against 10:00-20:00, same texts and classes as
 * the board ("Abierto ahora" / vl-badge--open, "Cerrado · abre 10:00" / vl-badge--soldout). The server renders the same value
 * for the time of the request, so the page is right without JS; this keeps it right for a cached page or a long visit.
 */
( function () {
	'use strict';

	function guatemalaHour() {
		var parts = new Intl.DateTimeFormat( 'en-US', { timeZone: 'America/Guatemala', hour: 'numeric', hourCycle: 'h23' } ).formatToParts( new Date() );
		for ( var i = 0; i < parts.length; i++ ) {
			if ( parts[ i ].type === 'hour' ) {
				return parseInt( parts[ i ].value, 10 ) % 24;
			}
		}
		return null;
	}

	function init( block ) {
		var hour = guatemalaHour();
		if ( hour === null ) {
			return;
		}
		var open = hour >= 10 && hour < 20;
		Array.prototype.forEach.call( block.querySelectorAll( '[data-vl-store-status]' ), function ( badge ) {
			badge.className = open ? 'vl-badge vl-badge--open' : 'vl-badge vl-badge--soldout';
			badge.textContent = open ? 'Abierto ahora' : 'Cerrado · abre 10:00';
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="tarjetas-tiendas"]' ), init );
}() );
