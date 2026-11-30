/**
 * villeda/catalogo — vanilla, no dependencies besides assets/js/product-cards.js. Initialised per
 * [data-vl-block="catalogo"]; the page works without it (GET form, links).
 *
 * - Auto-submit: a checkbox, the sort select or a price field (on change) submits #vl-catalog-form.
 * - Drawer (mobile "Filtros (n)"): opens as a modal dialog, focus moves in and is trapped, Escape / the close button /
 *   the backdrop close it and focus returns to the button; the page does not scroll behind it. Its controls are
 *   mirrors (data-vl-mirror): changes are copied into the aside's controls and "Ver n relojes" submits.
 * - Search suggestions: from 2 characters, up to 4 products from /wp-json/villeda/v1/sugerencias (brand, name, SKU, the
 *   catalog's own search), as on the board; Escape closes them. Enter submits the search (q) with the current filters.
 * - Clean URLs: on submit, fields still at their default (empty search/price bucket, Q 0, the price ceiling, Relevancia)
 *   are left out, and the hidden price bucket gives way to the "Menos de Q5,000" chip when that chip submits.
 * - Product cards (wishlist hearts, "Vista rápida"): window.villedaProductCards.
 */
( function () {
	'use strict';

	function digits( v ) {
		var d = String( v ).replace( /[.,]\d{1,2}$/, '' ).replace( /[^0-9]/g, '' );
		return d === '' ? null : Number( d );
	}

	function initCleanUrl( form ) {
		var ceiling = Number( form.getAttribute( 'data-ceiling' ) );
		form.addEventListener( 'submit', function ( e ) {
			Array.prototype.forEach.call( form.elements, function ( el ) {
				if ( ! el.name || el === e.submitter ) {
					return;
				}
				var v = el.value;
				var isDefault = ( el.name === 'q' && v.trim() === '' ) ||
					( el.name === 'precio' && ( v === '' || ( e.submitter && e.submitter.name === 'precio' ) ) ) ||
					( el.name === 'pmin' && ! digits( v ) ) ||
					( el.name === 'pmax' && ( digits( v ) === null || digits( v ) >= ceiling ) ) ||
					( el.name === 'orden' && v === 'rel' );
				if ( isDefault ) {
					el.disabled = true;
				}
			} );
		} );
		// Back/forward cache: re-enable what the last submit disabled.
		window.addEventListener( 'pageshow', function () {
			Array.prototype.forEach.call( form.elements, function ( el ) {
				el.disabled = false;
			} );
		} );
	}

	function initAutoSubmit( form ) {
		Array.prototype.forEach.call( form.elements, function ( el ) {
			if ( el.type === 'checkbox' || el.tagName === 'SELECT' || el.name === 'pmin' || el.name === 'pmax' ) {
				el.addEventListener( 'change', function () {
					form.requestSubmit ? form.requestSubmit() : form.submit();
				} );
			}
		} );
	}

	function initDrawer( wrap, form ) {
		var openBtn = wrap.querySelector( '.vl-shop__filterbtn' );
		var drawer = wrap.querySelector( '.vl-drawer' );
		var backdrop = wrap.querySelector( '.vl-drawer-backdrop' );
		if ( ! openBtn || ! drawer ) {
			return;
		}
		function focusables() {
			return Array.prototype.filter.call( drawer.querySelectorAll( 'a[href], button, input, select, summary' ), function ( e ) {
				return ! e.disabled && e.offsetParent !== null;
			} );
		}
		function close() {
			drawer.hidden = true;
			backdrop.hidden = true;
			document.documentElement.style.overflow = '';
			openBtn.setAttribute( 'aria-expanded', 'false' );
			openBtn.focus();
		}
		function open() {
			drawer.hidden = false;
			backdrop.hidden = false;
			document.documentElement.style.overflow = 'hidden';
			openBtn.setAttribute( 'aria-expanded', 'true' );
			var f = focusables();
			if ( f.length ) {
				f[ 0 ].focus();
			}
		}
		openBtn.setAttribute( 'aria-expanded', 'false' );
		openBtn.addEventListener( 'click', open );
		backdrop.addEventListener( 'click', close );
		drawer.querySelector( '[data-vl-close]' ).addEventListener( 'click', close );
		drawer.addEventListener( 'keydown', function ( e ) {
			if ( e.key === 'Escape' ) {
				e.preventDefault();
				close();
			} else if ( e.key === 'Tab' ) {
				var f = focusables(), first = f[ 0 ], last = f[ f.length - 1 ];
				if ( e.shiftKey && document.activeElement === first ) {
					e.preventDefault();
					last.focus();
				} else if ( ! e.shiftKey && document.activeElement === last ) {
					e.preventDefault();
					first.focus();
				}
			}
		} );
		// Mirrors: copy drawer values into the aside controls (same name + value), submit on "Ver n relojes".
		Array.prototype.forEach.call( drawer.querySelectorAll( '[data-vl-mirror]' ), function ( m ) {
			var twin = m.type === 'checkbox'
				? form.ownerDocument.querySelector( '.vl-filters input[name="' + m.name + '"][value="' + m.value + '"]' )
				: form.ownerDocument.querySelector( '.vl-filters [name="' + m.name + '"]' + ( m.tagName === 'BUTTON' ? '.vl-chip' : '' ) );
			if ( ! twin ) {
				return;
			}
			if ( m.tagName === 'BUTTON' ) {
				m.addEventListener( 'click', function ( e ) {
					e.preventDefault();
					twin.click();
				} );
			} else {
				m.addEventListener( 'change', function () {
					if ( m.type === 'checkbox' ) {
						twin.checked = m.checked;
					} else {
						twin.value = m.value;
					}
				} );
			}
		} );
		drawer.querySelector( '[data-vl-apply]' ).addEventListener( 'click', function () {
			form.requestSubmit ? form.requestSubmit() : form.submit();
		} );
	}

	function initSuggest( wrap ) {
		var input = wrap.querySelector( '#q' );
		var box = wrap.querySelector( '.vl-search__suggest' );
		if ( ! input || ! box || ! window.fetch ) {
			return;
		}
		var timer = 0, seq = 0;
		function hide() {
			box.hidden = true;
			box.textContent = '';
			input.setAttribute( 'aria-expanded', 'false' );
		}
		function el( tag, cls, text ) {
			var e = document.createElement( tag );
			if ( cls ) {
				e.className = cls;
			}
			if ( text ) {
				e.textContent = text;
			}
			return e;
		}
		function show( items, q ) {
			box.textContent = '';
			box.appendChild( el( 'p', 'vl-eyebrow vl-search__group', 'Productos' ) );
			items.forEach( function ( p ) {
				var a = el( 'a', 'vl-search__item' );
				a.setAttribute( 'role', 'option' );
				a.href = p.url;
				var img = el( 'img' );
				img.alt = '';
				img.src = p.img;
				var text = el( 'span' );
				var b = el( 'span', 'vl-product-card__brand', p.brand );
				b.style.display = 'block';
				text.appendChild( b );
				text.appendChild( document.createTextNode( p.title + ' · ' ) );
				text.appendChild( el( 'span', 'vl-meta', 'Ref. ' + p.ref ) );
				var price = el( 'span', 'vl-price', 'Q ' + p.price );
				price.style.marginLeft = 'auto';
				a.appendChild( img );
				a.appendChild( text );
				a.appendChild( price );
				box.appendChild( a );
			} );
			var all = el( 'a', 'vl-search__item' );
			all.href = box.getAttribute( 'data-all' ) + ( box.getAttribute( 'data-all' ).indexOf( '?' ) >= 0 ? '&' : '?' ) + 'q=' + encodeURIComponent( q );
			all.appendChild( el( 'span', 'vl-link', 'Ver todos los resultados' ) );
			box.appendChild( all );
			box.hidden = false;
			input.setAttribute( 'aria-expanded', 'true' );
		}
		input.addEventListener( 'input', function () {
			var q = input.value.trim();
			window.clearTimeout( timer );
			if ( q.length < 2 ) {
				hide();
				return;
			}
			timer = window.setTimeout( function () {
				var mine = ++seq;
				var url = box.getAttribute( 'data-api' ) + ( box.getAttribute( 'data-api' ).indexOf( '?' ) >= 0 ? '&' : '?' ) + 'q=' + encodeURIComponent( q );
				window.fetch( url, { credentials: 'same-origin' } ).then( function ( r ) {
					return r.ok ? r.json() : [];
				} ).then( function ( items ) {
					if ( mine !== seq ) {
						return;
					}
					if ( Array.isArray( items ) && items.length ) {
						show( items.slice( 0, 4 ), q );
					} else {
						hide();
					}
				} ).catch( hide );
			}, 200 );
		} );
		input.addEventListener( 'keydown', function ( e ) {
			if ( e.key === 'Escape' && ! box.hidden ) {
				e.preventDefault();
				hide();
			}
		} );
		document.addEventListener( 'click', function ( e ) {
			if ( ! wrap.querySelector( '.vl-search' ).contains( e.target ) ) {
				hide();
			}
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="catalogo"]' ), function ( section ) {
		var wrap = section.parentNode;
		var form = document.getElementById( 'vl-catalog-form' );
		if ( ! form ) {
			return;
		}
		initCleanUrl( form );
		initAutoSubmit( form );
		initDrawer( wrap, form );
		initSuggest( wrap );
		window.villedaProductCards.init( section );
	} );
}() );
