/**
 * villeda/mi-cuenta — vanilla, no dependencies besides assets/js/product-cards.js. Fills each wishlist grid
 * (ul[data-vl-wishlist], data-limit cards) from the browser's wishlist (localStorage, via window.villedaProductCards.ids)
 * with server-rendered cards from /wp-json/villeda/v1/tarjetas, shows the empty message when there are none and
 * updates the panel's count; the hearts on those cards then work as everywhere else.
 */
( function () {
	'use strict';

	var api = ( document.querySelector( 'link[rel="https://api.w.org/"]' ) || {} ).href || '/wp-json/';

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="mi-cuenta"]' ), function ( section ) {
		var ids = window.villedaProductCards.ids();
		Array.prototype.forEach.call( section.querySelectorAll( '[data-vl-wishlist-count]' ), function ( n ) {
			n.textContent = String( ids.length );
		} );
		Array.prototype.forEach.call( section.querySelectorAll( 'ul[data-vl-wishlist]' ), function ( grid ) {
			var empty = grid.parentNode.querySelector( '[data-vl-wishlist-empty]' );
			var limit = Number( grid.getAttribute( 'data-limit' ) ) || 48;
			if ( ! ids.length ) {
				empty.hidden = false;
				return;
			}
			window.fetch( api + 'villeda/v1/tarjetas?ids=' + ids.slice( -limit ).reverse().join( ',' ), { credentials: 'same-origin' } )
				.then( function ( r ) { return r.ok ? r.json() : { html: '', count: 0 }; } )
				.then( function ( d ) {
					grid.innerHTML = d.html; // server-rendered card markup (escaped in inc/product-card.php)
					empty.hidden = d.count > 0;
					window.villedaProductCards.init( grid );
				} )
				.catch( function () { empty.hidden = false; } );
		} );
	} );
}() );
