<?php
/**
 * Villeda theme functions.
 *
 * @package villeda
 */

add_action(
	'after_setup_theme',
	function () {
		add_theme_support( 'editor-styles' );
		add_theme_support( 'woocommerce' );
	}
);

// The theme styles the shop itself: don't print WooCommerce's general/layout/smallscreen CSS.
add_filter( 'woocommerce_enqueue_styles', '__return_empty_array' );

/**
 * A REST nonce for a form on this page. The page must then not be page-cached: a cache (SiteGround's dynamic cache) would
 * keep serving the nonce after it expires (12-24 h) and every form would answer 403. So it also sends no-cache headers.
 *
 * @return string
 */
function villeda_rest_nonce() {
	if ( ! headers_sent() ) {
		nocache_headers();
	}
	return wp_create_nonce( 'wp_rest' );
}

require_once __DIR__ . '/inc/product-card.php';
require_once __DIR__ . '/inc/showcase.php';
require_once __DIR__ . '/inc/catalog.php';
require_once __DIR__ . '/inc/shop-ui.php';
require_once __DIR__ . '/inc/portal.php';
require_once __DIR__ . '/inc/checkout.php';
require_once __DIR__ . '/inc/account.php';

add_action( 'init', 'villeda_register_styles', 9 );

/**
 * Cache busting: every CSS and JS file of this theme and of villeda-core gets `ver=<file modification time>`, so a deploy
 * (git archive sets each file's time to its commit) makes browsers fetch the new copy. With a fixed version (the theme's
 * 0.1.0) visitors kept stale styles after a fix (owner report 2026-12-07).
 *
 * @param string $src Asset URL.
 * @return string
 */
function villeda_asset_src_ver( $src ) {
	static $roots = null;
	if ( null === $roots ) {
		$roots = array(
			get_theme_file_uri() => get_theme_file_path(),
			plugins_url( 'villeda-core' ) => WP_PLUGIN_DIR . '/villeda-core',
		);
	}
	$path_only = strtok( (string) $src, '?' );
	foreach ( $roots as $url => $dir ) {
		$url = set_url_scheme( $url, wp_parse_url( $path_only, PHP_URL_SCHEME ) ?: null );
		if ( 0 === strpos( $path_only, $url ) ) {
			$file = $dir . substr( $path_only, strlen( $url ) );
			if ( is_file( $file ) ) {
				return add_query_arg( 'ver', (string) filemtime( $file ), remove_query_arg( 'ver', $src ) );
			}
		}
	}
	return $src;
}
add_filter( 'style_loader_src', 'villeda_asset_src_ver', 20 );
add_filter( 'script_loader_src', 'villeda_asset_src_ver', 20 );

/**
 * Register the global stylesheets in every context (front end, editor, REST), so block styles
 * that depend on `villeda-base` can always resolve it.
 */
function villeda_register_styles() {
	$ver = wp_get_theme()->get( 'Version' );
	wp_register_style( 'villeda-base', get_theme_file_uri( 'assets/css/base.css' ), array(), $ver );
	// Hand-written accessibility additions (not from the design CSS); see the file header.
	wp_register_style( 'villeda-a11y', get_theme_file_uri( 'assets/css/a11y.css' ), array( 'villeda-base' ), $ver );
	// Product cards' behaviour (wishlist hearts, quick view), shared by the carousel and the catalog view scripts.
	wp_register_script( 'villeda-product-cards', get_theme_file_uri( 'assets/js/product-cards.js' ), array(), $ver, array( 'in_footer' => true ) );
}

add_action( 'wp_enqueue_scripts', 'villeda_enqueue_assets' );

/**
 * Enqueue the base stylesheet (and the a11y additions after it) on the front end.
 */
function villeda_enqueue_assets() {
	wp_enqueue_style( 'villeda-base' );
	wp_enqueue_style( 'villeda-a11y' );
}

add_action( 'enqueue_block_assets', 'villeda_enqueue_editor_assets' );

/**
 * Same stylesheets in the editor canvas iframe (_wp_get_iframed_editor_assets() collects what
 * enqueue_block_assets enqueues). The front end is handled by villeda_enqueue_assets().
 */
function villeda_enqueue_editor_assets() {
	if ( is_admin() ) {
		wp_enqueue_style( 'villeda-base' );
		wp_enqueue_style( 'villeda-a11y' );
	}
}

add_action( 'init', 'villeda_enqueue_block_styles' );

/**
 * Attach per-block stylesheets (assets/css/blocks/<slug>.css) to their blocks.
 * WordPress loads each one only on pages that render the block.
 */
function villeda_enqueue_block_styles() {
	$styles = array(
		'villeda/header' => array( 'header', 'mega-menu' ),
		'villeda/footer' => array( 'footer' ),
		'villeda/banner-cookies' => array( 'banner-cookies' ),
		'villeda/hero-editorial' => array( 'hero-editorial' ),
		'villeda/categorias-visuales' => array( 'categorias-visuales' ),
		'villeda/carrusel-marcas' => array( 'carrusel-marcas' ),
		'villeda/banner-cta-visita' => array( 'banner-cta-visita' ),
		'villeda/joyeria-material' => array( 'joyeria-material' ),
		'villeda/boda-emocional' => array( 'boda-emocional' ),
		'villeda/carrusel-productos' => array( 'carrusel-productos', 'tarjeta-producto' ),
		'villeda/guia-regalos' => array( 'guia-regalos' ),
		'villeda/historia-breve' => array( 'historia-breve' ),
		'villeda/sellos-confianza' => array( 'sellos-confianza' ),
		'villeda/tarjetas-tiendas' => array( 'tarjetas-tiendas' ),
		'villeda/visto-en-redes' => array( 'visto-en-redes' ),
		'villeda/newsletter' => array( 'newsletter' ),
		'villeda/dock-movil' => array( 'dock-movil', 'chatbot' ),
		'villeda/catalogo' => array( 'hero-pagina', 'buscador', 'catalogo', 'tarjeta-producto', 'estados' ),
		'villeda/ficha-producto' => array( 'ficha-producto', 'especificaciones', 'tarjeta-producto', 'producto-agotado' ),
		'villeda/carrito' => array( 'carrito', 'tarjeta-producto', 'estados' ),
		'villeda/checkout' => array( 'checkout', 'carrito', 'agendar-cita', 'tarjeta-producto', 'estados' ),
		'villeda/agendar-cita' => array( 'hero-pagina', 'agendar-cita', 'buscador', 'tarjeta-producto', 'estados' ),
		'villeda/tiendas' => array( 'hero-pagina', 'tarjetas-tiendas', 'banner-cta-visita' ),
		'villeda/joyeria' => array( 'hero-pagina', 'como-comprar-joyeria', 'joyeria-material', 'tarjeta-joya', 'carrusel-productos', 'tarjeta-producto', 'banner-cta-visita' ),
		'villeda/boda-y-compromiso' => array( 'hero-pagina', 'recorrido-pasos', 'categorias-visuales', 'tarjeta-joya', 'carrusel-productos', 'tarjeta-producto', 'guia-diamantes', 'agendar-cita', 'acordeon-faq' ),
		'villeda/regalos' => array( 'hero-pagina', 'regalos-presupuesto', 'regalos-persona', 'carrusel-productos', 'tarjeta-producto', 'sellos-confianza' ),
		'villeda/historia' => array( 'hero-pagina', 'linea-de-tiempo', 'mision-vision-valores', 'equipo', 'cita-editorial', 'banner-cta-visita' ),
		'villeda/servicios' => array( 'hero-pagina', 'servicios', 'recorrido-pasos', 'banner-cta-visita' ),
		'villeda/marca' => array( 'hero-pagina', 'banner-marca', 'colecciones', 'carrusel-productos', 'tarjeta-producto', 'banner-cta-visita', 'estados' ),
		'villeda/estado-404' => array( 'buscador', 'estado-404', 'estados' ),
		'villeda/faq' => array( 'hero-pagina', 'buscador', 'acordeon-faq', 'contacto', 'agendar-cita' ),
		'villeda/portal' => array( 'portal-asesores', 'estados' ),
		'villeda/mi-cuenta' => array( 'hero-pagina', 'mi-cuenta', 'carrito', 'tarjeta-producto', 'checkout', 'estados', 'tarjetas-tiendas' ),
	);
	// Hand-written (not ported from the design CSS): spacing for WooCommerce's own account forms (blocks/mi-cuenta).
	wp_enqueue_block_style(
		'villeda/mi-cuenta',
		array(
			'handle' => 'villeda-wc-account',
			'src'    => get_theme_file_uri( 'assets/css/wc-account.css' ),
			'path'   => get_theme_file_path( 'assets/css/wc-account.css' ),
			'ver'    => wp_get_theme()->get( 'Version' ),
			'deps'   => array( 'villeda-base' ),
		)
	);
	// Hand-written: what the Chatbot and ChatMobile boards leave out (floating panel, full-screen phone layout, states; blocks/dock-movil).
	wp_enqueue_block_style(
		'villeda/dock-movil',
		array(
			'handle' => 'villeda-chatbot-extra',
			'src'    => get_theme_file_uri( 'assets/css/chatbot-extra.css' ),
			'path'   => get_theme_file_path( 'assets/css/chatbot-extra.css' ),
			'ver'    => wp_get_theme()->get( 'Version' ),
			'deps'   => array( 'villeda-base' ),
		)
	);
	// Hand-written: what the Staff boards leave out (gate card, live region, date stepper, extra statuses; blocks/portal).
	wp_enqueue_block_style(
		'villeda/portal',
		array(
			'handle' => 'villeda-portal-extra',
			'src'    => get_theme_file_uri( 'assets/css/portal-asesores-extra.css' ),
			'path'   => get_theme_file_path( 'assets/css/portal-asesores-extra.css' ),
			'ver'    => wp_get_theme()->get( 'Version' ),
			'deps'   => array( 'villeda-base' ),
		)
	);
	foreach ( $styles as $block_name => $slugs ) {
		foreach ( $slugs as $slug ) {
			wp_enqueue_block_style(
				$block_name,
				array(
					'handle' => 'villeda-block-' . $slug,
					'src'    => get_theme_file_uri( "assets/css/blocks/{$slug}.css" ),
					'path'   => get_theme_file_path( "assets/css/blocks/{$slug}.css" ),
					'ver'    => wp_get_theme()->get( 'Version' ),
					'deps'   => array( 'villeda-base' ),
				)
			);
		}
	}
}

add_action( 'init', 'villeda_register_blocks' );

/**
 * Register the theme's dynamic blocks (blocks/<name>/block.json).
 */
function villeda_register_blocks() {
	register_block_type( __DIR__ . '/blocks/header' );
	register_block_type( __DIR__ . '/blocks/footer' );
	register_block_type( __DIR__ . '/blocks/hero-editorial' );
	register_block_type( __DIR__ . '/blocks/categorias-visuales' );
	register_block_type( __DIR__ . '/blocks/carrusel-marcas' );
	register_block_type( __DIR__ . '/blocks/banner-cta-visita' );
	register_block_type( __DIR__ . '/blocks/joyeria-material' );
	register_block_type( __DIR__ . '/blocks/boda-emocional' );
	register_block_type( __DIR__ . '/blocks/carrusel-productos' );
	register_block_type( __DIR__ . '/blocks/guia-regalos' );
	register_block_type( __DIR__ . '/blocks/historia-breve' );
	register_block_type( __DIR__ . '/blocks/sellos-confianza' );
	register_block_type( __DIR__ . '/blocks/tarjetas-tiendas' );
	register_block_type( __DIR__ . '/blocks/visto-en-redes' );
	register_block_type( __DIR__ . '/blocks/newsletter' );
	register_block_type( __DIR__ . '/blocks/dock-movil' );
	register_block_type( __DIR__ . '/blocks/catalogo' );
	register_block_type( __DIR__ . '/blocks/ficha-producto' );
	register_block_type( __DIR__ . '/blocks/carrito' );
	register_block_type( __DIR__ . '/blocks/checkout' );
	register_block_type( __DIR__ . '/blocks/mi-cuenta' );
	register_block_type( __DIR__ . '/blocks/agendar-cita' );
	register_block_type( __DIR__ . '/blocks/tiendas' );
	register_block_type( __DIR__ . '/blocks/joyeria' );
	register_block_type( __DIR__ . '/blocks/boda-y-compromiso' );
	register_block_type( __DIR__ . '/blocks/regalos' );
	register_block_type( __DIR__ . '/blocks/historia' );
	register_block_type( __DIR__ . '/blocks/servicios' );
	register_block_type( __DIR__ . '/blocks/faq' );
	register_block_type( __DIR__ . '/blocks/marca' );
	register_block_type( __DIR__ . '/blocks/estado-404' );
	register_block_type( __DIR__ . '/blocks/banner-cookies' );
	register_block_type( __DIR__ . '/blocks/portal' );
}

/**
 * Escaped URL of a block link attribute: site-relative paths ("/relojes/") go through home_url().
 *
 * @param string $url Stored URL.
 * @return string
 */
function villeda_block_url( $url ) {
	$url = (string) $url;
	return esc_url( 0 === strpos( $url, '/' ) ? home_url( $url ) : $url );
}

/**
 * Escaped src of a block image attribute { id, url, alt }: a media-library image (id > 0) uses its attachment URL;
 * otherwise a theme-relative path ("assets/img/x.svg", the board's image defaults) goes through get_theme_file_uri(),
 * a site-relative one ("/wp-content/...") through home_url(), an absolute URL stays as is.
 *
 * @param mixed $image Image attribute value.
 * @return string
 */
function villeda_block_image_src( $image ) {
	$image = is_array( $image ) ? $image : array();
	$id    = (int) ( $image['id'] ?? 0 );
	$url   = $id ? (string) wp_get_attachment_url( $id ) : '';
	if ( '' === $url ) {
		$url = (string) ( $image['url'] ?? '' );
		if ( '' !== $url && 0 === strpos( $url, '/' ) ) {
			$url = home_url( $url );
		} elseif ( '' !== $url && ! preg_match( '#^([a-z][a-z0-9+.-]*:)?//#i', $url ) ) {
			$url = get_theme_file_uri( $url );
		}
	}
	return esc_url( $url );
}

add_action( 'enqueue_block_editor_assets', 'villeda_enqueue_block_fields' );

/**
 * Shared editor script (assets/js/block-fields.js): server-side preview and sidebar fields generated from the
 * attributes of every dynamic villeda/* block that has no editor script of its own (header, footer, Home blocks).
 * The list of those blocks goes to the script as window.villedaBlockFieldsConfig.blocks.
 */
function villeda_enqueue_block_fields() {
	$managed = array();
	foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $name => $type ) {
		if ( 0 === strpos( $name, 'villeda/' ) && $type->is_dynamic() && empty( $type->editor_script_handles ) ) {
			$managed[] = $name;
		}
	}
	wp_enqueue_script(
		'villeda-block-fields',
		get_theme_file_uri( 'assets/js/block-fields.js' ),
		array( 'wp-blocks', 'wp-element', 'wp-components', 'wp-block-editor', 'wp-server-side-render', 'wp-hooks' ),
		wp_get_theme()->get( 'Version' ),
		true
	);
	wp_add_inline_script(
		'villeda-block-fields',
		'window.villedaBlockFieldsConfig = ' . wp_json_encode(
			array(
				'blocks'   => $managed,
				'themeUri' => trailingslashit( get_theme_file_uri() ),
			)
		) . ';',
		'before'
	);
}

add_filter( 'block_categories_all', 'villeda_block_categories' );

/**
 * "Villeda" inserter category for the Home blocks.
 *
 * @param array $categories Registered block categories.
 * @return array
 */
function villeda_block_categories( $categories ) {
	array_unshift(
		$categories,
		array(
			'slug'  => 'villeda',
			'title' => 'Villeda',
		)
	);
	return $categories;
}

// The header block prints the design's own skip link (<a class="vl-sr" href="#contenido">) as the
// first focusable element, so WordPress' automatic "Skip to content" link would be a duplicate.
// Both hooks must go: wp_enqueue_block_template_skip_link() is what unhooks the deprecated
// wp_footer fallback (which injects a link with JS), and get_the_block_template_html() skips the
// server-side link as soon as either hook is missing.
remove_action( 'wp_enqueue_scripts', 'wp_enqueue_block_template_skip_link' );
remove_action( 'wp_footer', 'the_block_template_skip_link' );

// Document title as on the board: "Inicio — Joyerías Villeda" on the front page, "<page> — <site>" elsewhere.
// The site name itself ("Joyerías Villeda") is database state, set by bin/setup/front-page.php.
add_filter( 'document_title_separator', 'villeda_title_separator' );

/**
 * Em dash between the page title and the site name.
 *
 * @return string
 */
function villeda_title_separator() {
	return '—';
}

add_filter( 'document_title_parts', 'villeda_title_parts' );

/**
 * On a static front page, "<front page title> — <site>" instead of WordPress' "<site> – <tagline>".
 *
 * @param array $parts Title parts (title, page, tagline, site).
 * @return array
 */
function villeda_title_parts( $parts ) {
	if ( is_front_page() && 'page' === get_option( 'show_on_front' ) && get_option( 'page_on_front' ) ) {
		$parts['title'] = get_the_title( (int) get_option( 'page_on_front' ) );
		$parts['site']  = get_bloginfo( 'name', 'display' );
		unset( $parts['tagline'] );
	}
	return $parts;
}

// Outside the shop (cart, checkout, account, product and archive pages) no page needs WooCommerce's front-end
// scripts or styles (and inside it, only its scripts; see below): the Home carousel is server-rendered with its own view.js. Dropping them also drops jQuery and the
// order-attribution/sourcebuster tracking cookies on those pages (flag 21). Shop pages keep everything.
add_action( 'wp_enqueue_scripts', 'villeda_drop_woocommerce_assets', 100 );
// Again at the start of wp_footer: the block notices enqueue wc-blocks-style on wp_head (printed late), and
// WooCommerce adds its wc_no_js footer script from the body_class filter.
add_action( 'wp_footer', 'villeda_drop_woocommerce_assets', 1 );

/**
 * Whether the current request is a WooCommerce page.
 *
 * @return bool
 */
function villeda_is_shop_page() {
	return function_exists( 'is_woocommerce' )
		&& ( is_woocommerce() || is_cart() || is_checkout() || is_account_page() );
}

/**
 * Dequeue WooCommerce's front-end assets outside the shop.
 */
function villeda_drop_woocommerce_assets() {
	if ( ! function_exists( 'is_woocommerce' ) ) {
		return;
	}
	// Styles: the theme styles WooCommerce's markup itself on every page (HANDOFF §4; the catalog, product, cart,
	// checkout and account pages are theme blocks over WooCommerce's classic handlers), so WooCommerce's stylesheets are
	// dropped everywhere (woocommerce-blocktheme restyled .single_add_to_cart_button, the summary and the cart layout).
	foreach ( array( 'wc-blocks-style', 'woocommerce-blocktheme', 'woocommerce-inline', 'select2' ) as $handle ) {
		wp_dequeue_style( $handle );
	}
	// selectWoo / select2 replace the native Departamento select with a widget that fails axe (no accessible name) and
	// isn't styled; the store sells in Guatemala only, so the native select (and no country/address switching) is enough.
	foreach ( array( 'selectWoo', 'select2', 'wc-country-select', 'wc-address-i18n' ) as $handle ) {
		wp_dequeue_script( $handle );
	}
	if ( is_cart() ) {
		// The theme's cart (blocks/carrito) posts plain forms to WooCommerce's handlers; WooCommerce's cart.js would take
		// over those submits and the remove links with AJAX meant for its own cart markup (and lose update_cart).
		wp_dequeue_script( 'wc-cart' );
	}
	if ( is_checkout() ) {
		// Same for the checkout: a plain POST to WooCommerce's checkout handler (blocks/checkout), not checkout.js's AJAX.
		wp_dequeue_script( 'wc-checkout' );
	}
	if ( villeda_is_shop_page() ) {
		return; // shop pages keep WooCommerce's scripts (add to cart, variations, order attribution)
	}
	foreach ( array( 'wc-add-to-cart', 'wc-jquery-blockui', 'wc-js-cookie', 'wc-order-attribution', 'woocommerce', 'sourcebuster-js' ) as $handle ) {
		wp_dequeue_script( $handle );
	}
	remove_action( 'wp_footer', 'wc_no_js' );
}

// WooCommerce has no es_GT translation on wordpress.org; on an es_GT site load its es_MX pack (the closest Latin American
// variant, installed with `bin/wp language plugin install woocommerce es_MX`; flag 30). Loaded at init 0, before WooCommerce
// registers its labels (init 5), so its labels come out in Spanish. Core keeps es_GT.
add_action( 'init', 'villeda_load_woocommerce_es_mx', 0 );

/**
 * Load WooCommerce's es_MX translation when the locale is es_GT and no es_GT file exists.
 */
function villeda_load_woocommerce_es_mx() {
	// No is_textdomain_loaded() guard: WooCommerce loads its domain before the theme (plugins_loaded), finds no es_GT
	// file and still counts as loaded. load_textdomain() merges the es_MX strings into it.
	if ( 'es_GT' !== determine_locale() ) {
		return;
	}
	$dir = WP_LANG_DIR . '/plugins/';
	if ( ! file_exists( $dir . 'woocommerce-es_GT.mo' ) && file_exists( $dir . 'woocommerce-es_MX.mo' ) ) {
		load_textdomain( 'woocommerce', $dir . 'woocommerce-es_MX.mo', 'es_GT' ); // registered under the site locale, where lookups happen
	}
}
