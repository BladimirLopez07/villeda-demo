/**
 * villeda/carrusel-productos — vanilla, no dependencies. Initialised per [data-vl-block="carrusel-productos"].
 *
 * - Tabs (WAI-ARIA tabs pattern): click, Left/Right (wrapping), Home, End move focus and selection; roving tabindex
 *   (0 on the selected tab, -1 on the rest); the selected panel is shown, the others get `hidden`. No AJAX: the server
 *   rendered every panel.
 * - Product cards (wishlist hearts, "Vista rápida"): the shared assets/js/product-cards.js, a dependency of this script.
 */
( function () {
	'use strict';

	function initTabs( block ) {
		var tabs = Array.prototype.slice.call( block.querySelectorAll( '[role="tab"]' ) );
		function select( tab, focus ) {
			tabs.forEach( function ( t ) {
				var on = t === tab;
				t.setAttribute( 'aria-selected', on ? 'true' : 'false' );
				t.tabIndex = on ? 0 : -1;
				var panel = document.getElementById( t.getAttribute( 'aria-controls' ) );
				if ( panel ) {
					panel.hidden = ! on;
				}
			} );
			if ( focus ) {
				tab.focus();
			}
		}
		tabs.forEach( function ( tab, i ) {
			tab.addEventListener( 'click', function () {
				select( tab, false );
			} );
			tab.addEventListener( 'keydown', function ( e ) {
				var to = null;
				if ( e.key === 'ArrowRight' ) {
					to = tabs[ ( i + 1 ) % tabs.length ];
				} else if ( e.key === 'ArrowLeft' ) {
					to = tabs[ ( i - 1 + tabs.length ) % tabs.length ];
				} else if ( e.key === 'Home' ) {
					to = tabs[ 0 ];
				} else if ( e.key === 'End' ) {
					to = tabs[ tabs.length - 1 ];
				}
				if ( to ) {
					e.preventDefault();
					select( to, true );
				}
			} );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="carrusel-productos"]' ), function ( block ) {
		initTabs( block );
		window.villedaProductCards.init( block ); // assets/js/product-cards.js (wishlist hearts, "Vista rápida")
	} );
}() );
