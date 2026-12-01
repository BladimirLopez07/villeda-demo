/**
 * villeda/marca — vanilla. Only the shared product cards (wishlist hearts, "Vista rápida": assets/js/product-cards.js,
 * a dependency of this script); the page has no other behaviour (the board's chips are links to the catalog).
 */
( function () {
	'use strict';

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="marca"]' ), function ( block ) {
		window.villedaProductCards.init( block );
	} );
}() );
