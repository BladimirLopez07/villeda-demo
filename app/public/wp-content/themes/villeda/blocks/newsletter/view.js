/**
 * villeda/newsletter — vanilla, no dependencies. Initialised per [data-vl-block="newsletter"].
 *
 * On submit the default action is always prevented: nothing is saved and no network request is made (the real subscription comes
 * later; owner decision 3). The email is checked with the browser's constraint validation (type="email" + required); the message
 * (Spanish) goes to the form's polite live region, which is shown while it has a message. An invalid email keeps focus in the field.
 */
( function () {
	'use strict';

	var INVALID = 'Escribe un correo válido.';
	var THANKS = '¡Gracias! Te escribiremos con las próximas novedades.';

	function init( block ) {
		var form = block.querySelector( 'form.vl-newsletter__form' );
		var input = form && form.querySelector( 'input[type="email"]' );
		var status = form && form.querySelector( '[role="status"]' );
		if ( ! input || ! status ) {
			return;
		}
		// Our message replaces the browser's bubble.
		form.noValidate = true;

		function say( text ) {
			status.textContent = text;
			// Visible while it holds a message (same style as the note); hidden for assistive-tech-only use when empty.
			status.className = text ? 'vl-newsletter__note' : 'vl-sr';
		}

		input.addEventListener( 'input', function () {
			if ( input.getAttribute( 'aria-invalid' ) === 'true' && input.checkValidity() && input.value.trim() !== '' ) {
				input.removeAttribute( 'aria-invalid' );
				say( '' );
			}
		} );

		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			if ( input.value.trim() === '' || ! input.checkValidity() ) {
				input.setAttribute( 'aria-invalid', 'true' );
				say( INVALID );
				input.focus();
				return;
			}
			input.removeAttribute( 'aria-invalid' );
			form.reset();
			say( THANKS );
		} );
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="newsletter"]' ), init );
}() );
