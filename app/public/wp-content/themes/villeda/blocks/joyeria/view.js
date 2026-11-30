/**
 * villeda/joyeria — vanilla, no dependencies. Initialised per [data-vl-block="joyeria"].
 *
 * Showcase filter ("Todo / Oro / Plata / Diamantes"): the chips (aria-pressed) show only the pieces whose data-material
 * matches, and "Ver piezas" in an area tile selects that material before the browser moves to #vitrina. The server
 * already renders the selected material on /joyeria/<material>/; this only keeps it in step after a click.
 */
( function () {
	'use strict';

	function init( root ) {
		var chips = Array.prototype.slice.call( root.querySelectorAll( '[data-vl-filter]' ) );
		var cards = Array.prototype.slice.call( root.querySelectorAll( '.vl-jewel-card' ) );
		if ( ! chips.length ) {
			return;
		}
		function select( material ) {
			chips.forEach( function ( c ) {
				var on = c.getAttribute( 'data-vl-filter' ) === material;
				c.setAttribute( 'aria-pressed', on ? 'true' : 'false' );
				c.classList.toggle( 'is-active', on );
			} );
			cards.forEach( function ( card ) {
				card.hidden = '' !== material && card.getAttribute( 'data-material' ) !== material;
			} );
		}
		chips.forEach( function ( c ) {
			c.addEventListener( 'click', function () {
				select( c.getAttribute( 'data-vl-filter' ) );
			} );
		} );
		Array.prototype.forEach.call( root.querySelectorAll( 'a[data-vl-material]' ), function ( a ) {
			a.addEventListener( 'click', function () {
				select( a.getAttribute( 'data-vl-material' ) );
			} );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="joyeria"]' ), init );
}() );
