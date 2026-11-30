/**
 * villeda/agendar-cita — vanilla, no dependencies. Initialised per [data-vl-block="agendar-cita"] [data-vl-app]; the
 * configuration (stores from the villeda-core API, today's date, REST nonce, URL prefill, manage data) is printed by
 * render.php in data-vl-config. Markup, classes and copy follow design/Agendar.dc.html.
 *
 * Booking: Tienda > Fecha > Hora > Producto (opcional) > Datos > Confirmación. Every step change is announced in a polite
 * live region and moves focus to the new heading; "Atrás" keeps the choices. Choices are buttons with aria-pressed.
 *   - Dates: today + the store's booking window; a day is enabled only when /slots returns a free time.
 *   - Times: all of the day's times from the store hours; the ones /slots does not return are disabled (struck).
 *   - Producto (required for every interest): the interest cards sit in this same step, above the field. Relojes, Joyería and
 *     Boda y compromiso: a combobox over /products/search (products of that type available at the chosen store; pick one or
 *     keep the typed text as the reference). Servicio: a plain "Modelo de tu reloj o pieza" text field. Blank = inline error.
 *     POST /appointments with the REST nonce and an empty honeypot.
 *   - Source: ?producto= product_page, ?motivo=boda boda_page, ?origen= overrides, else booking_form; utm_* pass through.
 * Manage links (?cita=&token=&accion=): the summary, cancel with a confirmation, or reschedule re-using the date and
 * time steps (POST /appointments/{id}/cancel|reschedule with the token).
 */
( function () {
	'use strict';

	var MONTHS = [ 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre' ];
	var DAYS = [ 'domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado' ];
	var WEEKDAY_KEYS = [ 'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat' ];
	var LABELS = [ 'Tienda', 'Fecha', 'Hora', 'Producto', 'Datos', 'Confirmación' ];
	var INTERESTS = [
		[ 'watches', 'Relojes', 'Pruébate los modelos que elegiste' ],
		[ 'jewelry', 'Joyería', 'Oro, plata y diamantes' ],
		[ 'wedding', 'Boda y compromiso', 'Cita privada con un asesor' ],
		[ 'service', 'Servicio', 'Ajuste, batería, mantenimiento' ]
	];
	var WA = 'https://wa.me/50253444405?text=';
	var ICON = {
		back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M19 12H5m5-5-5 5 5 5"/></svg>',
		next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>',
		seal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
		wa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>'
	};

	// ---- Helpers ----------------------------------------------------------------------------------------------------
	/** Element builder: attrs (true = bare attribute, false/null skipped, on* = listener), children (nodes or text). */
	function h( tag, attrs, kids ) {
		var e = document.createElement( tag );
		Object.keys( attrs || {} ).forEach( function ( k ) {
			var v = attrs[ k ];
			if ( v === false || v === null || v === undefined ) {
				return;
			}
			if ( k.indexOf( 'on' ) === 0 ) {
				e.addEventListener( k.slice( 2 ), v );
			} else if ( k === 'text' ) {
				e.textContent = v;
			} else if ( k === 'html' ) {
				e.innerHTML = v; // static SVG constants only.
			} else {
				e.setAttribute( k, v === true ? '' : v );
			}
		} );
		( kids || [] ).forEach( function ( c ) {
			if ( c !== null && c !== undefined && c !== false ) {
				e.appendChild( typeof c === 'string' ? document.createTextNode( c ) : c );
			}
		} );
		return e;
	}
	function pd( s ) {
		var p = String( s ).split( '-' );
		return new Date( +p[ 0 ], +p[ 1 ] - 1, +p[ 2 ] );
	}
	function iso( d ) {
		function z( n ) {
			return ( n < 10 ? '0' : '' ) + n;
		}
		return d.getFullYear() + '-' + z( d.getMonth() + 1 ) + '-' + z( d.getDate() );
	}
	function addDays( s, n ) {
		var d = pd( s );
		d.setDate( d.getDate() + n );
		return iso( d );
	}
	function longDate( s ) {
		if ( ! s ) {
			return '—';
		}
		var d = pd( s );
		return DAYS[ d.getDay() ] + ' ' + d.getDate() + ' de ' + MONTHS[ d.getMonth() ];
	}
	function cap( s ) {
		return s.charAt( 0 ).toUpperCase() + s.slice( 1 );
	}
	function toMin( t ) {
		var p = t.split( ':' );
		return +p[ 0 ] * 60 + +p[ 1 ];
	}
	function fromMin( m ) {
		function z( n ) {
			return ( n < 10 ? '0' : '' ) + n;
		}
		return z( Math.floor( m / 60 ) ) + ':' + z( m % 60 );
	}
	function interestName( v ) {
		for ( var i = 0; i < INTERESTS.length; i++ ) {
			if ( INTERESTS[ i ][ 0 ] === v ) {
				return INTERESTS[ i ][ 1 ];
			}
		}
		return '—';
	}

	/** Text kept as the reference when a product is picked: brand and SKU for watches, the name for pieces without brand. */
	function refText( p ) {
		return p.brand ? p.brand + ' ' + p.ref : p.title + ' ' + p.ref;
	}
	var REF_REQUIRED = 'Dinos qué producto o referencia te interesa.';

	function init( root ) {
		var cfg;
		try {
			cfg = JSON.parse( root.getAttribute( 'data-vl-config' ) );
		} catch ( e ) {
			return;
		}
		root.hidden = false;

		var manage = cfg.manage;
		var stores = cfg.stores || [];
		var FIRST = manage ? 1 : 0; // Reschedule re-uses the date (1) and time (2) steps.
		var pre = cfg.prefill || {};
		var st = {
			step: FIRST,
			store: null,
			date: '',
			time: '',
			interest: 'watches',
			product: pre.product || null,
			ref: '',
			refNote: '',
			checked: '',
			name: '',
			wa: '',
			email: '',
			notes: '',
			website: '',
			errors: {},
			alert: '',
			busy: false,
			done: null,
			result: null,
			avail: {}, // date -> free times, for the current store
			loading: false,
			free: null // free times of the chosen date (fresh from /slots)
		};
		var availSeq = 0;
		var left = h( 'div' );
		var aside = h( 'aside', { 'class': 'vl-booking__summary', 'aria-label': 'Resumen de la cita' } );
		var live = h( 'div', { 'class': 'vl-sr', 'data-vl-live': '', 'role': 'status', 'aria-live': 'polite' } );
		var sumEls = {};

		function storeBySlug( slug ) {
			for ( var i = 0; i < stores.length; i++ ) {
				if ( stores[ i ].slug === slug || String( stores[ i ].id ) === String( slug ) ) {
					return stores[ i ];
				}
			}
			return null;
		}
		function announce( msg ) {
			live.textContent = msg;
		}

		// ---- Prefill from the URL ---------------------------------------------------------------------------------
		if ( manage ) {
			st.store = storeBySlug( manage.appt.store && manage.appt.store.id );
		} else {
			if ( pre.store ) {
				st.store = storeBySlug( pre.store );
			}
			if ( pre.motivo === 'boda' ) {
				st.interest = 'wedding';
			}
			if ( st.product ) {
				st.interest = st.product.interest || 'watches';
				st.ref = refText( st.product );
			}
		}
		function source() {
			if ( pre.origen && /^[a-z_]{2,20}$/.test( pre.origen ) ) {
				return pre.origen;
			}
			if ( pre.product ) {
				return 'product_page';
			}
			return pre.motivo === 'boda' ? 'boda_page' : 'booking_form';
		}

		// ---- API ------------------------------------------------------------------------------------------------------
		function api( path, opts ) {
			opts = opts || {};
			var init2 = { credentials: 'same-origin', method: opts.method || 'GET', headers: { 'X-WP-Nonce': cfg.nonce } };
			if ( opts.body ) {
				init2.headers[ 'Content-Type' ] = 'application/json';
				init2.body = JSON.stringify( opts.body );
			}
			return window.fetch( cfg.api + path, init2 ).then( function ( r ) {
				return r.json().catch( function () {
					return {};
				} ).then( function ( body ) {
					return { ok: r.ok, status: r.status, body: body || {} };
				} );
			} );
		}
		var NET_ERROR = 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.';

		function loadAvailability() {
			var mine = ++availSeq;
			var store = st.store;
			st.avail = {};
			st.loading = true;
			var dates = [];
			for ( var i = 0; i <= ( store.window || 30 ); i++ ) {
				dates.push( addDays( cfg.today, i ) );
			}
			var queue = dates.slice();
			var running = 0;
			function pump() {
				if ( mine !== availSeq ) {
					return;
				}
				while ( running < 6 && queue.length ) {
					( function ( d ) {
						running++;
						api( '/slots?store=' + store.id + '&date=' + d ).then( function ( res ) {
							return res.ok ? ( res.body.slots || [] ) : [];
						}, function () {
							return [];
						} ).then( function ( free ) {
							running--;
							if ( mine !== availSeq ) {
								return;
							}
							st.avail[ d ] = free;
							paintCalendar();
							if ( ! queue.length && ! running ) {
								st.loading = false;
								paintCalendar();
							} else {
								pump();
							}
						} );
					}( queue.shift() ) );
				}
			}
			pump();
		}
		function loadSlots() {
			var store = st.store;
			var date = st.date;
			st.free = null;
			return api( '/slots?store=' + store.id + '&date=' + date ).then( function ( res ) {
				if ( store !== st.store || date !== st.date ) {
					return;
				}
				st.free = res.ok ? ( res.body.slots || [] ) : [];
				st.avail[ date ] = st.free;
				if ( st.time && st.free.indexOf( st.time ) < 0 ) {
					st.time = '';
				}
				paintSlots();
				syncPressed();
			}, function () {
				st.free = [];
				paintSlots();
				setAlert( NET_ERROR );
			} );
		}

		// ---- Alert and sync ---------------------------------------------------------------------------------------
		function setAlert( msg ) {
			st.alert = msg || '';
			var old = left.querySelector( '[data-vl-alert]' );
			if ( old ) {
				old.parentNode.removeChild( old );
			}
			if ( st.alert ) {
				var a = h( 'p', { 'class': 'vl-booking__alert', 'role': 'alert', 'data-vl-alert': '', text: st.alert } );
				var nav = left.querySelector( '.vl-booking__nav' );
				left.insertBefore( a, nav );
			}
		}
		function syncPressed() {
			Array.prototype.forEach.call( left.querySelectorAll( '[data-store]' ), function ( b ) {
				b.setAttribute( 'aria-pressed', st.store && b.getAttribute( 'data-store' ) === st.store.slug ? 'true' : 'false' );
			} );
			Array.prototype.forEach.call( left.querySelectorAll( '[data-date]' ), function ( b ) {
				b.setAttribute( 'aria-pressed', b.getAttribute( 'data-date' ) === st.date ? 'true' : 'false' );
			} );
			Array.prototype.forEach.call( left.querySelectorAll( '[data-time]' ), function ( b ) {
				b.setAttribute( 'aria-pressed', b.getAttribute( 'data-time' ) === st.time ? 'true' : 'false' );
			} );
			Array.prototype.forEach.call( left.querySelectorAll( '[data-interest]' ), function ( b ) {
				b.setAttribute( 'aria-pressed', b.getAttribute( 'data-interest' ) === st.interest ? 'true' : 'false' );
			} );
			paintSummary();
		}
		function paintSummary() {
			var cur = manage ? manage.appt : null;
			sumEls.store.textContent = st.store ? st.store.name : '—';
			sumEls.date.textContent = st.date ? longDate( st.date ) : ( cur && ! st.result ? longDate( cur.date ) : '—' );
			sumEls.time.textContent = st.time || ( cur && ! st.date ? cur.time : '—' );
			if ( sumEls.interest ) {
				sumEls.interest.textContent = interestName( st.interest );
			}
			if ( sumEls.watch ) {
				sumEls.watch.parentNode.hidden = ! st.ref.trim();
				sumEls.watch.textContent = st.ref.trim();
			}
		}

		// ---- Panels -----------------------------------------------------------------------------------------------
		function panelStore() {
			var cards = stores.map( function ( s ) {
				return h( 'button', {
					'class': 'vl-radio-card', type: 'button', 'data-store': s.slug, 'aria-pressed': 'false',
					onclick: function () {
						if ( ! st.store || st.store.slug !== s.slug ) {
							st.date = '';
							st.time = '';
							st.avail = {};
							availSeq++;
						}
						st.store = s;
						setAlert( '' );
						syncPressed();
					}
				}, [ h( 'b', { text: s.name } ), h( 'small', { text: s.address } ) ] );
			} );
			return h( 'div', { 'class': 'vl-booking__panel' }, [ h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: '¿En qué tienda te esperamos?' } ), h( 'div', { 'class': 'vl-radio-cards' }, cards ) ] );
		}

		function panelDate() {
			var days = [];
			var n = ( st.store.window || 30 );
			for ( var i = 0; i <= n; i++ ) {
				days.push( addDays( cfg.today, i ) );
			}
			var first = pd( days[ 0 ] );
			var last = pd( days[ days.length - 1 ] );
			var label = cap( MONTHS[ first.getMonth() ] ) + ( first.getFullYear() !== last.getFullYear() ? ' ' + first.getFullYear() : '' );
			if ( first.getMonth() !== last.getMonth() || first.getFullYear() !== last.getFullYear() ) {
				label += ' – ' + cap( MONTHS[ last.getMonth() ] ) + ' ' + last.getFullYear();
			} else {
				label += ' ' + first.getFullYear();
			}
			var kids = [ 'L', 'M', 'M', 'J', 'V', 'S', 'D' ].map( function ( d ) {
				return h( 'span', { 'class': 'vl-calendar__dow', 'aria-hidden': 'true', text: d } );
			} );
			for ( var b = ( first.getDay() + 6 ) % 7; b > 0; b-- ) {
				kids.push( h( 'span', { 'aria-hidden': 'true' } ) );
			}
			days.forEach( function ( d ) {
				var date = pd( d );
				kids.push( h( 'button', {
					type: 'button', disabled: true, 'data-date': d, 'aria-pressed': 'false',
					'aria-label': DAYS[ date.getDay() ] + ' ' + date.getDate() + ' de ' + MONTHS[ date.getMonth() ],
					onclick: function () {
						st.date = d;
						st.time = '';
						st.free = null;
						setAlert( '' );
						syncPressed();
					}
				}, [ String( date.getDate() ), date.getDate() === 1 ? h( 'small', { text: MONTHS[ date.getMonth() ].slice( 0, 3 ) } ) : null ] ) );
			} );
			var cal = h( 'div', { 'class': 'vl-calendar', role: 'group', 'aria-label': label, 'aria-busy': 'true' }, kids );
			return h( 'div', { 'class': 'vl-booking__panel' }, [
				h( 'div', { 'class': 'vl-between' }, [ h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: manage ? 'Elige el nuevo día' : 'Elige el día' } ), h( 'span', { 'class': 'vl-eyebrow', text: label } ) ] ),
				cal
			] );
		}
		function paintCalendar() {
			var cal = left.querySelector( '.vl-calendar' );
			if ( ! cal ) {
				return;
			}
			Array.prototype.forEach.call( cal.querySelectorAll( '[data-date]' ), function ( b ) {
				var free = st.avail[ b.getAttribute( 'data-date' ) ];
				b.disabled = ! ( free && free.length );
			} );
			cal.setAttribute( 'aria-busy', st.loading ? 'true' : 'false' );
		}

		function timesFor( date, free ) {
			var out = {};
			( free || [] ).forEach( function ( t ) {
				out[ t ] = true;
			} );
			var hours = st.store.hours && st.store.hours[ WEEKDAY_KEYS[ pd( date ).getDay() ] ];
			var len = st.store.slot_length || 30;
			if ( hours && hours.open && hours.close ) {
				for ( var m = toMin( hours.open ); m + len <= toMin( hours.close ); m += len ) {
					out[ fromMin( m ) ] = true;
				}
			}
			return Object.keys( out ).sort();
		}
		function panelTime() {
			return h( 'div', { 'class': 'vl-booking__panel' }, [
				h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: manage ? 'Elige la nueva hora' : 'Elige la hora' } ),
				h( 'div', { 'class': 'vl-slots', 'aria-busy': 'true', role: 'group', 'aria-label': 'Horarios del ' + longDate( st.date ) } ),
				h( 'p', { 'class': 'vl-meta', text: 'Las citas duran unos 30 minutos. Horarios tachados ya están reservados.' } )
			] );
		}
		function paintSlots() {
			var box = left.querySelector( '.vl-slots' );
			if ( ! box || st.free === null ) {
				return;
			}
			box.textContent = '';
			timesFor( st.date, st.free ).forEach( function ( t ) {
				box.appendChild( h( 'button', {
					type: 'button', 'data-time': t, 'aria-pressed': st.time === t ? 'true' : 'false', disabled: st.free.indexOf( t ) < 0, text: t,
					onclick: function () {
						st.time = t;
						setAlert( '' );
						syncPressed();
					}
				} ) );
			} );
			if ( ! st.free.length ) {
				box.appendChild( h( 'p', { 'class': 'vl-meta', text: 'Ese día ya no tiene horarios libres. Elige otro día.' } ) );
			}
			box.setAttribute( 'aria-busy', 'false' );
		}

		function productCard() {
			var p = st.product;
			return h( 'div', { 'class': 'vl-booking__product', 'data-vl-product': '' }, [
				p.img ? h( 'img', { src: p.img, alt: '', width: '56', height: '56' } ) : null,
				h( 'span', {}, [ p.brand ? h( 'span', { 'class': 'vl-product-card__brand', style: 'display: block', text: p.brand } ) : null, p.title + ' · ', h( 'span', { 'class': 'vl-meta', text: 'Ref. ' + p.ref } ) ] ),
				h( 'button', {
					'class': 'vl-link', type: 'button', text: 'Quitar',
					onclick: function () {
						st.product = null;
						st.ref = '';
						var input = left.querySelector( '#ref' );
						input.value = '';
						paintProduct();
						paintSummary();
						input.focus();
					}
				} )
			] );
		}
		function paintProduct() {
			var slot = left.querySelector( '[data-vl-product-slot]' );
			if ( slot ) {
				slot.textContent = '';
				if ( st.product ) {
					slot.appendChild( productCard() );
				}
			}
		}
		function setRefError( msg ) {
			st.errors.ref = msg;
			paintRefField();
			var input = left.querySelector( '#ref' );
			if ( input ) {
				input.focus();
			}
		}
		/** (Re)draws the reference field for the current interest: combobox, or plain text for Servicio. */
		function paintRefField() {
			var slot = left.querySelector( '[data-vl-ref-slot]' );
			if ( ! slot ) {
				return;
			}
			var service = st.interest === 'service';
			var err = st.errors.ref;
			var input = h( 'input', { id: 'ref', 'class': 'vl-input', type: 'text', value: st.ref, autocomplete: 'off', maxlength: '200', required: true, 'aria-required': 'true' } );
			var help = service ? 'Te confirmaremos por WhatsApp si el servicio está disponible en esa tienda.' : 'Busca un producto disponible en ' + ( st.store ? st.store.name : 'la tienda' ) + ' o escribe la referencia. Viene precargado cuando reservas desde una ficha de producto.';
			var describedBy = [ 'vl-ref-help' ];
			if ( err ) {
				input.setAttribute( 'aria-invalid', 'true' );
				describedBy.push( 'vl-ref-err' );
			}
			input.setAttribute( 'aria-describedby', describedBy.join( ' ' ) );
			var kids = [ input ];
			if ( st.refNote && ! service ) {
				describedBy.push( 'vl-ref-note' );
				input.setAttribute( 'aria-describedby', describedBy.join( ' ' ) );
			}
			if ( ! service ) {
				input.setAttribute( 'role', 'combobox' );
				input.setAttribute( 'aria-expanded', 'false' );
				input.setAttribute( 'aria-controls', 'vl-ref-suggest' );
				input.setAttribute( 'aria-autocomplete', 'list' );
				var box = h( 'div', { 'class': 'vl-search__suggest', id: 'vl-ref-suggest', role: 'listbox', 'aria-label': 'Productos disponibles', hidden: true } );
				kids.push( box );
				suggest( input, box );
			} else {
				input.addEventListener( 'input', onRefTyped( input ) );
			}
			slot.textContent = '';
			slot.className = 'vl-field' + ( err ? ' is-error' : '' );
			slot.appendChild( h( 'label', { 'class': 'vl-label', 'for': 'ref', text: service ? 'Modelo de tu reloj o pieza' : 'Referencia o producto específico' } ) );
			slot.appendChild( service ? input : h( 'div', { 'class': 'vl-search' }, kids ) );
			slot.appendChild( h( 'span', { 'class': 'vl-help', id: 'vl-ref-help', text: help } ) );
			if ( st.refNote && ! service ) {
				slot.appendChild( h( 'span', { 'class': 'vl-help', id: 'vl-ref-note', 'data-vl-ref-note': '', role: 'status', text: st.refNote } ) );
			}
			if ( err ) {
				slot.appendChild( h( 'span', { 'class': 'vl-help', id: 'vl-ref-err', text: err } ) );
			}
			paintProduct();
		}
		function onRefTyped( input ) {
			return function () {
				st.ref = input.value;
				if ( st.errors.ref ) {
					st.errors.ref = '';
					var err = left.querySelector( '#vl-ref-err' );
					if ( err ) {
						err.parentNode.removeChild( err );
					}
					input.removeAttribute( 'aria-invalid' );
					input.setAttribute( 'aria-describedby', 'vl-ref-help' );
					input.parentNode.closest( '.vl-field' ).classList.remove( 'is-error' );
				}
				if ( st.product && input.value !== refText( st.product ) ) {
					st.product = null;
					paintProduct();
				}
				paintSummary();
			};
		}
		/** A picked product must be available at the chosen store: if not, drop it, keep the typed text and say so. */
		function recheckProduct() {
			var p = st.product;
			var store = st.store;
			if ( ! p || ! store || st.checked === p.id + '@' + store.slug ) {
				return;
			}
			st.checked = p.id + '@' + store.slug;
			var url = cfg.productsApi + '?store=' + encodeURIComponent( store.slug ) + '&interest=' + encodeURIComponent( st.interest ) + '&q=' + encodeURIComponent( p.ref );
			window.fetch( url, { credentials: 'same-origin' } ).then( function ( r ) {
				return r.ok ? r.json() : null;
			} ).then( function ( items ) {
				if ( ! Array.isArray( items ) || st.product !== p || st.store !== store ) {
					return; // Offline or a stale answer: the server checks again on submit.
				}
				var there = items.some( function ( i ) {
					return i.id === p.id;
				} );
				if ( ! there ) {
					st.product = null;
					st.refNote = 'Esa pieza no está en ' + store.name + '; elige otra o escribe la referencia.';
					if ( st.step === 3 ) {
						paintRefField();
						paintSummary();
					}
				}
			} ).catch( function () {} );
		}
		function panelWatch() {
			var cards = INTERESTS.map( function ( i ) {
				return h( 'button', {
					'class': 'vl-radio-card', type: 'button', 'data-interest': i[ 0 ], 'aria-pressed': 'false',
					onclick: function () {
						if ( st.interest === i[ 0 ] ) {
							return;
						}
						st.interest = i[ 0 ];
						if ( st.product ) { // A picked product belongs to the other interest's catalog.
							st.product = null;
							st.ref = '';
						}
						st.errors.ref = '';
						st.refNote = '';
						paintRefField();
						syncPressed();
					}
				}, [ h( 'b', { text: i[ 1 ] } ), h( 'small', { text: i[ 2 ] } ) ] );
			} );
			var panel = h( 'div', { 'class': 'vl-booking__panel' }, [
				h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: '¿Qué te gustaría ver?' } ),
				h( 'div', { 'class': 'vl-radio-cards' }, cards ),
				h( 'div', { 'data-vl-ref-slot': '' } ),
				h( 'div', { 'data-vl-product-slot': '' } )
			] );
			return panel;
		}
		function suggest( input, box ) {
			var timer = 0;
			var seq = 0;
			var typed = onRefTyped( input );
			function hide() {
				box.hidden = true;
				box.textContent = '';
				input.setAttribute( 'aria-expanded', 'false' );
			}
			function choose( p ) {
				st.product = { id: p.id, brand: p.brand, title: p.name, ref: p.sku, img: p.image, interest: st.interest };
				st.refNote = '';
				st.checked = p.id + '@' + st.store.slug;
				var note = left.querySelector( '#vl-ref-note' );
				if ( note ) {
					note.parentNode.removeChild( note );
				}
				st.ref = refText( st.product );
				st.errors.ref = '';
				input.value = st.ref;
				hide();
				var f = input.closest( '.vl-field' );
				if ( f ) {
					f.classList.remove( 'is-error' );
					var e = f.querySelector( '#vl-ref-err' );
					if ( e ) {
						e.parentNode.removeChild( e );
					}
				}
				input.removeAttribute( 'aria-invalid' );
				paintProduct();
				paintSummary();
			}
			function show( items ) {
				box.textContent = '';
				items.forEach( function ( p ) {
					box.appendChild( h( 'button', { 'class': 'vl-search__item', type: 'button', role: 'option', onclick: function () {
						choose( p );
					} }, [
						p.image ? h( 'img', { alt: '', src: p.image } ) : null,
						h( 'span', {}, [ p.brand ? h( 'span', { 'class': 'vl-product-card__brand', style: 'display: block', text: p.brand } ) : null, p.name + ' · ', h( 'span', { 'class': 'vl-meta', text: 'Ref. ' + p.sku } ) ] ),
						h( 'span', { 'class': 'vl-meta', style: 'margin-left: auto', text: p.availability } )
					] ) );
				} );
				box.hidden = false;
				input.setAttribute( 'aria-expanded', 'true' );
			}
			function search() {
				var q = input.value.trim();
				window.clearTimeout( timer );
				if ( ! st.store ) {
					hide();
					return;
				}
				timer = window.setTimeout( function () {
					var mine = ++seq;
					var url = cfg.productsApi + '?store=' + encodeURIComponent( st.store.slug ) + '&interest=' + encodeURIComponent( st.interest ) + '&q=' + encodeURIComponent( q );
					window.fetch( url, { credentials: 'same-origin' } ).then( function ( r ) {
						return r.ok ? r.json() : [];
					} ).then( function ( items ) {
						if ( mine !== seq || document.activeElement !== input && box.hidden ) {
							return;
						}
						if ( Array.isArray( items ) && items.length ) {
							show( items.slice( 0, 8 ) );
						} else {
							hide();
						}
					} ).catch( hide );
				}, 200 );
			}
			input.addEventListener( 'input', function () {
				typed();
				search();
			} );
			input.addEventListener( 'focus', function () {
				if ( ! st.product && ! input.value.trim() ) {
					search();
				}
			} );
			function items() {
				return Array.prototype.slice.call( box.querySelectorAll( '.vl-search__item' ) );
			}
			input.addEventListener( 'keydown', function ( e ) {
				if ( e.key === 'Escape' && ! box.hidden ) {
					e.preventDefault();
					e.stopPropagation();
					hide();
				} else if ( e.key === 'ArrowDown' && ! box.hidden && items().length ) {
					e.preventDefault();
					items()[ 0 ].focus();
				}
			} );
			box.addEventListener( 'keydown', function ( e ) {
				var list = items();
				var i = list.indexOf( document.activeElement );
				if ( e.key === 'ArrowDown' ) {
					e.preventDefault();
					list[ Math.min( list.length - 1, i + 1 ) ].focus();
				} else if ( e.key === 'ArrowUp' ) {
					e.preventDefault();
					( i > 0 ? list[ i - 1 ] : input ).focus();
				} else if ( e.key === 'Escape' ) {
					e.preventDefault();
					hide();
					input.focus();
				}
			} );
			document.addEventListener( 'click', function ( e ) {
				if ( ! box.hidden && ! box.contains( e.target ) && e.target !== input ) {
					hide();
				}
			} );
		}

		function field( id, label, errKey, control, full ) {
			var err = st.errors[ errKey ];
			if ( err ) {
				control.setAttribute( 'aria-invalid', 'true' );
				control.setAttribute( 'aria-describedby', id + '-err' );
			}
			return h( 'div', { 'class': 'vl-field' + ( full ? ' is-full' : '' ) + ( err ? ' is-error' : '' ) }, [
				h( 'label', { 'class': 'vl-label', 'for': id, text: label } ),
				control,
				err ? h( 'span', { 'class': 'vl-help', id: id + '-err', text: err } ) : null
			] );
		}
		function bind( input, key ) {
			input.addEventListener( 'input', function () {
				st[ key ] = input.value;
			} );
			return input;
		}
		function panelDetails() {
			var name = bind( h( 'input', { id: 'fn', 'class': 'vl-input', autocomplete: 'name', value: st.name } ), 'name' );
			var wa = bind( h( 'input', { id: 'fw', 'class': 'vl-input', type: 'tel', placeholder: '5555-5555', autocomplete: 'tel', value: st.wa } ), 'wa' );
			var email = bind( h( 'input', { id: 'fe', 'class': 'vl-input', type: 'email', autocomplete: 'email', value: st.email } ), 'email' );
			var notes = h( 'textarea', { id: 'fm', 'class': 'vl-input vl-textarea', placeholder: 'Ej. talla de muñeca, si es un regalo, presupuesto…' } );
			notes.value = st.notes;
			bind( notes, 'notes' );
			var spam = h( 'input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', value: '' } );
			spam.addEventListener( 'input', function () {
				st.website = spam.value;
			} );
			return h( 'div', { 'class': 'vl-booking__panel' }, [
				h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: 'Tus datos' } ),
				h( 'div', { 'class': 'vl-form-grid' }, [
					field( 'fn', 'Nombre completo', 'name', name ),
					field( 'fw', 'WhatsApp', 'whatsapp', wa ),
					field( 'fe', 'Correo electrónico', 'email', email, true ),
					field( 'fm', '¿Algo que debamos saber?', 'notes', notes, true ),
					h( 'label', { 'class': 'vl-check is-full' }, [ h( 'input', { type: 'checkbox', checked: true } ), 'Recibir confirmación y recordatorio por WhatsApp' ] ),
					h( 'div', { 'class': 'vl-sr', 'aria-hidden': 'true' }, [ h( 'label', {}, [ 'No llenes este campo', spam ] ) ] )
				] )
			] );
		}

		function actionLinks( url, text, secondary ) {
			return h( 'a', { 'class': 'vl-btn' + ( secondary ? ' vl-btn--secondary' : '' ), href: url, target: '_blank', rel: 'noopener', text: text } );
		}
		function panelConfirmation() {
			var d = st.done;
			var line = d.store.name + ' · ' + longDate( d.date ) + ' a las ' + d.time;
			var m = d.manage || {};
			return h( 'div', { 'class': 'vl-confirm vl-booking__panel' }, [
				h( 'span', { 'class': 'vl-confirm__seal', html: ICON.seal } ),
				h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: cfg.confirm.title } ),
				h( 'p', { 'class': 'vl-lead', style: 'text-align: center', text: line } ),
				h( 'p', { 'class': 'vl-meta', text: d.store.address } ),
				h( 'p', { 'class': 'vl-meta', text: cfg.confirm.text } ),
				h( 'div', { 'class': 'vl-row', style: 'justify-content: center' }, [
					actionLinks( d.store.waze, 'Cómo llegar con Waze', true ),
					h( 'a', { 'class': 'vl-btn vl-btn--whatsapp', href: m.whatsapp_url || WA, target: '_blank', rel: 'noopener' }, [ h( 'span', { html: ICON.wa, 'aria-hidden': 'true', style: 'display: contents' } ), 'Escribir por WhatsApp' ] ),
					h( 'a', { 'class': 'vl-btn', href: cfg.accountUrl, text: 'Ver mis citas' } )
				] ),
				h( 'p', { 'class': 'vl-meta' }, [
					m.reschedule_url ? h( 'a', { 'class': 'vl-link', href: m.reschedule_url, text: 'Reprogramar mi cita' } ) : null,
					m.reschedule_url ? ' · ' : null,
					m.cancel_url ? h( 'a', { 'class': 'vl-link', href: m.cancel_url, text: 'Cancelar mi cita' } ) : null
				] )
			] );
		}

		// ---- Manage panels ------------------------------------------------------------------------------------------
		function apptSummary( a ) {
			return h( 'dl', { 'class': 'vl-booking__facts' }, [
				h( 'div', {}, [ h( 'dt', { text: 'Tienda' } ), h( 'dd', { text: a.store ? a.store.name : '—' } ) ] ),
				h( 'div', {}, [ h( 'dt', { text: 'Dirección' } ), h( 'dd', { text: a.store ? a.store.address : '—' } ) ] ),
				h( 'div', {}, [ h( 'dt', { text: 'Fecha' } ), h( 'dd', { text: longDate( a.date ) } ) ] ),
				h( 'div', {}, [ h( 'dt', { text: 'Hora' } ), h( 'dd', { text: a.time } ) ] )
			] );
		}
		var STATUS = { pending: 'Pendiente', confirmed: 'Confirmada', rescheduled: 'Reprogramada', cancelled: 'Cancelada', arrived: 'Llegó', purchased: 'Compró', 'no-show': 'No se presentó' };
		function manageCard() {
			var a = manage.appt;
			var action = manage.action;
			var kids = [];
			if ( ! manage.modifiable ) {
				kids.push( h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: 'Esta cita ya no se puede modificar' } ) );
				kids.push( apptSummary( a ) );
				kids.push( h( 'p', { 'class': 'vl-meta', text: 'Estado: ' + ( STATUS[ manage.status ] || manage.status ) + '.' } ) );
				kids.push( h( 'div', { 'class': 'vl-row' }, [ h( 'a', { 'class': 'vl-btn', href: root.getAttribute( 'data-vl-new' ) || '/agendar-cita/', text: 'Agendar una visita nueva' } ), h( 'a', { 'class': 'vl-btn vl-btn--whatsapp', href: WA + encodeURIComponent( 'Hola, quiero agendar una visita en tienda.' ), text: 'Escribir por WhatsApp' } ) ] ) );
			} else if ( action === 'cancelar' ) {
				kids.push( h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: '¿Cancelar tu cita?' } ) );
				kids.push( apptSummary( a ) );
				kids.push( h( 'p', { 'class': 'vl-meta', text: 'Liberamos el horario y avisamos a la tienda. Puedes agendar otra visita cuando quieras.' } ) );
				kids.push( h( 'div', { 'class': 'vl-row' }, [
					h( 'button', { 'class': 'vl-btn', type: 'button', 'data-vl-confirm': '', text: 'Sí, cancelar mi cita', onclick: doCancel } ),
					h( 'a', { 'class': 'vl-btn vl-btn--secondary', href: '/', text: 'Mantener mi cita' } )
				] ) );
			} else if ( action === 'reprogramar' ) {
				kids.push( h( 'h2', { 'class': 'vl-h2', text: 'Tu cita actual' } ) );
				kids.push( apptSummary( a ) );
			} else {
				kids.push( h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: 'Tu cita' } ) );
				kids.push( apptSummary( a ) );
				kids.push( h( 'div', { 'class': 'vl-row' }, [
					h( 'a', { 'class': 'vl-btn', href: '?cita=' + manage.id + '&token=' + encodeURIComponent( manage.token ) + '&accion=reprogramar', text: 'Reprogramar' } ),
					h( 'a', { 'class': 'vl-btn vl-btn--secondary', href: '?cita=' + manage.id + '&token=' + encodeURIComponent( manage.token ) + '&accion=cancelar', text: 'Cancelar cita' } )
				] ) );
			}
			return h( 'div', { 'class': 'vl-booking__panel vl-booking__card', 'data-vl-manage': '' }, kids );
		}
		function panelResult() {
			var r = st.result;
			if ( r.kind === 'cancel' ) {
				return h( 'div', { 'class': 'vl-confirm vl-booking__panel', 'data-vl-result': '' }, [
					h( 'span', { 'class': 'vl-confirm__seal', html: ICON.seal } ),
					h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: 'Tu cita fue cancelada' } ),
					h( 'p', { 'class': 'vl-lead', style: 'text-align: center', text: manage.appt.store.name + ' · ' + longDate( manage.appt.date ) + ' a las ' + manage.appt.time } ),
					h( 'p', { 'class': 'vl-meta', text: 'Te enviamos la confirmación por correo. Cuando quieras, agenda otra visita.' } ),
					h( 'div', { 'class': 'vl-row', style: 'justify-content: center' }, [ h( 'a', { 'class': 'vl-btn', href: '/agendar-cita/', text: 'Agendar otra visita' } ) ] )
				] );
			}
			var d = r.data;
			return h( 'div', { 'class': 'vl-confirm vl-booking__panel', 'data-vl-result': '' }, [
				h( 'span', { 'class': 'vl-confirm__seal', html: ICON.seal } ),
				h( 'h2', { 'class': 'vl-h2', tabindex: '-1', text: 'Tu cita fue reprogramada' } ),
				h( 'p', { 'class': 'vl-lead', style: 'text-align: center', text: d.store.name + ' · ' + longDate( d.date ) + ' a las ' + d.time } ),
				h( 'p', { 'class': 'vl-meta', text: d.store.address } ),
				h( 'p', { 'class': 'vl-meta', text: 'Te enviamos el nuevo horario por correo.' } ),
				h( 'div', { 'class': 'vl-row', style: 'justify-content: center' }, [ actionLinks( d.store.waze, 'Cómo llegar con Waze', true ) ] )
			] );
		}

		// ---- Actions ----------------------------------------------------------------------------------------------
		function busy( on ) {
			st.busy = on;
			Array.prototype.forEach.call( left.querySelectorAll( '[data-vl-next], [data-vl-confirm]' ), function ( b ) {
				b.disabled = on;
			} );
		}
		function showResult( r ) {
			st.result = r;
			st.busy = false;
			st.alert = '';
			render();
			focusHeading();
			announce( r.kind === 'cancel' ? 'Tu cita fue cancelada.' : 'Tu cita fue reprogramada.' );
		}
		function failure( res, backTo ) {
			var b = res.body || {};
			var fields = ( b.data && b.data.fields ) || {};
			var msg = b.message || 'No pudimos completar la solicitud. Inténtalo de nuevo.';
			busy( false );
			if ( b.code === 'villeda_slot_unavailable' ) {
				st.time = '';
				st.free = null;
				go( 2 );
				setAlert( msg );
				return;
			}
			if ( ( fields.product_ref || fields.product_id ) && ! manage ) {
				go( 3 );
				setRefError( fields.product_ref || fields.product_id );
				return;
			}
			var stepOf = { store: 0, date: 1, time: 2 };
			var keys = Object.keys( fields );
			for ( var i = 0; i < keys.length; i++ ) {
				if ( stepOf[ keys[ i ] ] !== undefined && ! manage ) {
					go( stepOf[ keys[ i ] ] );
					setAlert( fields[ keys[ i ] ] );
					return;
				}
			}
			var map = { name: 'name', whatsapp: 'whatsapp', email: 'email' };
			var shown = false;
			st.errors = {};
			keys.forEach( function ( k ) {
				if ( map[ k ] ) {
					st.errors[ k ] = fields[ k ];
					shown = true;
				}
			} );
			if ( shown && ! manage ) {
				if ( st.step !== 4 ) {
					st.step = 4;
				}
				render();
				var firstBad = left.querySelector( '.vl-field.is-error input, .vl-field.is-error textarea' );
				if ( firstBad ) {
					firstBad.focus();
				}
				announce( 'Revisa los datos marcados.' );
				return;
			}
			setAlert( keys.length && ! shown ? fields[ keys[ 0 ] ] : msg );
		}
		function submit() {
			if ( st.busy ) {
				return;
			}
			busy( true );
			setAlert( '' );
			var body = {
				store: st.store.id, date: st.date, time: st.time, interest: st.interest,
				name: st.name, whatsapp: st.wa, email: st.email, notes: st.notes,
				source: source(), website: st.website
			};
			if ( st.product ) {
				body.product_id = st.product.id;
			}
			if ( st.ref.trim() ) {
				body.product_ref = st.ref.trim();
			}
			Object.keys( pre.utm || {} ).forEach( function ( k ) {
				body[ k ] = pre.utm[ k ];
			} );
			api( '/appointments', { method: 'POST', body: body } ).then( function ( res ) {
				if ( ! res.ok ) {
					failure( res );
					return;
				}
				st.done = res.body;
				st.busy = false;
				st.errors = {};
				go( 5 );
			}, function () {
				busy( false );
				setAlert( NET_ERROR );
			} );
		}
		function doCancel() {
			if ( st.busy ) {
				return;
			}
			busy( true );
			api( '/appointments/' + manage.id + '/cancel', { method: 'POST', body: { token: manage.token } } ).then( function ( res ) {
				if ( res.ok ) {
					showResult( { kind: 'cancel', data: res.body } );
				} else {
					failure( res );
				}
			}, function () {
				busy( false );
				setAlert( NET_ERROR );
			} );
		}
		function doReschedule() {
			if ( st.busy ) {
				return;
			}
			if ( ! st.time ) {
				setAlert( 'Elige una hora para continuar.' );
				return;
			}
			busy( true );
			api( '/appointments/' + manage.id + '/reschedule', { method: 'POST', body: { token: manage.token, date: st.date, time: st.time } } ).then( function ( res ) {
				if ( res.ok ) {
					showResult( { kind: 'resched', data: res.body } );
				} else {
					failure( res );
				}
			}, function () {
				busy( false );
				setAlert( NET_ERROR );
			} );
		}

		function validate( step ) {
			if ( step === 0 && ! st.store ) {
				return 'Elige una tienda para continuar.';
			}
			if ( step === 1 && ! st.date ) {
				return 'Elige un día para continuar.';
			}
			if ( step === 2 && ! st.time ) {
				return 'Elige una hora para continuar.';
			}
			return '';
		}
		/** Producto step: a picked product or a typed reference is required (inline error, focus in the field). */
		function refMissing() {
			return st.step === 3 && ! st.product && ! st.ref.trim();
		}
		function next() {
			if ( refMissing() ) {
				setRefError( REF_REQUIRED );
				announce( REF_REQUIRED );
				return;
			}
			var msg = validate( st.step );
			if ( msg ) {
				setAlert( msg );
				return;
			}
			if ( st.step === 4 ) {
				submit();
			} else {
				go( st.step + 1 );
			}
		}

		// ---- Render -----------------------------------------------------------------------------------------------
		function focusHeading() {
			var hd = left.querySelector( 'h2[tabindex]' );
			if ( hd ) {
				hd.focus();
			}
		}
		function go( n ) {
			st.step = n;
			st.alert = '';
			render();
			focusHeading();
			var hd = left.querySelector( 'h2[tabindex]' );
			if ( manage ) {
				announce( ( n === 1 ? 'Elige el nuevo día.' : 'Elige la nueva hora.' ) );
			} else {
				announce( 'Paso ' + ( n + 1 ) + ' de 6: ' + LABELS[ n ] + '. ' + ( hd ? hd.textContent.trim() : '' ) );
			}
		}
		function render() {
			left.textContent = '';
			var done = st.step === 5 || st.result;
			if ( ! manage ) {
				left.appendChild( h( 'ol', { 'class': 'vl-stepper', 'aria-label': 'Pasos' }, LABELS.map( function ( l, i ) {
					return h( 'li', { 'class': i < st.step ? 'is-done' : ( i === st.step ? 'is-current' : '' ), 'aria-current': i === st.step ? 'step' : 'false' }, [ h( 'span', { text: ( i + 1 ) + '. ' + l } ) ] );
				} ) ) );
			}
			if ( manage && ! st.result ) {
				left.appendChild( manageCard() );
			}
			var panel;
			if ( st.result ) {
				panel = panelResult();
			} else if ( manage && ( ! manage.modifiable || manage.action !== 'reprogramar' ) ) {
				panel = null;
			} else if ( st.step === 0 ) {
				panel = panelStore();
			} else if ( st.step === 1 ) {
				panel = panelDate();
			} else if ( st.step === 2 ) {
				panel = panelTime();
			} else if ( st.step === 3 ) {
				panel = panelWatch();
			} else if ( st.step === 4 ) {
				panel = panelDetails();
			} else {
				panel = panelConfirmation();
			}
			if ( panel ) {
				left.appendChild( panel );
			}
			if ( ! done && panel ) {
				var last = manage ? st.step === 2 : st.step === 4;
				var nextAttrs = { 'class': 'vl-btn', type: 'button', onclick: manage && last ? doReschedule : next };
				nextAttrs[ manage && last ? 'data-vl-confirm' : 'data-vl-next' ] = '';
				var label = manage && last ? 'Confirmar nuevo horario' : ( last ? 'Confirmar cita' : 'Continuar' );
				left.appendChild( h( 'div', { 'class': 'vl-booking__nav' }, [
					h( 'button', { 'class': 'vl-btn vl-btn--secondary', type: 'button', 'data-vl-prev': '', disabled: st.step === FIRST, onclick: function () {
						go( st.step - 1 );
					} }, [ h( 'span', { html: ICON.back, 'aria-hidden': 'true', style: 'display: contents' } ), 'Atrás' ] ),
					h( 'button', nextAttrs, [ label, h( 'span', { html: ICON.next, 'aria-hidden': 'true', style: 'display: contents' } ) ] )
				] ) );
			}
			if ( panel && ! st.result && st.step === 3 ) {
				paintRefField();
				recheckProduct();
			}
			// Data for the step.
			if ( panel && ! st.result ) {
				if ( st.step === 1 ) {
					if ( ! st.loading && Object.keys( st.avail ).length === 0 ) {
						loadAvailability();
					}
					paintCalendar();
				} else if ( st.step === 2 ) {
					loadSlots();
				}
			}
			syncPressed();
			if ( st.alert ) {
				setAlert( st.alert );
			}
		}

		function buildAside() {
			var dl = h( 'dl' );
			function row( label, key ) {
				var dd = h( 'dd', { text: '—' } );
				sumEls[ key ] = dd;
				dl.appendChild( h( 'div', {}, [ h( 'dt', { text: label } ), dd ] ) );
			}
			row( 'Tienda', 'store' );
			row( 'Fecha', 'date' );
			row( 'Hora', 'time' );
			if ( ! manage ) {
				row( 'Interés', 'interest' );
				row( 'Producto', 'watch' );
			}
			aside.appendChild( h( 'p', { 'class': 'vl-eyebrow', text: manage ? 'Nuevo horario' : 'Tu cita' } ) );
			aside.appendChild( dl );
			aside.appendChild( h( 'hr', { 'class': 'vl-divider' } ) );
			aside.appendChild( h( 'p', { 'class': 'vl-meta' }, [ '¿Prefieres escribirnos? ', h( 'a', { 'class': 'vl-link', href: WA + encodeURIComponent( 'Hola, quiero agendar una visita en tienda.' ), text: 'WhatsApp 5344-4405' } ) ] ) );
		}

		buildAside();
		root.appendChild( h( 'div', {}, [ left, live ] ) );
		root.appendChild( aside );
		render();
	}

	function boot() {
		Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="agendar-cita"] [data-vl-app]' ), init );
	}
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
}() );
