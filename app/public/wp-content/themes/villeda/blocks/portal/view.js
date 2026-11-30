/**
 * villeda/portal — vanilla, no dependencies. Everything shown comes from the staff REST routes (nonce-authenticated; the
 * store restriction is enforced by the plugin): GET /villeda/v1/staff/appointments (one request per week, which serves the
 * day view, the week view and, when it contains today, the numbers), PATCH /staff/appointments/{id} for the actions and the
 * public GET /slots for rescheduling. Product names, links and photos come from WooCommerce's public Store API.
 * "Today" is the server's day (data-vl-today), not the browser's clock.
 */
( function () {
	'use strict';

	var root = document.querySelector( '[data-vl-block="portal-asesores"]' );
	if ( ! root ) {
		return;
	}
	var cfg = JSON.parse( root.getAttribute( 'data-vl-config' ) );
	var api = root.getAttribute( 'data-vl-api' );
	var wcApi = root.getAttribute( 'data-vl-wc-api' );
	var nonce = root.getAttribute( 'data-vl-nonce' );
	var today = root.getAttribute( 'data-vl-today' );

	var DAYS = [ 'Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado' ];
	var MONTHS = [ 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre' ];
	var ST = {
		pending: [ 'pendiente', 'Por confirmar', '#C99A6E' ],
		confirmed: [ 'confirmada', 'Confirmada', '#3F6B4E' ],
		arrived: [ 'llego', 'Llegó', '#2E4A73' ],
		purchased: [ 'compro', 'Compró', '#302E29' ],
		'no-show': [ 'noasistio', 'No asistió', '#A3432F' ],
		cancelled: [ 'cancelada', 'Cancelada', '#8C8478' ],
		rescheduled: [ 'reprogramada', 'Reprogramada', '#2A5566' ]
	};
	var state = { date: today, view: 'day', store: '', sel: 0, week: null, todayData: null, products: {}, form: '' };
	var cache = {};

	function $( sel ) { return root.querySelector( sel ); }
	function esc( s ) {
		return String( s == null ? '' : s ).replace( /[&<>"']/g, function ( c ) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ c ];
		} );
	}
	function parse( d ) { var p = d.split( '-' ); return new Date( Date.UTC( +p[ 0 ], +p[ 1 ] - 1, +p[ 2 ] ) ); }
	function fmt( dt ) { return dt.toISOString().slice( 0, 10 ); }
	function addDays( d, n ) { var dt = parse( d ); dt.setUTCDate( dt.getUTCDate() + n ); return fmt( dt ); }
	function longDate( d ) { var dt = parse( d ); return DAYS[ dt.getUTCDay() ] + ' ' + dt.getUTCDate() + ' de ' + MONTHS[ dt.getUTCMonth() ] + ' de ' + dt.getUTCFullYear(); }
	function status( a ) { return ST[ a.status ] || [ 'pendiente', a.status, '#C99A6E' ]; }
	function live( msg, err ) {
		var el = $( '[data-vl-live]' );
		el.textContent = msg;
		el.classList.toggle( 'is-error', !! err );
	}

	// ---- Data -------------------------------------------------------------------------------------------------------
	function get( url ) {
		return window.fetch( url, { credentials: 'same-origin', headers: { 'X-WP-Nonce': nonce } } ).then( function ( r ) {
			return r.json().then( function ( b ) { if ( ! r.ok ) { throw new Error( b && b.message ? b.message : 'No pudimos cargar los datos.' ); } return b; } );
		} );
	}
	function loadWeek( date ) {
		var key = date + '|' + state.store;
		if ( ! cache[ key ] ) {
			cache[ key ] = get( api + 'staff/appointments?view=week&date=' + date + ( state.store ? '&store=' + encodeURIComponent( state.store ) : '' ) );
		}
		return cache[ key ];
	}
	function loadProducts( items ) {
		var ids = [];
		items.forEach( function ( a ) { if ( a.product.id && ! state.products[ a.product.id ] && ids.indexOf( a.product.id ) < 0 ) { ids.push( a.product.id ); } } );
		if ( ! ids.length ) { return Promise.resolve(); }
		return window.fetch( wcApi + 'products?per_page=100&include=' + ids.join( ',' ), { credentials: 'same-origin' } ).then( function ( r ) { return r.ok ? r.json() : []; } ).then( function ( list ) {
			list.forEach( function ( p ) {
				state.products[ p.id ] = { name: p.name, url: p.permalink, img: p.images && p.images[ 0 ] ? p.images[ 0 ].thumbnail || p.images[ 0 ].src : '' };
			} );
		} ).catch( function () {} );
	}
	function refresh( keepFocus ) {
		return loadWeek( state.date ).then( function ( week ) {
			state.week = week;
			if ( today >= week.from && today <= week.to ) { return week; }
			return loadWeek( today );
		} ).then( function ( todayWeek ) {
			state.todayData = todayWeek;
			var all = state.week.appointments.concat( todayWeek.appointments );
			return loadProducts( all );
		} ).then( function () {
			render( keepFocus );
			root.setAttribute( 'data-vl-ready', 'true' );
		} ).catch( function ( e ) {
			live( e.message, true );
		} );
	}
	function patch( id, body, okMsg ) {
		live( 'Guardando…' );
		return window.fetch( api + 'staff/appointments/' + id, {
			method: 'PATCH', credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify( body )
		} ).then( function ( r ) {
			return r.json().then( function ( b ) { return { ok: r.ok, body: b }; } );
		} ).then( function ( res ) {
			if ( ! res.ok ) {
				var f = res.body && res.body.data && res.body.data.fields;
				live( ( f && Object.keys( f ).length ? f[ Object.keys( f )[ 0 ] ] : res.body.message ) || 'No pudimos guardar el cambio.', true );
				return false;
			}
			cache = {};
			state.form = '';
			return refresh( true ).then( function () { live( okMsg ); return true; } );
		} ).catch( function () { live( 'No pudimos guardar el cambio. Inténtalo de nuevo.', true ); return false; } );
	}

	// ---- Helpers over appointments ----------------------------------------------------------------------------------------------
	function dayItems( week, date ) {
		return week.appointments.filter( function ( a ) { return a.date === date; } );
	}
	function pieceName( a ) {
		var p = a.product.id && state.products[ a.product.id ];
		return p ? p.name : ( a.product.ref || '' );
	}
	function phone( wa ) {
		var d = String( wa || '' ).replace( /\D/g, '' );
		return d.length === 11 && d.indexOf( '502' ) === 0 ? d.slice( 3, 7 ) + '-' + d.slice( 7 ) : ( d ? '+' + d : '—' );
	}
	function noun( n ) { return n + ( n === 1 ? ' cita' : ' citas' ); }

	// ---- Render -----------------------------------------------------------------------------------------------------
	function renderKpis() {
		var live_ = dayItems( state.todayData, today ).filter( function ( a ) { return a.status !== 'cancelled'; } );
		var n = function ( s ) { return live_.filter( function ( a ) { return a.status === s; } ).length; };
		var came = n( 'arrived' ) + n( 'purchased' ), sold = n( 'purchased' );
		var stores = {};
		live_.forEach( function ( a ) { stores[ a.store ? a.store.id : 0 ] = 1; } );
		var ns = Object.keys( stores ).length;
		var k = [
			[ 'Citas hoy', live_.length, ns + ( ns === 1 ? ' tienda' : ' tiendas' ) ],
			[ 'Por confirmar', n( 'pending' ), 'Escribir por WhatsApp' ],
			[ 'Llegaron', came, n( 'no-show' ) + ' no asistieron' ],
			[ 'Ventas', sold, 'desde citas del sitio' ],
			[ 'Conversión', came ? Math.round( ( sold / came ) * 100 ) + '%' : '—', 'visitas que compraron' ]
		];
		$( '[data-vl-kpis]' ).innerHTML = k.map( function ( x ) {
			return '<div class="vl-kpi"><span class="vl-eyebrow">' + esc( x[ 0 ] ) + '</span><b>' + esc( x[ 1 ] ) + '</b><small>' + esc( x[ 2 ] ) + '</small></div>';
		} ).join( '' );
		$( '[data-vl-count="agenda"]' ).textContent = live_.length;
	}
	function renderAgenda() {
		var list = dayItems( state.week, state.date );
		$( '[data-vl-day-title]' ).textContent = state.date === today ? 'Hoy · por hora' : longDate( state.date ) + ' · por hora';
		var rows = [], by = {};
		list.forEach( function ( a ) { if ( ! by[ a.time ] ) { by[ a.time ] = []; rows.push( a.time ); } by[ a.time ].push( a ); } );
		rows.sort();
		$( '[data-vl-agenda]' ).innerHTML = rows.length ? rows.map( function ( t ) {
			return '<div class="vl-agenda__row"><span class="vl-agenda__hour">' + esc( t ) + '</span><div class="vl-agenda__slot">' + by[ t ].map( function ( a ) {
				var s = status( a );
				return '<button class="vl-appt" type="button" data-id="' + a.id + '" aria-pressed="' + ( a.id === state.sel ? 'true' : 'false' ) + '" style="--_c:' + s[ 2 ] + '"><span class="vl-appt__bar"></span><span class="vl-appt__who"><b>' + esc( a.client.name ) + '</b><span>' + esc( ( a.store ? a.store.name : '' ) + ' · ' + ( pieceName( a ) || 'Sin pieza' ) ) + '</span><span>' + ( a.assigned_advisor ? 'Atiende: ' + esc( a.assigned_advisor.name ) : 'Sin asignar · cualquier asesor' ) + '</span></span><span class="vl-status vl-status--' + s[ 0 ] + '">' + esc( s[ 1 ] ) + '</span></button>';
			} ).join( '' ) + '</div></div>';
		} ).join( '' ) : '<p class="vl-staff__empty">No hay citas para este día.</p>';
	}
	function waLink( a ) {
		var d = String( a.client.whatsapp || '' ).replace( /\D/g, '' );
		if ( ! d ) { return ''; }
		var when = a.date === today ? 'de hoy' : 'del ' + parse( a.date ).getUTCDate() + ' de ' + MONTHS[ parse( a.date ).getUTCMonth() ];
		var piece = pieceName( a );
		var msg = 'Hola ' + a.client.name.split( ' ' )[ 0 ] + ', te escribimos de Joyerías Villeda para confirmar tu cita ' + when + ' a las ' + a.time + ' en ' + ( a.store ? a.store.name : 'la tienda' ) + '.' + ( piece ? ' Te tendremos listo: ' + piece + '.' : '' ) + ' ¿Nos confirmas tu asistencia?';
		return 'https://wa.me/' + d + '?text=' + encodeURIComponent( msg );
	}
	function renderDetail() {
		var box = $( '[data-vl-detail]' );
		var a = state.week.appointments.filter( function ( x ) { return x.id === state.sel; } )[ 0 ];
		if ( ! a ) {
			box.innerHTML = '<p class="vl-staff__empty" style="padding: 0">Elige una cita para ver el detalle.</p>';
			return;
		}
		var s = status( a ), p = a.product.id && state.products[ a.product.id ];
		var piece = p ? '<a class="vl-link" href="' + esc( p.url ) + '" target="_blank" rel="noopener">' + esc( p.name ) + '</a>' : '<b>' + esc( a.product.ref || 'Sin pieza indicada' ) + '</b>';
		var img = p && p.img ? p.img : cfg.placeholder;
		var mine = a.assigned_advisor && a.assigned_advisor.id === cfg.userId;
		var wa = waLink( a );
		var closed = a.status === 'cancelled';
		var h = '<div class="vl-between" style="align-items: start"><div class="vl-stack" style="gap: .25rem"><span class="vl-eyebrow">' + esc( a.time + ' · ' + ( a.store ? a.store.name : '' ) ) + '</span><h2 class="vl-h3" id="vl-detail-title" tabindex="-1">' + esc( a.client.name ) + '</h2></div><span class="vl-status vl-status--' + s[ 0 ] + '">' + esc( s[ 1 ] ) + '</span></div>';
		h += '<div class="vl-detail__product"><img src="' + esc( img ) + '" alt=""><span class="vl-stack" style="gap: .15rem"><span class="vl-eyebrow" style="font-size: .625rem">Pieza a preparar</span>' + piece + '</span></div>';
		h += '<div class="vl-between" style="padding: .75rem; background: #F3EEE7; align-items: center"><span class="vl-stack" style="gap: .1rem"><span class="vl-eyebrow" style="font-size: .625rem">Atiende</span><b>' + esc( a.assigned_advisor ? a.assigned_advisor.name + ( mine ? ' (tú)' : '' ) : 'Cualquier asesor disponible' ) + '</b></span>' + ( a.assigned_advisor || closed ? '' : '<button class="vl-btn vl-btn--sm" type="button" data-act="take">Tomar esta cita</button>' ) + '</div>';
		h += '<dl><div><dt>WhatsApp</dt><dd>' + esc( phone( a.client.whatsapp ) ) + '</dd></div><div><dt>Correo</dt><dd>' + esc( a.client.email || '—' ) + '</dd></div><div><dt>Interés</dt><dd>' + esc( cfg.interests[ a.interest ] || a.interest || '—' ) + '</dd></div><div><dt>Origen</dt><dd>' + esc( cfg.sources[ a.source ] || a.source || '—' ) + '</dd></div><div><dt>Notas</dt><dd>' + esc( a.client.notes || '—' ) + '</dd></div>' + ( a.order_id ? '<div><dt>Pedido</dt><dd>#' + a.order_id + '</dd></div>' : '' ) + '</dl>';
		if ( wa && ! closed ) {
			h += '<a class="vl-btn vl-btn--whatsapp vl-btn--block" href="' + esc( wa ) + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>Confirmar por WhatsApp</a>';
		}
		if ( ! closed ) {
			h += '<div class="vl-detail__actions"><button class="vl-btn vl-btn--secondary vl-btn--sm" type="button" data-act="confirmed">Confirmada</button><button class="vl-btn vl-btn--secondary vl-btn--sm" type="button" data-act="arrived">Llegó</button><button class="vl-btn vl-btn--sm" type="button" data-act="sale">Registrar venta</button><button class="vl-btn vl-btn--secondary vl-btn--sm" type="button" data-act="no-show">No asistió</button>' + ( cfg.manager ? '<button class="vl-btn vl-btn--secondary vl-btn--sm" type="button" data-act="cancelled">Cancelar cita</button>' : '' ) + '</div>';
			h += '<form class="vl-detail__form" data-form="sale"' + ( state.form === 'sale' ? '' : ' hidden' ) + '><div class="vl-field"><label class="vl-label" for="vl-order">Número de pedido (opcional)</label><input id="vl-order" class="vl-input" inputmode="numeric" autocomplete="off"' + ( a.order_id ? ' value="' + a.order_id + '"' : '' ) + '></div><button class="vl-btn vl-btn--sm" type="submit">Guardar venta</button></form>';
			h += '<button class="vl-link" type="button" data-act="resch" aria-expanded="' + ( state.form === 'resch' ? 'true' : 'false' ) + '">Reprogramar cita</button>';
			h += '<form class="vl-detail__form" data-form="resch"' + ( state.form === 'resch' ? '' : ' hidden' ) + '><div class="vl-field"><label class="vl-label" for="vl-resch-date">Nueva fecha</label><input id="vl-resch-date" class="vl-input" type="date" min="' + esc( today ) + '"></div><div class="vl-field"><label class="vl-label" for="vl-resch-time">Nueva hora</label><select id="vl-resch-time" class="vl-select" disabled><option value="">Elige primero la fecha</option></select></div><button class="vl-btn vl-btn--sm" type="submit">Guardar reprogramación</button></form>';
		}
		box.innerHTML = h;
		box.setAttribute( 'data-sel', a.id );
	}
	function renderWeek() {
		var from = state.week.from;
		var days = [], total = {};
		for ( var i = 0; i < 7; i++ ) { days.push( addDays( from, i ) ); }
		var max = 0, maxDay = '';
		$( '[data-vl-week]' ).innerHTML = days.map( function ( d ) {
			var by = {}, n = 0;
			dayItems( state.week, d ).forEach( function ( a ) {
				if ( a.status === 'cancelled' ) { return; }
				var nm = a.store ? a.store.name : '';
				by[ nm ] = ( by[ nm ] || 0 ) + 1; n++;
			} );
			if ( n > max ) { max = n; maxDay = d; }
			var dt = parse( d );
			return '<div class="vl-week__day' + ( d === today ? ' is-today' : '' ) + '"><span class="vl-week__label">' + esc( DAYS[ dt.getUTCDay() ].slice( 0, 3 ) ) + '<b>' + dt.getUTCDate() + '</b></span>' + Object.keys( by ).sort().map( function ( s ) {
				return '<span class="vl-week__item">' + esc( noun( by[ s ] ) + ' · ' + s ) + '</span>';
			} ).join( '' ) + '</div>';
		} ).join( '' );
		var a = parse( from ), b = parse( addDays( from, 6 ) );
		$( '[data-vl-week-title]' ).textContent = 'Semana del ' + a.getUTCDate() + ( a.getUTCMonth() === b.getUTCMonth() ? '' : ' de ' + MONTHS[ a.getUTCMonth() ] ) + ' al ' + b.getUTCDate() + ' de ' + MONTHS[ b.getUTCMonth() ];
		$( '[data-vl-week-note]' ).textContent = max ? DAYS[ parse( maxDay ).getUTCDay() ] + ' es el día con más citas (' + max + ').' : 'No hay citas esta semana.';
	}
	function readyIds() { try { return JSON.parse( window.localStorage.getItem( 'villeda:portal-ready' ) || '[]' ); } catch ( e ) { return []; } }
	function renderPrep() {
		var items = dayItems( state.todayData, today ).filter( function ( a ) {
			return ( a.product.id || a.product.ref ) && [ 'cancelled', 'no-show' ].indexOf( a.status ) < 0;
		} );
		var ready = readyIds();
		$( '[data-vl-count="piezas"]' ).textContent = items.length;
		$( '[data-vl-prep]' ).innerHTML = items.length ? items.map( function ( a ) {
			var p = a.product.id && state.products[ a.product.id ];
			return '<li><img src="' + esc( p && p.img ? p.img : cfg.placeholder ) + '" alt=""><span><b>' + esc( pieceName( a ) ) + '</b><br><span class="vl-meta">' + esc( a.time + ' · ' + ( a.store ? a.store.name : '' ) + ' · ' + a.client.name ) + '</span></span><label class="vl-check" style="min-height: 0"><input type="checkbox" data-ready="' + a.id + '"' + ( ready.indexOf( a.id ) >= 0 ? ' checked' : '' ) + '><span class="vl-sr">Pieza lista: ' + esc( pieceName( a ) ) + '</span></label></li>';
		} ).join( '' ) : '<li><span class="vl-meta">No hay piezas reservadas para hoy.</span></li>';
	}
	function render( keepFocus ) {
		var act = document.activeElement;
		var focusKey = keepFocus && act && root.contains( act ) ? ( act.getAttribute( 'data-act' ) ? '[data-act="' + act.getAttribute( 'data-act' ) + '"]' : act.getAttribute( 'data-id' ) ? '.vl-appt[data-id="' + act.getAttribute( 'data-id' ) + '"]' : '' ) : '';
		$( '[data-vl-date-label]' ).textContent = longDate( state.date );
		$( '[data-vl-date]' ).value = state.date;
		var week = state.view === 'week';
		$( '[data-vl-step="-1"]' ).setAttribute( 'aria-label', week ? 'Semana anterior' : 'Día anterior' );
		$( '[data-vl-step="1"]' ).setAttribute( 'aria-label', week ? 'Semana siguiente' : 'Día siguiente' );
		Array.prototype.forEach.call( root.querySelectorAll( '[data-vl-view]' ), function ( t ) {
			var on = t.getAttribute( 'data-vl-view' ) === state.view;
			t.setAttribute( 'aria-selected', on ? 'true' : 'false' );
			t.tabIndex = on ? 0 : -1;
		} );
		$( '#vl-view-day' ).hidden = week;
		$( '#vl-view-week' ).hidden = ! week;
		renderKpis();
		renderPrep();
		if ( week ) { renderWeek(); } else { renderAgenda(); renderDetail(); }
		if ( focusKey ) {
			var el = $( focusKey ) || $( '#vl-detail-title' );
			if ( el ) { el.focus(); }
		}
	}

	// ---- Events -----------------------------------------------------------------------------------------------------
	function go( date, view ) {
		state.date = date;
		if ( view ) { state.view = view; }
		state.form = '';
		state.sel = 0;
		return refresh( false );
	}
	root.addEventListener( 'click', function ( e ) {
		var t = e.target.closest ? e.target.closest( 'button, a' ) : null;
		if ( ! t ) { return; }
		if ( t.hasAttribute( 'data-vl-view' ) ) {
			go( t.getAttribute( 'data-vl-view' ) === 'day' && state.view === 'week' ? today : state.date, t.getAttribute( 'data-vl-view' ) );
			return;
		}
		if ( t.hasAttribute( 'data-vl-step' ) ) {
			go( addDays( state.date, Number( t.getAttribute( 'data-vl-step' ) ) * ( state.view === 'week' ? 7 : 1 ) ) );
			return;
		}
		if ( t.classList.contains( 'vl-appt' ) ) {
			state.sel = Number( t.getAttribute( 'data-id' ) );
			state.form = '';
			render( false );
			var again = $( '.vl-appt[data-id="' + state.sel + '"]' );
			if ( root.clientWidth <= 1080 ) { // one column: the detail is below the list, move there
				var h = $( '#vl-detail-title' );
				if ( h ) { h.focus(); h.scrollIntoView( { block: 'start' } ); }
			} else if ( again ) { again.focus(); }
			return;
		}
		var act = t.getAttribute( 'data-act' );
		if ( ! act || ! state.sel ) { return; }
		var a = state.week.appointments.filter( function ( x ) { return x.id === state.sel; } )[ 0 ];
		var who = a ? a.client.name : '';
		if ( 'take' === act ) { patch( state.sel, { take: true }, 'Tomaste la cita de ' + who + '.' ); }
		else if ( 'sale' === act || 'resch' === act ) {
			state.form = state.form === act ? '' : act;
			render( true );
			var f = $( '[data-form="' + state.form + '"]' );
			t.setAttribute( 'aria-expanded', state.form === 'resch' ? 'true' : 'false' );
			if ( f && ! f.hidden ) { var first = f.querySelector( 'input, select' ); if ( first ) { first.focus(); } }
		} else {
			patch( state.sel, { status: act }, 'Cita de ' + who + ': ' + ( ST[ act ] ? ST[ act ][ 1 ].toLowerCase() : act ) + '.' );
		}
	} );
	root.addEventListener( 'change', function ( e ) {
		var t = e.target;
		if ( t.hasAttribute( 'data-vl-store' ) ) { state.store = 'all' === t.value ? '' : t.value; state.sel = 0; refresh( true ); }
		else if ( t.hasAttribute( 'data-vl-date' ) ) { if ( /^\d{4}-\d{2}-\d{2}$/.test( t.value ) ) { go( t.value ); } }
		else if ( t.hasAttribute( 'data-ready' ) ) {
			var ids = readyIds().filter( function ( i ) { return i !== Number( t.getAttribute( 'data-ready' ) ); } );
			if ( t.checked ) { ids.push( Number( t.getAttribute( 'data-ready' ) ) ); }
			try { window.localStorage.setItem( 'villeda:portal-ready', JSON.stringify( ids ) ); } catch ( err ) {}
		} else if ( 'vl-resch-date' === t.id ) {
			var a = state.week.appointments.filter( function ( x ) { return x.id === state.sel; } )[ 0 ];
			var sel = $( '#vl-resch-time' );
			sel.disabled = true;
			sel.innerHTML = '<option value="">Buscando horarios…</option>';
			window.fetch( api + 'slots?store=' + encodeURIComponent( a.store.slug ) + '&date=' + encodeURIComponent( t.value ) ).then( function ( r ) { return r.json(); } ).then( function ( d ) {
				var s = d.slots || [];
				sel.innerHTML = s.length ? '<option value="">Elige una hora</option>' + s.map( function ( x ) { return '<option value="' + esc( x ) + '">' + esc( x ) + '</option>'; } ).join( '' ) : '<option value="">Sin horarios libres ese día</option>';
				sel.disabled = ! s.length;
				live( s.length ? s.length + ' horarios libres.' : 'No hay horarios libres ese día.' );
			} ).catch( function () { sel.innerHTML = '<option value="">No pudimos cargar los horarios</option>'; } );
		}
	} );
	root.addEventListener( 'submit', function ( e ) {
		var f = e.target.closest ? e.target.closest( '[data-form]' ) : null;
		if ( ! f ) { return; }
		e.preventDefault();
		var a = state.week.appointments.filter( function ( x ) { return x.id === state.sel; } )[ 0 ];
		var who = a ? a.client.name : '';
		if ( 'sale' === f.getAttribute( 'data-form' ) ) {
			var body = { status: 'purchased' }, v = $( '#vl-order' ).value.trim();
			if ( v ) { body.order_id = Number( v ) || 0; }
			patch( state.sel, body, 'Venta registrada: cita de ' + who + '.' );
		} else {
			var d = $( '#vl-resch-date' ).value, tm = $( '#vl-resch-time' ).value;
			if ( ! d || ! tm ) { live( 'Elige la nueva fecha y hora.', true ); return; }
			patch( state.sel, { date: d, time: tm }, 'Cita de ' + who + ' reprogramada para el ' + longDate( d ) + ' a las ' + tm + '.' );
		}
	} );
	// Tabs: arrow keys move between the two views (WAI-ARIA tabs).
	root.addEventListener( 'keydown', function ( e ) {
		var t = e.target;
		if ( ! t.hasAttribute || ! t.hasAttribute( 'data-vl-view' ) || [ 'ArrowLeft', 'ArrowRight', 'Home', 'End' ].indexOf( e.key ) < 0 ) { return; }
		e.preventDefault();
		var next = t.getAttribute( 'data-vl-view' ) === 'day' ? 'week' : 'day';
		go( state.date, next ).then( function () { $( '[data-vl-view="' + next + '"]' ).focus(); } );
	} );

	refresh( false );
}() );
