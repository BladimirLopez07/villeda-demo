<?php
/**
 * Staff portal (/portal/): the page is never indexed and never cached (it shows appointment data to signed-in staff).
 *
 * @package villeda
 */

/**
 * Whether the current request is the portal page.
 *
 * @return bool
 */
function villeda_is_portal() {
	return is_page( 'portal' );
}

add_filter(
	'wp_robots',
	static function ( $robots ) {
		if ( villeda_is_portal() ) {
			$robots['noindex']  = true;
			$robots['nofollow'] = true;
		}
		return $robots;
	}
);

add_action(
	'template_redirect',
	static function () {
		if ( ! villeda_is_portal() ) {
			return;
		}
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		nocache_headers();
		header( 'Cache-Control: no-store, no-cache, must-revalidate, max-age=0, private' );
		header( 'X-Robots-Tag: noindex, nofollow' );
	}
);
