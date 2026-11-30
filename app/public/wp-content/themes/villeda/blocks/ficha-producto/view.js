/**
 * villeda/ficha-producto — vanilla, no dependencies besides assets/js/product-cards.js. Initialised per
 * [data-vl-block="ficha-producto"].
 *
 * - Gallery: a thumb (button, Enter/Space or click) shows its view in the main image (same src, plus the board's
 *   vl-view-detail class for the zoomed detail view); aria-current and the mobile dots follow.
 * - Product cards in "Más de esta marca" / "Relacionados": window.villedaProductCards.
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

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="ficha-producto"]' ), function ( section ) {
		initGallery( section );
		window.villedaProductCards.init( section.parentNode );
	} );
}() );
