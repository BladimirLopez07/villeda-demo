/**
 * villeda/dock-movil — vanilla, no dependencies. Initialised per [data-vl-block="dock-movil"].
 *
 * The chat bubble opens the assistant in step 7. Until then it opens WhatsApp with the same prefilled message as the bar's
 * WhatsApp button (FLAGGED placeholder behaviour).
 */
( function () {
	'use strict';

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="dock-movil"]' ), function ( dock ) {
		var bubble = dock.querySelector( '.vl-chat-bubble' );
		if ( ! bubble ) {
			return;
		}
		bubble.addEventListener( 'click', function () {
			window.open( bubble.getAttribute( 'data-href' ), '_blank', 'noopener' );
		} );
	} );
}() );
