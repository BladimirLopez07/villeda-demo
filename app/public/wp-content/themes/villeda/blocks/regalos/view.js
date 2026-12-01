/**
 * villeda/regalos — vanilla, no dependencies. Initialised per [data-vl-block="regalos"].
 *
 * - Season tabs (board DCLogic `pick`): click, arrows, Home and End select a season and swap the hero eyebrow, h1,
 *   lead and image from data-vl-seasons. The tabs are `hidden` in the HTML (they need this script) and shown here.
 * - Gift guide: the "Es para" and "Presupuesto" selects fill the WhatsApp message template ({para}, {presupuesto});
 *   an unanswered one stays "___", as on the board.
 * The product cards' wishlist hearts are driven by the shared assets/js/product-cards.js.
 */
( function () {
	'use strict';

	function seasons( root ) {
		var tablist = root.querySelector( '[data-vl-tabs]' );
		var data = JSON.parse( root.getAttribute( 'data-vl-seasons' ) || '[]' );
		if ( ! tablist || ! data.length ) {
			return;
		}
		var tabs = Array.prototype.slice.call( tablist.querySelectorAll( '[role="tab"]' ) );
		var eyebrowBase = root.querySelector( '[data-vl-eyebrow]' ).textContent.split( ' · ' )[ 0 ];
		function pick( i, focus ) {
			var s = data[ i ];
			tabs.forEach( function ( t, j ) {
				t.setAttribute( 'aria-selected', j === i ? 'true' : 'false' );
				t.tabIndex = j === i ? 0 : -1;
			} );
			root.querySelector( '[data-vl-eyebrow]' ).textContent = eyebrowBase + ' · ' + s.label;
			root.querySelector( '[data-vl-title]' ).textContent = s.title;
			root.querySelector( '[data-vl-sub]' ).textContent = s.sub;
			var img = root.querySelector( '[data-vl-img]' );
			img.src = s.img;
			img.alt = s.alt;
			if ( focus ) {
				tabs[ i ].focus();
			}
		}
		tabs.forEach( function ( t, i ) {
			t.addEventListener( 'click', function () {
				pick( i, false );
			} );
			t.addEventListener( 'keydown', function ( e ) {
				var n = tabs.length;
				var to = { ArrowRight: ( i + 1 ) % n, ArrowLeft: ( i + n - 1 ) % n, Home: 0, End: n - 1 }[ e.key ];
				if ( undefined !== to ) {
					e.preventDefault();
					pick( to, true );
				}
			} );
		} );
		tablist.hidden = false;
	}

	function guide( root ) {
		var box = root.querySelector( '[data-vl-guide]' );
		if ( ! box ) {
			return;
		}
		var cfg = JSON.parse( box.getAttribute( 'data-vl-wa' ) );
		var who = box.querySelector( '#vl-gift-who' );
		var budget = box.querySelector( '#vl-gift-budget' );
		var link = root.querySelector( '.vl-wa-cta a.vl-btn--whatsapp' );
		function update() {
			var text = cfg.template.replace( '{para}', who.value || '___' ).replace( '{presupuesto}', budget.value || '___' );
			link.href = cfg.base + encodeURIComponent( text );
		}
		who.addEventListener( 'change', update );
		budget.addEventListener( 'change', update );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="regalos"]' ), function ( root ) {
		seasons( root );
		guide( root );
		if ( window.villedaProductCards ) {
			window.villedaProductCards.init( root );
		}
	} );
}() );
