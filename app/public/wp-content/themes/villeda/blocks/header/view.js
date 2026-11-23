/**
 * villeda/header — vanilla, no dependencies. Initialised per [data-vl-block="header"].
 *
 * - Burger opens the full-screen .vl-mobile-menu (aria-expanded, focus trap, body scroll lock;
 *   Escape / close button close it and return focus to the burger).
 * - Mega menus open with CSS (:hover and :focus-within on .vl-header__item); JS only adds
 *   Escape to close the open panel and return focus to its trigger.
 * - Overlay variant (no .vl-header--static): toggles .is-solid when scrollY > 40.
 * No JS-driven animation (motion stays in CSS, which honours prefers-reduced-motion).
 */
( function () {
	'use strict';

	var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

	function visible( el ) {
		return el.getClientRects().length > 0;
	}

	function initMobileMenu( burger, menu ) {
		var closeBtn = menu.querySelector( '.vl-mobile-menu__top button' );
		var prevOverflow = '';

		function focusables() {
			return Array.prototype.filter.call( menu.querySelectorAll( FOCUSABLE ), visible );
		}

		function onKeydown( e ) {
			if ( e.key === 'Escape' ) {
				e.preventDefault();
				close();
				return;
			}
			if ( e.key !== 'Tab' ) {
				return;
			}
			var items = focusables();
			if ( ! items.length ) {
				e.preventDefault();
				return;
			}
			var first = items[ 0 ];
			var last = items[ items.length - 1 ];
			if ( ! menu.contains( document.activeElement ) ) {
				e.preventDefault();
				first.focus();
			} else if ( e.shiftKey && document.activeElement === first ) {
				e.preventDefault();
				last.focus();
			} else if ( ! e.shiftKey && document.activeElement === last ) {
				e.preventDefault();
				first.focus();
			}
		}

		function open() {
			menu.hidden = false;
			burger.setAttribute( 'aria-expanded', 'true' );
			prevOverflow = document.body.style.overflow;
			document.body.style.overflow = 'hidden';
			document.addEventListener( 'keydown', onKeydown );
			( closeBtn || focusables()[ 0 ] || menu ).focus();
		}

		function close() {
			if ( menu.hidden ) {
				return;
			}
			menu.hidden = true;
			burger.setAttribute( 'aria-expanded', 'false' );
			document.body.style.overflow = prevOverflow;
			document.removeEventListener( 'keydown', onKeydown );
			burger.focus();
		}

		burger.addEventListener( 'click', function () {
			if ( menu.hidden ) {
				open();
			} else {
				close();
			}
		} );
		if ( closeBtn ) {
			closeBtn.addEventListener( 'click', close );
		}
	}

	function initMega( header ) {
		Array.prototype.forEach.call( header.querySelectorAll( '.vl-header__item' ), function ( item ) {
			var panel = item.querySelector( '.vl-mega' );
			var trigger = item.querySelector( '.vl-header__navlink' );
			if ( ! panel || ! trigger ) {
				return;
			}
			// Escape: hide the panel (CSS would keep it open while focus is inside the item) and
			// return focus to the trigger. The panel is restored once focus leaves the item or on the next hover.
			item.addEventListener( 'keydown', function ( e ) {
				if ( e.key === 'Escape' && ! panel.hidden ) {
					panel.hidden = true;
					trigger.focus();
				}
			} );
			item.addEventListener( 'focusout', function ( e ) {
				if ( ! item.contains( e.relatedTarget ) ) {
					panel.hidden = false;
				}
			} );
			item.addEventListener( 'mouseenter', function () {
				panel.hidden = false;
			} );
		} );
	}

	function initOverlay( header ) {
		var solid = null;
		function update() {
			var s = ( window.scrollY || document.documentElement.scrollTop ) > 40;
			if ( s !== solid ) {
				solid = s;
				header.classList.toggle( 'is-solid', s );
			}
		}
		window.addEventListener( 'scroll', update, { passive: true } );
		update();
	}

	function initHeader( header ) {
		if ( header.hasAttribute( 'data-vl-ready' ) ) {
			return;
		}
		header.setAttribute( 'data-vl-ready', '' );
		var burger = header.querySelector( '.vl-header__burger' );
		var menu = burger && document.getElementById( burger.getAttribute( 'aria-controls' ) );
		if ( burger && menu ) {
			initMobileMenu( burger, menu );
		}
		initMega( header );
		if ( ! header.classList.contains( 'vl-header--static' ) ) {
			initOverlay( header );
		}
	}

	function init() {
		Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="header"]' ), initHeader );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
}() );
