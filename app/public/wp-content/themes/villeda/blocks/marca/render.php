<?php
/**
 * Marca block (villeda/marca): the /marca/<marca>/ archive from the Marca board (design/Marca.dc.html, MarcaMobile.dc.html) for
 * the queried `pa_marca` term (templates/taxonomy-pa_marca.html): brand hero with its three facts, "La casa", "Encuentra tu
 * <Marca>" (tiles are the real categories of the brand's watches and link to the catalog filtered by brand), "Relojes <Marca>"
 * (the shared product cards of inc/product-card.php; the board's filter chips are links to the filtered catalog), the visit
 * banner with the stores that carry the brand, and the dock's WhatsApp message with the brand. A brand without watches shows
 * an empty state (WhatsApp with the brand) instead of the tiles and the grid. Text of the brand: block attribute `brands`
 * (the board's Longines) or the general defaults, which use {marca}. Only the board's Longines copy is real; the rest is
 * bracketed as on the board (HANDOFF §7). No behaviour besides the product cards (view.js).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_term = get_queried_object();
if ( ! function_exists( 'wc_get_products' ) || ! $villeda_term instanceof WP_Term || 'pa_marca' !== $villeda_term->taxonomy ) {
	return;
}

$villeda_a     = $attributes;
$villeda_name  = $villeda_term->name;
$villeda_slug  = $villeda_term->slug;
$villeda_em    = array( 'em' => array() );
$villeda_shop  = wc_get_page_permalink( 'shop' );
// Text with {marca} / {tienda} filled in; the brand name is escaped here, the template goes through the caller's escaping.
$villeda_fill  = function ( $tpl, $vars ) {
	return strtr( (string) $tpl, $vars );
};
$villeda_plain = array( '{marca}' => $villeda_name );

// The brand's own copy, else the general one.
$villeda_own = array();
foreach ( (array) $villeda_a['brands'] as $villeda_b ) {
	if ( isset( $villeda_b['slug'] ) && $villeda_b['slug'] === $villeda_slug ) {
		$villeda_own = (array) $villeda_b;
		break;
	}
}
$villeda_copy = array(
	'lead'        => $villeda_own['lead'] ?? $villeda_fill( $villeda_a['defaultLead'], $villeda_plain ),
	'year'        => $villeda_own['year'] ?? $villeda_a['defaultYear'],
	'yearNote'    => $villeda_own['yearNote'] ?? $villeda_a['defaultYearNote'],
	'country'     => $villeda_own['country'] ?? $villeda_a['defaultCountry'],
	'countryNote' => $villeda_own['countryNote'] ?? $villeda_a['defaultCountryNote'],
	'storyTitle'  => $villeda_own['storyTitle'] ?? $villeda_a['defaultStoryTitle'],
	'story'       => $villeda_own['story'] ?? $villeda_fill( $villeda_a['defaultStory'], $villeda_plain ),
	'storyNote'   => $villeda_own['storyNote'] ?? $villeda_a['defaultStoryNote'],
);

// The brand's watches (the catalog's own query, so the same rules: published watches).
$villeda_state    = array( 'marca' => array( $villeda_slug ), 'genero' => array(), 'categoria' => array(), 'precio' => '', 'pmin' => null, 'pmax' => null, 'orden' => 'rel', 'q' => '', 'pagina' => 20 );
$villeda_result   = villeda_catalog_query( $villeda_state );
$villeda_all      = $villeda_result['products'];
$villeda_total    = $villeda_result['total'];
$villeda_shown    = array_slice( $villeda_all, 0, VILLEDA_CATALOG_PER_PAGE );
$villeda_all_url  = villeda_catalog_url( array( 'marca' => array( $villeda_slug ) ) );

// Categories of those watches: genders first, then the styles by how many watches they have. First watch's image per category.
$villeda_cats = array();
foreach ( $villeda_all as $villeda_p ) {
	foreach ( wp_get_post_terms( $villeda_p->get_id(), 'product_cat' ) as $villeda_t ) {
		if ( 'relojes' === $villeda_t->slug ) {
			continue;
		}
		if ( ! isset( $villeda_cats[ $villeda_t->slug ] ) ) {
			$villeda_cats[ $villeda_t->slug ] = array( 'name' => $villeda_t->name, 'n' => 0, 'img' => (int) $villeda_p->get_image_id() );
		}
		++$villeda_cats[ $villeda_t->slug ]['n'];
	}
}
uksort(
	$villeda_cats,
	function ( $x, $y ) use ( $villeda_cats ) {
		$gx = in_array( $x, array( 'hombre', 'mujer' ), true ) ? 0 : 1;
		$gy = in_array( $y, array( 'hombre', 'mujer' ), true ) ? 0 : 1;
		return array( $gx, -$villeda_cats[ $x ]['n'], $x ) <=> array( $gy, -$villeda_cats[ $y ]['n'], $y );
	}
);
$villeda_cat_url = function ( $slug ) use ( $villeda_slug ) {
	return villeda_catalog_url( array( 'marca' => array( $villeda_slug ), ( in_array( $slug, array( 'hombre', 'mujer' ), true ) ? 'genero' : 'categoria' ) => array( $slug ) ) );
};
$villeda_tiles = array_slice( $villeda_cats, 0, 4, true );
$villeda_chips = array_filter(
	$villeda_cats,
	function ( $slug ) {
		return in_array( $slug, array( 'hombre', 'mujer', 'automaticos' ), true );
	},
	ARRAY_FILTER_USE_KEY
);

// Stores that carry the brand: the stores any of its watches is available at (no availability map = every store).
$villeda_stores = array();
if ( function_exists( 'villeda_core_product_store_state' ) ) {
	foreach ( get_posts( array( 'post_type' => 'vl_store', 'post_status' => 'publish', 'numberposts' => -1, 'orderby' => 'menu_order title', 'order' => 'ASC' ) ) as $villeda_s ) {
		$villeda_has = ! $villeda_all;
		foreach ( $villeda_all as $villeda_p ) {
			if ( '' !== villeda_core_product_store_state( $villeda_p->get_id(), $villeda_s->post_name ) ) {
				$villeda_has = true;
				break;
			}
		}
		if ( $villeda_has ) {
			$villeda_stores[] = $villeda_s->post_title;
		}
	}
}
$villeda_all_stores = function_exists( 'villeda_core_product_store_state' ) ? count( get_posts( array( 'post_type' => 'vl_store', 'post_status' => 'publish', 'numberposts' => -1, 'fields' => 'ids' ) ) ) : 0;
// Banner and third fact: one store by name, two or three by names, all of them as "nuestras tiendas", else how many.
$villeda_n_stores = count( $villeda_stores );
$villeda_store_fact = $villeda_n_stores ? ( 1 === $villeda_n_stores ? $villeda_stores[0] : $villeda_n_stores . ' tiendas' ) : '';
if ( 0 === $villeda_n_stores || $villeda_n_stores === $villeda_all_stores ) {
	$villeda_store_cta = $villeda_a['ctaAllStores'];
} elseif ( $villeda_n_stores <= 3 ) {
	$villeda_store_cta = 2 === $villeda_n_stores ? $villeda_stores[0] . ' y ' . $villeda_stores[1] : $villeda_stores[0] . ', ' . $villeda_stores[1] . ' y ' . $villeda_stores[2];
} else {
	$villeda_store_cta = $villeda_fill( $villeda_a['ctaSomeStores'], array( '{n}' => $villeda_n_stores ) );
}

$villeda_wa_msg = $villeda_fill( $villeda_a['waMessage'], $villeda_plain );
add_filter(
	'villeda_dock_whatsapp_url',
	function () use ( $villeda_wa_msg ) {
		return villeda_wa_url( $villeda_wa_msg );
	}
);

$villeda_esc_name = array( '{marca}' => esc_html( $villeda_name ) );
$villeda_wrapper  = get_block_wrapper_attributes( array( 'data-vl-block' => 'marca' ) );
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--split vl-on-dark" data-vl-block="banner-marca">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <div class="vl-page-hero__copy">
      <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li><a href="<?php echo esc_url( $villeda_shop ); ?>">Relojes</a></li><li aria-current="page"><?php echo esc_html( $villeda_name ); ?></li></ol></nav>
      <h1 class="vl-brand-hero__name vl-fade-in"><?php echo esc_html( $villeda_name ); ?></h1>
      <p class="vl-lead"><?php echo esc_html( $villeda_copy['lead'] ); ?></p>
      <div class="vl-brand-facts"><div><b><?php echo esc_html( $villeda_copy['year'] ); ?></b><span class="vl-meta" style="color: #CFBFB0"><?php echo esc_html( $villeda_copy['yearNote'] ); ?></span></div><div><b><?php echo esc_html( $villeda_copy['country'] ); ?></b><span class="vl-meta" style="color: #CFBFB0"><?php echo esc_html( $villeda_copy['countryNote'] ); ?></span></div><?php if ( $villeda_all && '' !== $villeda_store_fact ) : ?><div><b><?php echo esc_html( $villeda_store_fact ); ?></b><span class="vl-meta" style="color: #CFBFB0"><?php echo esc_html( $villeda_a['storeNote'] ); ?></span></div><?php endif; ?></div>
    </div>
    <div class="vl-page-hero__media"><img src="<?php echo villeda_block_image_src( $villeda_a['heroImage'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_a['heroImage']['alt'] ?? '' ); ?>"><span class="vl-page-hero__frame" aria-hidden="true"></span></div>
  </div>
</section>
<section class="vl-section" data-vl-block="historia-marca">
  <div class="vl-container vl-container--wide vl-grid-2" style="align-items: start">
    <div class="vl-stack vl-reveal"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['storyEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo $villeda_fill( wp_kses( $villeda_copy['storyTitle'], $villeda_em ), $villeda_esc_name ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- kses'd template, brand name escaped. ?></h2></div>
    <div class="vl-stack vl-reveal"><p class="vl-lead"><?php echo esc_html( $villeda_copy['story'] ); ?></p><p class="vl-meta"><?php echo esc_html( $villeda_copy['storyNote'] ); ?></p></div>
  </div>
</section>
<?php if ( $villeda_all ) : ?>
<section class="vl-section vl-section--sand" data-vl-block="colecciones">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['collectionsEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_fill( $villeda_a['collectionsTitle'], $villeda_plain ) ); ?></h2></div></div>
    <div class="vl-collections vl-stagger">
<?php foreach ( $villeda_tiles as $villeda_cslug => $villeda_c ) : ?>
      <a class="vl-tile" href="<?php echo esc_url( $villeda_cat_url( $villeda_cslug ) ); ?>"><div class="vl-media vl-media--4x5"><?php echo $villeda_c['img'] ? wp_get_attachment_image( $villeda_c['img'], 'large', false, array( 'alt' => $villeda_name . ' · ' . $villeda_c['name'] ) ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress core markup. ?></div><div class="vl-tile__body"><h3 class="vl-h3"><?php echo esc_html( $villeda_c['name'] ); ?></h3><span class="vl-meta"><?php echo esc_html( $villeda_c['n'] . ( 1 === $villeda_c['n'] ? ' reloj' : ' relojes' ) ); ?></span></div></a>
<?php endforeach; ?>
    </div>
  </div>
</section>
<section class="vl-section" data-vl-block="carrusel-productos">
  <div class="vl-container vl-container--wide">
    <div class="vl-section-head"><div><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['productsEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_fill( $villeda_a['productsTitle'], $villeda_plain ) ); ?></h2></div><?php if ( $villeda_chips ) : ?><div class="vl-row"><a class="vl-chip is-active" href="<?php echo esc_url( get_term_link( $villeda_term ) ); ?>" aria-current="page"><?php echo esc_html( $villeda_a['allLabel'] ); ?></a><?php foreach ( $villeda_chips as $villeda_cslug => $villeda_c ) : ?><a class="vl-chip" href="<?php echo esc_url( $villeda_cat_url( $villeda_cslug ) ); ?>"><?php echo esc_html( $villeda_c['name'] ); ?></a><?php endforeach; ?></div><?php endif; ?></div>
    <ul class="vl-product-grid products"><?php foreach ( $villeda_shown as $villeda_p ) { villeda_product_card( $villeda_p ); } ?></ul>
    <div style="display: flex; justify-content: center; margin-top: var(--wp--preset--spacing--50)"><a class="vl-btn vl-btn--secondary" href="<?php echo esc_url( $villeda_all_url ); ?>"><?php echo esc_html( $villeda_fill( $villeda_a['moreLabel'], $villeda_plain ) ); ?></a></div>
  </div>
</section>
<section class="vl-section" style="padding-top: 0" data-vl-block="banner-cta-visita"><div class="vl-container vl-container--wide"><div class="vl-cta-band vl-on-dark"><div class="vl-stack"><p class="vl-eyebrow"><?php echo esc_html( $villeda_a['ctaEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_fill( $villeda_a['ctaTitle'], array( '{marca}' => $villeda_name, '{tienda}' => $villeda_store_cta ) ) ); ?></h2><p style="color: #CFBFB0"><?php echo esc_html( $villeda_a['ctaText'] ); ?></p></div><a class="vl-btn vl-btn--light" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a></div></div></section>
<?php else : ?>
<section class="vl-section" data-vl-block="marca-vacia">
  <div class="vl-container vl-container--wide">
    <div class="vl-state vl-brand-empty" style="padding-block: 3rem"><h2 class="vl-h3"><?php echo esc_html( $villeda_fill( $villeda_a['emptyTitle'], $villeda_plain ) ); ?></h2><p class="vl-meta"><?php echo esc_html( $villeda_a['emptyText'] ); ?></p><div class="vl-row" style="justify-content: center"><a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( villeda_wa_url( $villeda_wa_msg ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['emptyWaLabel'] ); ?></a><a class="vl-btn vl-btn--secondary" href="<?php echo esc_url( $villeda_shop ); ?>"><?php echo esc_html( $villeda_a['emptyAllLabel'] ); ?></a></div></div>
  </div>
</section>
<?php endif; ?>
</div>
