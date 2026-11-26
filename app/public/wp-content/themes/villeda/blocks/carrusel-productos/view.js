/**
 * villeda/carrusel-productos — vanilla, no dependencies. Initialised per [data-vl-block="carrusel-productos"].
 *
 * - Tabs (WAI-ARIA tabs pattern): click, Left/Right (wrapping), Home, End move focus and selection; roving tabindex
 *   (0 on the selected tab, -1 on the rest); the selected panel is shown, the others get `hidden`. No AJAX: the server
 *   rendered every panel.
 * - Wishlist hearts: aria-pressed toggles; product IDs are saved in localStorage ("villeda:wishlist", a JSON array of
 *   numbers; anything malformed counts as empty). The header's wishlist badge (span.vl-count, same markup as
 *   blocks/header/render.php for counts > 0) is created at 1, updated and removed at 0.
 * - "Vista rápida": until the quick view exists (step 3) it opens the product page.
 */
( function () {
	'use strict';

	var KEY = 'villeda:wishlist';

	function readWishlist() {
		try {
			var v = JSON.parse( window.localStorage.getItem( KEY ) );
			return Array.isArray( v ) ? v.filter( function ( n ) { return typeof n === 'number' && isFinite( n ); } ) : [];
		} catch ( e ) {
			return [];
		}
	}

	function writeWishlist( ids ) {
		try {
			window.localStorage.setItem( KEY, JSON.stringify( ids ) );
		} catch ( e ) {
			/* storage unavailable: the heart still toggles for this page view */
		}
	}

	// Header badge: <a class="vl-icon-btn" aria-label="Lista de deseos[, N pieza(s)]">…<span class="vl-count">N</span></a>
	function updateBadge( n ) {
		var link = document.querySelector( '[data-vl-block="header"] .vl-header__tools a[href$="/mi-cuenta/lista-de-deseos/"]' );
		if ( ! link ) {
			return;
		}
		var base = link.getAttribute( 'aria-label' ).split( ',' )[0];
		var badge = link.querySelector( '.vl-count' );
		if ( n > 0 ) {
			if ( ! badge ) {
				badge = document.createElement( 'span' );
				badge.className = 'vl-count';
				link.appendChild( badge );
			}
			badge.textContent = String( n );
			link.setAttribute( 'aria-label', base + ', ' + n + ( n === 1 ? ' pieza' : ' piezas' ) );
		} else {
			if ( badge ) {
				badge.parentNode.removeChild( badge );
			}
			link.setAttribute( 'aria-label', base );
		}
	}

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

	function initWishlist( block ) {
		var hearts = Array.prototype.slice.call( block.querySelectorAll( '.vl-product-card__wish' ) );
		var ids = readWishlist();
		function paint() {
			hearts.forEach( function ( h ) {
				h.setAttribute( 'aria-pressed', ids.indexOf( Number( h.getAttribute( 'data-product-id' ) ) ) >= 0 ? 'true' : 'false' );
			} );
			updateBadge( ids.length );
		}
		hearts.forEach( function ( h ) {
			h.addEventListener( 'click', function () {
				var id = Number( h.getAttribute( 'data-product-id' ) );
				ids = readWishlist();
				var at = ids.indexOf( id );
				if ( at >= 0 ) {
					ids.splice( at, 1 );
				} else {
					ids.push( id );
				}
				writeWishlist( ids );
				paint();
			} );
		} );
		paint();
	}

	function initQuick( block ) {
		Array.prototype.forEach.call( block.querySelectorAll( '.vl-product-card__quick' ), function ( b ) {
			b.addEventListener( 'click', function () {
				window.location.href = b.getAttribute( 'data-href' );
			} );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="carrusel-productos"]' ), function ( block ) {
		initTabs( block );
		initWishlist( block );
		initQuick( block );
	} );
}() );
