<?php
/**
 * Demo guard: on only where the option `villeda_demo_protect` is 1 (the SiteGround demo). Off on Local and on a real site.
 *
 * - AI crawlers, AI fetch tools and scripted fetchers that say who they are get 403 on every request (pages, REST, feeds),
 *   before WordPress renders anything. A person in a normal browser, and link previews (WhatsApp, Facebook, …), get in.
 * - Every response is no-store, so a page cache (SiteGround's) never serves a page without running this check.
 * - robots.txt names the AI crawlers; pages carry `noai, noimageai`.
 * - Front end: the authorship notice (option `villeda_demo_notice`) under the footer, and a deterrent that blocks the
 *   context menu, the view-source / save / developer-tools shortcuts and image dragging. A deterrent only: the browser
 *   still receives the code (view-source: in the address bar cannot be blocked by any site). Not for administrators.
 *
 * - The footer's legal line becomes the demo's own (option `villeda_demo_footer`) instead of Villeda's copyright.
 *
 * Turn on:  wp option update villeda_demo_protect 1 && wp option update villeda_demo_notice '…' && wp option update villeda_demo_footer '…'
 * Turn off: wp option delete villeda_demo_protect
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

/**
 * Whether the demo guard is on.
 *
 * @return bool
 */
function villeda_core_demo_protected() {
	return (bool) get_option( 'villeda_demo_protect' );
}

/**
 * User-agent fragments (lowercase) of AI crawlers, AI fetch tools and scripted fetchers.
 *
 * @return string[]
 */
function villeda_core_demo_blocked_agents() {
	return array(
		// AI crawlers and AI assistants fetching a page for a user.
		'gptbot', 'chatgpt', 'oai-searchbot', 'openai', 'claudebot', 'claude-user', 'claude-searchbot', 'claude-web', 'anthropic',
		'perplexity', 'ccbot', 'google-extended', 'googleother', 'bytespider', 'amazonbot', 'applebot-extended', 'meta-externalagent',
		'meta-externalfetcher', 'facebookbot', 'diffbot', 'cohere', 'youbot', 'ai2bot', 'duckassistbot', 'mistral', 'timpibot',
		'imagesiftbot', 'omgili', 'petalbot', 'firecrawl', 'jina', 'apify', 'crawl4ai', 'scrapy', 'scraper',
		// Scripted fetchers and automated browsers (what most AI agents and copy tools use when they don't say who they are).
		'python-requests', 'python-urllib', 'python-httpx', 'aiohttp', 'httpx', 'go-http-client', 'node-fetch', 'axios', 'undici',
		'curl/', 'wget', 'libwww', 'okhttp', 'java/', 'headlesschrome', 'phantomjs', 'puppeteer', 'playwright', 'selenium', 'httrack',
	);
}

/**
 * User-agent fragments (lowercase) that are always let in: WordPress's own loopback and cron, the host, link previews.
 *
 * @return string[]
 */
function villeda_core_demo_allowed_agents() {
	return array( 'wordpress/', 'siteground', 'whatsapp', 'facebookexternalhit', 'twitterbot', 'linkedinbot', 'slackbot', 'telegrambot', 'skypeuripreview', 'discordbot' );
}

/**
 * Whether this user agent is turned away.
 *
 * @param string $agent The User-Agent header.
 * @return bool
 */
function villeda_core_demo_is_blocked_agent( $agent ) {
	$agent = strtolower( trim( $agent ) );
	if ( '' === $agent ) {
		return true;
	}
	foreach ( villeda_core_demo_allowed_agents() as $ok ) {
		if ( false !== strpos( $agent, $ok ) ) {
			return false;
		}
	}
	foreach ( villeda_core_demo_blocked_agents() as $bad ) {
		if ( false !== strpos( $agent, $bad ) ) {
			return true;
		}
	}
	return false;
}

add_action(
	'plugins_loaded',
	function () {
		if ( ! villeda_core_demo_protected() || ( defined( 'WP_CLI' ) && WP_CLI ) || wp_doing_cron() ) {
			return;
		}
		nocache_headers(); // every response, so no page cache answers without this check
		$agent = isset( $_SERVER['HTTP_USER_AGENT'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_USER_AGENT'] ) ) : '';
		if ( villeda_core_demo_is_blocked_agent( $agent ) ) {
			status_header( 403 );
			header( 'Content-Type: text/plain; charset=utf-8' );
			header( 'X-Robots-Tag: noindex, nofollow, noai, noimageai' );
			echo 'Acceso restringido.';
			exit;
		}
	},
	1
);

add_filter(
	'robots_txt',
	function ( $output ) {
		if ( ! villeda_core_demo_protected() ) {
			return $output;
		}
		$rules = '';
		foreach ( array( 'GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai', 'PerplexityBot', 'Perplexity-User', 'CCBot', 'Google-Extended', 'Bytespider', 'Amazonbot', 'Applebot-Extended', 'meta-externalagent', 'FacebookBot', 'Diffbot', 'cohere-ai', 'YouBot', 'AI2Bot', 'DuckAssistBot' ) as $bot ) {
			$rules .= "User-agent: {$bot}\nDisallow: /\n\n";
		}
		return $rules . $output;
	}
);

// The footer's legal line: the demo is a proposal, not Villeda's own site (option villeda_demo_footer).
add_filter(
	'villeda_footer_legal_owner',
	function ( $owner ) {
		$demo = villeda_core_demo_protected() ? (string) get_option( 'villeda_demo_footer', '' ) : '';
		return '' !== $demo ? $demo : $owner;
	}
);

add_filter(
	'wp_robots',
	function ( $robots ) {
		if ( villeda_core_demo_protected() ) {
			$robots['noai']      = true;
			$robots['noimageai'] = true;
		}
		return $robots;
	}
);

add_action(
	'wp_footer',
	function () {
		if ( ! villeda_core_demo_protected() ) {
			return;
		}
		$notice = (string) get_option( 'villeda_demo_notice', '' );
		if ( '' !== $notice ) {
			echo '<p class="vl-demo-notice" style="margin:0;padding:1rem 1.5rem;background:#1F1D1A;color:#E9DFD3;font:400 .75rem/1.5 var(--wp--preset--font-family--manrope, system-ui, sans-serif);letter-spacing:.04em;text-align:center">' . esc_html( $notice ) . '</p>';
			echo '<style>@media (max-width:640px){.vl-demo-notice{padding-bottom:5.5rem!important}}</style>';
		}
		if ( current_user_can( 'manage_options' ) ) {
			return; // the owner can still inspect the site
		}
		?>
<script data-vl-demo-guard>
( function () {
	var field = function ( t ) { return t && t.closest && t.closest( 'input, textarea, select, [contenteditable]' ); };
	document.addEventListener( 'contextmenu', function ( e ) { if ( ! field( e.target ) ) { e.preventDefault(); } } );
	document.addEventListener( 'dragstart', function ( e ) { if ( e.target && 'IMG' === e.target.tagName ) { e.preventDefault(); } } );
	document.addEventListener( 'keydown', function ( e ) {
		var k = ( e.key || '' ).toLowerCase(), mod = e.ctrlKey || e.metaKey;
		if ( 'f12' === k || ( mod && ( 'u' === k || 's' === k ) ) || ( mod && ( e.shiftKey || e.altKey ) && ( 'i' === k || 'j' === k || 'c' === k || 'u' === k ) ) ) {
			e.preventDefault();
			e.stopPropagation();
		}
	}, true );
}() );
</script>
		<?php
	},
	100
);
