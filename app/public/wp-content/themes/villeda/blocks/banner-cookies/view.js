/**
 * villeda/banner-cookies — vanilla, no dependencies. Shows the notice only when the browser has no saved choice (localStorage
 * key "villeda:cookies": "accepted" or "essential") and saves the choice on a click, then removes the notice: it appears once.
 * The choice is also on <html data-vl-consent="…"> and announced as a "villeda:consent" event ({ detail: { choice } }), which is the
 * hook for any future analytics: nothing that tracks may load before "accepted" (today only WooCommerce's order attribution,
 * turned on here after "Aceptar"; HANDOFF §5, Analytics, is not built). Without localStorage (blocked) the choice is kept for the page only.
 */
( function () {
	'use strict';

	var KEY = 'villeda:cookies';

	function read() {
		try {
			return window.localStorage.getItem( KEY );
		} catch ( e ) {
			return null;
		}
	}

	// WooCommerce order attribution (sbjs_* cookies) is off until "Aceptar" (inc/shop-ui.php); its script may load after this one.
	function allowAttribution() {
		var wa = window.wc_order_attribution;
		if ( wa && 'function' === typeof wa.setOrderTracking ) {
			wa.setOrderTracking( true );
		}
	}

	function apply( choice ) {
		if ( 'accepted' === choice ) {
			if ( 'complete' === document.readyState ) {
				allowAttribution();
			} else {
				window.addEventListener( 'load', allowAttribution );
			}
		}
		document.documentElement.setAttribute( 'data-vl-consent', choice );
		document.dispatchEvent( new window.CustomEvent( 'villeda:consent', { detail: { choice: choice } } ) );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="banner-cookies"]' ), function ( region ) {
		var saved = read();
		if ( 'accepted' === saved || 'essential' === saved ) {
			apply( saved );
			region.parentNode.removeChild( region );
			return;
		}
		region.hidden = false;
		Array.prototype.forEach.call( region.querySelectorAll( '[data-vl-cookie]' ), function ( button ) {
			button.addEventListener( 'click', function () {
				var choice = button.getAttribute( 'data-vl-cookie' );
				try {
					window.localStorage.setItem( KEY, choice );
				} catch ( e ) {
					// Blocked storage: the choice only lasts for this page.
				}
				apply( choice );
				region.parentNode.removeChild( region );
			} );
		} );
	} );
}() );
