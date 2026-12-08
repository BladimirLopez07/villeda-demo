/**
 * villeda/boda-y-compromiso — vanilla, no dependencies. Initialised per [data-vl-block="boda-y-compromiso"].
 *
 * The private-appointment form (#cita): validates the name and the WhatsApp number (same rules and Spanish messages as
 * villeda-core's contact validation), then POSTs a lead to /wp-json/villeda/v1/leads (REST nonce in X-WP-Nonce, honeypot
 * `website`): topic `wedding`, the store, date, interest and budget in `answers`, the page in `source_page`.
 * States: field errors (marked with is-error, aria-invalid and a .vl-help message; focus goes to the first), a form alert
 * for server errors (429 rate limit, 403 expired session, network), sending (button disabled) and the confirmation,
 * which replaces the form and takes focus. Server field errors (400) are shown on their fields.
 */
( function () {
	'use strict';

	var NET_ERROR = 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.';
	var FIELD_IDS = { name: 'bn', whatsapp: 'bw' };
	var SEAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
	var WA_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>';

	function el( tag, attrs, children ) {
		var n = document.createElement( tag );
		Object.keys( attrs || {} ).forEach( function ( k ) {
			if ( 'text' === k ) {
				n.textContent = attrs[ k ];
			} else if ( 'html' === k ) {
				n.innerHTML = attrs[ k ];
			} else {
				n.setAttribute( k, attrs[ k ] );
			}
		} );
		( children || [] ).forEach( function ( c ) {
			n.appendChild( c );
		} );
		return n;
	}

	function validate( values ) {
		var errors = {};
		if ( values.name.replace( /\s+/g, ' ' ).trim().length < 2 ) {
			errors.name = 'Escribe tu nombre.';
		}
		var digits = values.whatsapp.replace( /\D+/g, '' );
		if ( 8 === digits.length ) {
			digits = '502' + digits;
		}
		if ( ! /^\d{11,15}$/.test( digits ) ) {
			errors.whatsapp = 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).';
		}
		return errors;
	}

	function init( root ) {
		var box = root.querySelector( '[data-vl-config]' );
		var form = box && box.querySelector( 'form' );
		if ( ! form ) {
			return;
		}
		var cfg = JSON.parse( box.getAttribute( 'data-vl-config' ) );
		var alertBox = form.querySelector( '[data-vl-alert]' );
		var submit = form.querySelector( 'button[type="submit"]' );
		var sending = false;

		function clearErrors() {
			Array.prototype.forEach.call( form.querySelectorAll( '.vl-field.is-error' ), function ( f ) {
				f.classList.remove( 'is-error' );
				var help = f.querySelector( '.vl-help' );
				if ( help ) {
					help.parentNode.removeChild( help );
				}
				var input = f.querySelector( 'input, select' );
				input.removeAttribute( 'aria-invalid' );
				input.removeAttribute( 'aria-describedby' );
			} );
			alertBox.hidden = true;
			alertBox.textContent = '';
		}

		function showFieldError( key, message ) {
			var input = form.querySelector( '#' + FIELD_IDS[ key ] );
			if ( ! input ) {
				return false;
			}
			var field = input.closest( '.vl-field' );
			field.classList.add( 'is-error' );
			field.appendChild( el( 'span', { 'class': 'vl-help', id: input.id + '-err', text: message } ) );
			input.setAttribute( 'aria-invalid', 'true' );
			input.setAttribute( 'aria-describedby', input.id + '-err' );
			return true;
		}

		function showAlert( message ) {
			alertBox.textContent = message;
			alertBox.hidden = false;
		}

		function confirmation( name ) {
			var panel = el( 'div', { 'class': 'vl-confirm vl-booking__panel', 'data-vl-result': '' }, [
				el( 'span', { 'class': 'vl-confirm__seal', html: SEAL } ),
				el( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: cfg.confirm.title } ),
				el( 'p', { 'class': 'vl-meta', text: ( name ? name + ', ' : '' ) + cfg.confirm.text.charAt( 0 ).toLowerCase() + cfg.confirm.text.slice( 1 ) } ),
				el( 'a', { 'class': 'vl-btn vl-btn--whatsapp', href: cfg.wa.url, html: WA_ICON } )
			] );
			panel.querySelector( 'a' ).appendChild( document.createTextNode( cfg.wa.label ) );
			return panel;
		}

		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			if ( sending ) {
				return;
			}
			clearErrors();
			var data = new window.FormData( form );
			var values = { name: String( data.get( 'name' ) || '' ), whatsapp: String( data.get( 'whatsapp' ) || '' ) };
			var errors = validate( values );
			var keys = Object.keys( errors );
			if ( keys.length ) {
				keys.forEach( function ( k ) {
					showFieldError( k, errors[ k ] );
				} );
				form.querySelector( '#' + FIELD_IDS[ keys[ 0 ] ] ).focus();
				return;
			}
			sending = true;
			submit.disabled = true;
			var body = {
				topic: 'wedding',
				name: values.name.trim(),
				whatsapp: values.whatsapp.trim(),
				answers: { store: data.get( 'store' ) || '', date: data.get( 'date' ) || '', interest: data.get( 'interest' ) || '', budget: data.get( 'budget' ) || '' },
				source_page: cfg.source,
				website: String( data.get( 'website' ) || '' )
			};
			window.fetch( cfg.api + '/leads', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': cfg.nonce }, body: JSON.stringify( body ) } )
				.then( function ( r ) {
					return r.json().catch( function () {
						return {};
					} ).then( function ( b ) {
						return { ok: r.ok, body: b || {} };
					} );
				} )
				.then( function ( res ) {
					sending = false;
					submit.disabled = false;
					if ( res.ok ) {
						var panel = confirmation( body.name );
						form.parentNode.replaceChild( panel, form );
						panel.querySelector( 'h2' ).focus();
						return;
					}
					var fields = ( res.body.data && res.body.data.fields ) || {};
					var first = null;
					Object.keys( fields ).forEach( function ( k ) {
						if ( showFieldError( k, fields[ k ] ) && ! first ) {
							first = form.querySelector( '#' + FIELD_IDS[ k ] );
						}
					} );
					if ( first ) {
						first.focus();
					} else {
						showAlert( res.body.message || NET_ERROR );
					}
				}, function () {
					sending = false;
					submit.disabled = false;
					showAlert( NET_ERROR );
				} );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="boda-y-compromiso"]' ), init );
}() );
