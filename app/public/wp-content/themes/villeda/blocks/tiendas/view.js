/**
 * villeda/tiendas — vanilla, no dependencies. Initialised per [data-vl-block="tiendas"].
 *
 * - Open now: per store row, from data-vl-hours (weekday -> [open, close]) and data-vl-closed (closed dates), for the
 *   date and time in America/Guatemala (Intl, no DST). Same classes and texts as blocks/tarjetas-tiendas; the server
 *   renders the same value, this keeps it right for a cached page. Recomputed every minute.
 * - Zone filter (tabs in the hero, board: DCLogic zone): click or arrows/Home/End; hides the other rows, updates the count.
 * - Active store (board: active): hover, focus or click on a row, or click/Enter on a map pin, highlights the row and the
 *   pin; a pin whose row is filtered out resets the filter to "Todas".
 */
( function () {
	'use strict';

	var DAYS = { Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat', Sun: 'sun' };

	function guatemalaNow() {
		var parts = new Intl.DateTimeFormat( 'en-US', { timeZone: 'America/Guatemala', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } ).formatToParts( new Date() );
		var o = {};
		parts.forEach( function ( p ) {
			o[ p.type ] = p.value;
		} );
		return { y: +o.year, m: +o.month, d: +o.day, day: DAYS[ o.weekday ], min: ( +o.hour % 24 ) * 60 + +o.minute };
	}

	function toMin( hhmm ) {
		return parseInt( hhmm.slice( 0, 2 ), 10 ) * 60 + parseInt( hhmm.slice( 3, 5 ), 10 );
	}

	function dateAfter( now, i ) {
		var d = new Date( Date.UTC( now.y, now.m - 1, now.d + i ) );
		return { date: d.toISOString().slice( 0, 10 ), day: [ 'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat' ][ d.getUTCDay() ] };
	}

	// "HH:MM" of the next opening from now (later today, else the next open day that is not a closed date), or ''.
	function nextOpen( hours, closed, now ) {
		for ( var i = 0; i <= 7; i++ ) {
			var d = dateAfter( now, i );
			var h = hours[ d.day ];
			if ( ! h || closed.indexOf( d.date ) !== -1 || ( i === 0 && toMin( h[ 0 ] ) <= now.min ) ) {
				continue;
			}
			return h[ 0 ];
		}
		return '';
	}

	function init( block ) {
		var rows = Array.prototype.slice.call( block.querySelectorAll( '[data-vl-store]' ) );
		var pins = Array.prototype.slice.call( block.querySelectorAll( '[data-vl-pin]' ) );
		var tabs = Array.prototype.slice.call( block.querySelectorAll( '[role="tab"]' ) );
		var tablist = block.querySelector( '[data-vl-zones]' );
		var count = block.querySelector( '[data-vl-count]' );
		var label = block.querySelector( '[data-vl-open-label]' );
		var list = block.querySelector( '#vl-stores-list' );
		var zone = 'all';

		function status() {
			var now = guatemalaNow();
			var date = now.y + '-' + ( '0' + now.m ).slice( -2 ) + '-' + ( '0' + now.d ).slice( -2 );
			var open = 0;
			var opens = [];
			rows.forEach( function ( row ) {
				var hours, closed;
				try {
					hours = JSON.parse( row.getAttribute( 'data-vl-hours' ) || '{}' );
					closed = JSON.parse( row.getAttribute( 'data-vl-closed' ) || '[]' );
				} catch ( e ) {
					return;
				}
				var h = hours[ now.day ];
				var isClosed = closed.indexOf( date ) !== -1;
				var isOpen = !! h && ! isClosed && now.min >= toMin( h[ 0 ] ) && now.min < toMin( h[ 1 ] );
				var text, today;
				if ( isOpen ) {
					text = 'Abierto ahora';
					today = 'Hoy ' + h[ 0 ] + ' – ' + h[ 1 ];
					open++;
				} else if ( isClosed || ! h ) {
					text = 'Cerrado hoy';
					today = 'Hoy cerrado';
				} else {
					var nx = nextOpen( hours, closed, now );
					text = 'Cerrado' + ( nx ? ' · abre ' + nx : '' );
					today = 'Hoy ' + h[ 0 ] + ' – ' + h[ 1 ];
				}
				var nxt = nextOpen( hours, closed, now );
				if ( nxt && ! isOpen ) {
					opens.push( nxt );
				}
				var badge = row.querySelector( '[data-vl-store-status]' );
				badge.className = isOpen ? 'vl-badge vl-badge--open' : 'vl-badge vl-badge--soldout';
				badge.textContent = text;
				var t = row.querySelector( '[data-vl-today]' );
				if ( t ) {
					t.textContent = today;
				}
			} );
			if ( label ) {
				var next = open === rows.length && rows.length ? 'Abiertas ahora' : open === 0 ? 'Cerradas ahora' + ( opens.length ? ' · abren a las ' + opens.sort()[ 0 ] : '' ) : open + ' abiertas ahora';
				if ( label.textContent !== next ) {
					label.textContent = next;
				}
			}
		}

		function setActive( slug ) {
			rows.forEach( function ( row ) {
				row.classList.toggle( 'is-active', row.getAttribute( 'data-vl-store' ) === slug );
			} );
			pins.forEach( function ( pin ) {
				var on = pin.getAttribute( 'data-vl-pin' ) === slug;
				pin.classList.toggle( 'is-active', on );
				pin.setAttribute( 'aria-pressed', on ? 'true' : 'false' );
			} );
		}

		function setZone( z ) {
			zone = z;
			var n = 0;
			rows.forEach( function ( row ) {
				var show = z === 'all' || row.getAttribute( 'data-zone' ) === z;
				row.hidden = ! show;
				n += show ? 1 : 0;
			} );
			tabs.forEach( function ( tab ) {
				var on = tab.getAttribute( 'data-zone' ) === z;
				tab.setAttribute( 'aria-selected', on ? 'true' : 'false' );
				tab.tabIndex = on ? 0 : -1;
				if ( on && list ) {
					list.setAttribute( 'role', 'tabpanel' );
					list.setAttribute( 'aria-labelledby', tab.id || '' );
				}
			} );
			if ( count ) {
				count.textContent = String( n );
			}
		}

		if ( tablist ) {
			var ti = 0;
			tabs.forEach( function ( tab ) {
				tab.id = tab.id || 'vl-zone-' + ( ++ti );
				tab.addEventListener( 'click', function () {
					setZone( tab.getAttribute( 'data-zone' ) );
				} );
				tab.addEventListener( 'keydown', function ( e ) {
					var i = tabs.indexOf( tab );
					var to = e.key === 'ArrowRight' ? ( i + 1 ) % tabs.length : e.key === 'ArrowLeft' ? ( i - 1 + tabs.length ) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
					if ( to < 0 ) {
						return;
					}
					e.preventDefault();
					tabs[ to ].focus();
					setZone( tabs[ to ].getAttribute( 'data-zone' ) );
				} );
			} );
			tablist.hidden = false;
			setZone( zone );
		}

		rows.forEach( function ( row ) {
			var slug = row.getAttribute( 'data-vl-store' );
			row.addEventListener( 'mouseenter', function () {
				setActive( slug );
			} );
			row.addEventListener( 'focusin', function () {
				setActive( slug );
			} );
			row.addEventListener( 'click', function () {
				setActive( slug );
			} );
		} );

		pins.forEach( function ( pin ) {
			pin.addEventListener( 'click', function () {
				var slug = pin.getAttribute( 'data-vl-pin' );
				var row = block.querySelector( '[data-vl-store="' + slug + '"]' );
				if ( row && row.hidden ) {
					setZone( 'all' );
				}
				setActive( slug );
			} );
		} );

		status();
		window.setInterval( status, 60000 );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="tiendas"]' ), init );
}() );
