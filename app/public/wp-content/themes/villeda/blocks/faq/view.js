/**
 * villeda/faq — vanilla, no dependencies. Initialised per [data-vl-block="faq"].
 *
 * - Topics nav: a click (or arriving with a #hash) marks that topic with aria-current="true".
 * - FAQ search (the board's field has no logic): filters the questions by their text and answer as you type, hides
 *   topics with no match and shows [data-vl-faq-empty] when nothing matches; clearing restores everything.
 * - /contacto/ (same page and block): with no hash, scrolls to the contact section.
 * - Contact form: validates the name and at least one contact (email or phone, each valid when typed; same rules and
 *   Spanish messages as villeda-core), then POSTs a lead to /wp-json/villeda/v1/leads (REST nonce in X-WP-Nonce, honeypot
 *   `website`): topic `contact`, the phone as `whatsapp`, the reason, message and phone in `answers`, the page in
 *   `source_page`. States: field errors (is-error, aria-invalid and a .vl-help message; focus goes to the first), a form
 *   alert for server errors (429, 403, network), sending (button disabled) and the confirmation, which replaces the
 *   form and takes focus. Server field errors (400) are shown on their fields (whatsapp is the Teléfono field).
 */
( function () {
	'use strict';

	var NET_ERROR = 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.';
	var FIELD_IDS = { name: 'cn', email: 'ce', whatsapp: 'ct' };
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

	function topics( root ) {
		var links = Array.prototype.slice.call( root.querySelectorAll( '.vl-faq-nav a' ) );
		function mark( hash ) {
			var hit = links.filter( function ( a ) {
				return a.getAttribute( 'href' ) === hash;
			} );
			if ( ! hit.length ) {
				return;
			}
			links.forEach( function ( a ) {
				a.setAttribute( 'aria-current', a === hit[ 0 ] ? 'true' : 'false' );
			} );
		}
		links.forEach( function ( a ) {
			a.addEventListener( 'click', function () {
				mark( a.getAttribute( 'href' ) );
			} );
		} );
		window.addEventListener( 'hashchange', function () {
			mark( window.location.hash );
		} );
		mark( window.location.hash );
	}

	function search( root ) {
		var input = root.querySelector( '[data-vl-faq-search]' );
		var empty = root.querySelector( '[data-vl-faq-empty]' );
		if ( ! input ) {
			return;
		}
		var groups = Array.prototype.slice.call( root.querySelectorAll( '[data-vl-faq-group]' ) );
		function norm( s ) {
			return s.toLowerCase().normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' );
		}
		input.addEventListener( 'input', function () {
			var q = norm( input.value.trim() );
			var any = false;
			groups.forEach( function ( g ) {
				var shown = 0;
				Array.prototype.forEach.call( g.querySelectorAll( 'details' ), function ( d ) {
					var hit = '' === q || norm( d.textContent ).indexOf( q ) !== -1;
					d.hidden = ! hit;
					shown += hit ? 1 : 0;
				} );
				g.hidden = 0 === shown;
				any = any || shown > 0;
			} );
			empty.hidden = any;
		} );
	}

	function validate( values ) {
		var errors = {};
		if ( values.name.replace( /\s+/g, ' ' ).trim().length < 2 ) {
			errors.name = 'Escribe tu nombre.';
		}
		var email = values.email.trim();
		var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test( email );
		var digits = values.phone.replace( /\D+/g, '' );
		if ( 8 === digits.length ) {
			digits = '502' + digits;
		}
		var phoneOk = /^\d{11,15}$/.test( digits );
		if ( '' !== email && ! emailOk ) {
			errors.email = 'Escribe un correo válido.';
		}
		if ( '' !== values.phone.trim() && ! phoneOk ) {
			errors.whatsapp = 'Escribe un teléfono válido (8 dígitos o con código de país).';
		}
		if ( '' === email && '' === values.phone.trim() ) {
			errors.email = 'Escribe un teléfono o un correo para que podamos responderte.';
			errors.whatsapp = errors.email;
		}
		return errors;
	}

	function contact( form ) {
		var cfg = JSON.parse( form.getAttribute( 'data-vl-config' ) );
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
				var input = f.querySelector( 'input, select, textarea' );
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

		function confirmation( name ) {
			var panel = el( 'div', { 'class': 'vl-confirm vl-booking__panel', 'data-vl-result': '' }, [
				el( 'span', { 'class': 'vl-confirm__seal', html: SEAL } ),
				el( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: cfg.confirm.title } ),
				el( 'p', { 'class': 'vl-meta', text: cfg.confirm.text } ),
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
			var values = { name: String( data.get( 'name' ) || '' ), email: String( data.get( 'email' ) || '' ), phone: String( data.get( 'phone' ) || '' ) };
			var errors = validate( values );
			var keys = [ 'name', 'email', 'whatsapp' ].filter( function ( k ) {
				return errors[ k ];
			} );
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
				topic: 'contact',
				name: values.name.trim(),
				email: values.email.trim(),
				whatsapp: values.phone.trim(),
				answers: { reason: data.get( 'reason' ) || '', message: String( data.get( 'message' ) || '' ).trim(), phone: values.phone.trim() },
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
					[ 'name', 'email', 'whatsapp' ].forEach( function ( k ) {
						if ( fields[ k ] && showFieldError( k, fields[ k ] ) && ! first ) {
							first = form.querySelector( '#' + FIELD_IDS[ k ] );
						}
					} );
					if ( first ) {
						first.focus();
					} else {
						alertBox.textContent = res.body.message || NET_ERROR;
						alertBox.hidden = false;
					}
				}, function () {
					sending = false;
					submit.disabled = false;
					alertBox.textContent = NET_ERROR;
					alertBox.hidden = false;
				} );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="faq"]' ), function ( root ) {
		topics( root );
		search( root );
		var form = root.querySelector( '#contacto form[data-vl-config]' );
		if ( form ) {
			contact( form );
		}
		var target = document.getElementById( 'contacto' );
		if ( target && /\/contacto\/?$/.test( window.location.pathname ) && ! window.location.hash ) {
			target.scrollIntoView();
		}
	} );
}() );
