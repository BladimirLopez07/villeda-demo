/**
 * villeda/mi-cuenta — vanilla, no dependencies besides assets/js/product-cards.js. Fills each wishlist grid
 * (ul[data-vl-wishlist], data-limit cards) from the browser's wishlist (localStorage, via window.villedaProductCards.ids)
 * with server-rendered cards from /wp-json/villeda/v1/tarjetas, shows the empty message when there are none and
 * updates the panel's count; the hearts on those cards then work as everywhere else. While the request is in flight the grid shows
 * the board's loading skeleton cards (aria-busy on the grid, the cards themselves aria-hidden).
 */
( function () {
	'use strict';

	var api = ( document.querySelector( 'link[rel="https://api.w.org/"]' ) || {} ).href || '/wp-json/';

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="mi-cuenta"]' ), function ( section ) {
		// "Cancelar" on an appointment: confirm, then POST /appointments/{id}/cancel as the signed-in owner (REST nonce, no token).
		// Without JS the link opens the booking page's cancel step.
		section.addEventListener( 'click', function ( e ) {
			var link = e.target.closest ? e.target.closest( 'a[data-vl-cancel]' ) : null;
			var box = link ? link.closest( '[data-vl-appts]' ) : null;
			if ( ! link || ! box ) {
				return;
			}
			e.preventDefault();
			if ( ! window.confirm( '¿Seguro que quieres cancelar tu cita?' ) ) {
				return;
			}
			link.setAttribute( 'aria-disabled', 'true' );
			window.fetch( box.getAttribute( 'data-vl-api' ) + 'appointments/' + link.getAttribute( 'data-vl-cancel' ) + '/cancel', {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': box.getAttribute( 'data-vl-nonce' ) },
				body: '{}'
			} ).then( function ( r ) {
				return r.json().then( function ( d ) { return { ok: r.ok, body: d }; } );
			} ).then( function ( res ) {
				if ( res.ok ) {
					window.location.reload();
				} else {
					link.removeAttribute( 'aria-disabled' );
					window.alert( ( res.body && res.body.message ) || 'No pudimos cancelar tu cita. Inténtalo de nuevo.' );
				}
			} ).catch( function () {
				link.removeAttribute( 'aria-disabled' );
				window.alert( 'No pudimos cancelar tu cita. Inténtalo de nuevo.' );
			} );
		} );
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
			// Loading skeletons (Estados board, section 03): up to 3 placeholder cards (the grid's columns), one per saved watch, until the cards arrive.
			var skeletons = '';
			for ( var i = 0; i < Math.min( ids.length, limit, 3 ); i++ ) {
				skeletons += '<li class="vl-stack vl-product-skeleton" style="gap: .75rem" aria-hidden="true"><div class="vl-skeleton" style="aspect-ratio: 1"></div><div class="vl-skeleton" style="height: 10px; width: 35%"></div><div class="vl-skeleton" style="height: 18px; width: 80%"></div><div class="vl-skeleton" style="height: 12px; width: 30%"></div></li>';
			}
			grid.innerHTML = skeletons; // static markup, no user data
			grid.setAttribute( 'aria-busy', 'true' );
			window.fetch( api + 'villeda/v1/tarjetas?ids=' + ids.slice( -limit ).reverse().join( ',' ), { credentials: 'same-origin' } )
				.then( function ( r ) { return r.ok ? r.json() : { html: '', count: 0 }; } )
				.then( function ( d ) {
					grid.innerHTML = d.html; // server-rendered card markup (escaped in inc/product-card.php)
					grid.removeAttribute( 'aria-busy' );
					empty.hidden = d.count > 0;
					window.villedaProductCards.init( grid );
				} )
				.catch( function () {
					grid.innerHTML = '';
					grid.removeAttribute( 'aria-busy' );
					empty.hidden = false;
				} );
		} );
	} );
}() );
