/**
 * villeda/guia-regalos — vanilla, no dependencies. Initialised per [data-vl-block="guia-regalos"].
 *
 * The chips are toggle buttons (aria-pressed), exactly one pressed at a time, as on the design board. They do not
 * filter the cards (the board does not either). The server renders the first chip pressed, so the page is right without JS.
 * Enter and Space are the native <button> behaviour (both fire click).
 */
( function () {
	'use strict';

	function init( block ) {
		var chips = Array.prototype.slice.call( block.querySelectorAll( '.vl-gifts__chips .vl-chip' ) );
		chips.forEach( function ( chip ) {
			chip.addEventListener( 'click', function () {
				chips.forEach( function ( other ) {
					other.setAttribute( 'aria-pressed', other === chip ? 'true' : 'false' );
				} );
			} );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="guia-regalos"]' ), init );
}() );
