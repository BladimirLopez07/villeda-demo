/**
 * villeda/ficha-producto — vanilla, no dependencies besides assets/js/product-cards.js. Initialised per
 * [data-vl-block="ficha-producto"].
 *
 * - Gallery: a thumb (button, Enter/Space or click) shows its view in the main image (same src, plus the board's
 *   vl-view-detail class for the zoomed detail view); aria-current and the mobile dots follow.
 * - Product cards in "Más de esta marca" / "Relacionados": window.villedaProductCards.
 * - Out of stock (Estados board, section 04): the "Avísame cuando llegue" form (form.vl-notify, one field "Correo o WhatsApp") posts a
 *   lead to /wp-json/villeda/v1/leads (REST nonce in X-WP-Nonce, honeypot `website`): topic `notify_me`, this product_id, the value
 *   as `email` (when it has an @) or `whatsapp`, no name (villeda-core allows that for this topic), the page in `source_page`.
 *   Same rules and Spanish messages as villeda-core. States: field error (is-error, aria-invalid, a .vl-help message, focus),
 *   an alert for server errors (429, 403, network), sending (button disabled) and the confirmation, which replaces the form
 *   and takes focus.
 */
( function () {
	'use strict';

	function initGallery( section ) {
		var thumbs = Array.prototype.slice.call( section.querySelectorAll( '.vl-gallery__thumb' ) );
		var main = section.querySelector( '.vl-gallery__main img' );
		var dots = Array.prototype.slice.call( section.querySelectorAll( '.vl-gallery__dots span' ) );
		if ( ! main ) {
			return;
		}
		thumbs.forEach( function ( t, i ) {
			t.addEventListener( 'click', function () {
				main.src = t.getAttribute( 'data-src' );
				main.className = t.getAttribute( 'data-cls' ) || '';
				thumbs.forEach( function ( o ) {
					o.setAttribute( 'aria-current', o === t ? 'true' : 'false' );
				} );
				dots.forEach( function ( d, k ) {
					d.classList.toggle( 'is-active', k === i );
				} );
			} );
		} );
	}

	var NET_ERROR = 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.';

	function initNotify( form ) {
		var cfg = JSON.parse( form.getAttribute( 'data-vl-config' ) );
		var input = form.querySelector( '#nt' );
		var field = input.closest( '.vl-field' );
		var alertBox = form.querySelector( '[data-vl-alert]' );
		var submit = form.querySelector( 'button[type="submit"]' );
		var sending = false;

		function clearErrors() {
			field.classList.remove( 'is-error' );
			var help = field.querySelector( '.vl-help' );
			if ( help ) {
				help.parentNode.removeChild( help );
			}
			input.removeAttribute( 'aria-invalid' );
			input.removeAttribute( 'aria-describedby' );
			alertBox.hidden = true;
			alertBox.textContent = '';
		}

		function fieldError( message ) {
			var help = document.createElement( 'span' );
			help.className = 'vl-help';
			help.id = 'nt-err';
			help.textContent = message;
			field.classList.add( 'is-error' );
			field.appendChild( help );
			input.setAttribute( 'aria-invalid', 'true' );
			input.setAttribute( 'aria-describedby', 'nt-err' );
			input.focus();
		}

		function failed( message ) {
			sending = false;
			submit.disabled = false;
			alertBox.textContent = message;
			alertBox.hidden = false;
		}

		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			if ( sending ) {
				return;
			}
			clearErrors();
			var value = input.value.trim();
			var body = { topic: 'notify_me', product_id: cfg.product, answers: { product: cfg.name, sku: cfg.sku }, source_page: cfg.source, website: String( new window.FormData( form ).get( 'website' ) || '' ) };
			if ( '' === value ) {
				fieldError( 'Escribe tu correo o WhatsApp para avisarte.' );
				return;
			}
			if ( value.indexOf( '@' ) > -1 ) {
				if ( ! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test( value ) ) {
					fieldError( 'Escribe un correo válido.' );
					return;
				}
				body.email = value;
			} else {
				var digits = value.replace( /\D/g, '' );
				if ( 8 === digits.length ) {
					digits = '502' + digits;
				}
				if ( ! /^\d{11,15}$/.test( digits ) || /[^\d\s+()-]/.test( value ) ) {
					fieldError( 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).' );
					return;
				}
				body.whatsapp = value;
			}
			sending = true;
			submit.disabled = true;
			window.fetch( cfg.api + '/leads', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': cfg.nonce }, body: JSON.stringify( body ) } )
				.then( function ( r ) {
					return r.json().catch( function () {
						return {};
					} ).then( function ( b ) {
						return { ok: r.ok, body: b || {} };
					} );
				} )
				.then( function ( res ) {
					if ( res.ok ) {
						var done = document.createElement( 'div' );
						done.className = 'vl-notify';
						done.setAttribute( 'role', 'status' );
						done.tabIndex = -1;
						var h = document.createElement( 'h3' );
						h.className = 'vl-h3';
						h.textContent = cfg.done.title;
						var p = document.createElement( 'p' );
						p.className = 'vl-meta';
						p.textContent = cfg.done.text;
						done.appendChild( h );
						done.appendChild( p );
						form.parentNode.replaceChild( done, form );
						done.focus();
						return;
					}
					var fields = ( res.body.data && res.body.data.fields ) || {};
					var msg = fields.email || fields.whatsapp;
					if ( msg ) {
						sending = false;
						submit.disabled = false;
						fieldError( msg );
					} else {
						failed( fields.product_id || res.body.message || NET_ERROR );
					}
				}, function () {
					failed( NET_ERROR );
				} );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="ficha-producto"]' ), function ( section ) {
		initGallery( section );
		Array.prototype.forEach.call( section.querySelectorAll( 'form.vl-notify[data-vl-config]' ), initNotify );
		window.villedaProductCards.init( section.parentNode );
	} );
}() );
