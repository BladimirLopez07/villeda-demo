/**
 * villeda/carrito — vanilla, no dependencies. Initialised per [data-vl-block="carrito"]. The cart form posts to
 * WooCommerce's update_cart handler; here − / + change the quantity (bounded by data-min / data-max) and any quantity
 * change submits the form as "Actualizar carrito". Quantity 0 removes the line (WooCommerce's rule).
 */
( function () {
	'use strict';

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="carrito"] .woocommerce-cart-form' ), function ( form ) {
		var update = form.querySelector( 'button[name="update_cart"]' );
		function submit() {
			form.requestSubmit ? form.requestSubmit( update ) : update.click();
		}
		Array.prototype.forEach.call( form.querySelectorAll( '.vl-qty' ), function ( box ) {
			var input = box.querySelector( 'input' );
			var buttons = box.querySelectorAll( 'button' );
			function step( d ) {
				var v = parseInt( input.value, 10 ) || 0;
				var min = Number( input.getAttribute( 'data-min' ) || 0 );
				var max = input.hasAttribute( 'data-max' ) ? Number( input.getAttribute( 'data-max' ) ) : Infinity;
				var next = Math.min( max, Math.max( min, v + d ) );
				if ( next !== v ) {
					input.value = String( next );
					submit();
				}
			}
			buttons[ 0 ].addEventListener( 'click', function () { step( -1 ); } );
			buttons[ 1 ].addEventListener( 'click', function () { step( 1 ); } );
			input.addEventListener( 'change', submit );
		} );
	} );
}() );
