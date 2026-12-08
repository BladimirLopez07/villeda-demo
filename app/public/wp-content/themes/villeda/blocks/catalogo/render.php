<?php
/**
 * Catálogo block (villeda/catalogo): the /relojes/ page from the Catalogo board (design/Catalogo.dc.html): page hero with
 * search, filters, toolbar, active chips, product grid (inline visit banner after the sixth card), empty state, "Cargar
 * más" and the mobile filter drawer. State and query: inc/catalog.php (GET parameters, works without JS). Every control
 * joins one empty form (#vl-catalog-form, outside the grid) through the HTML `form` attribute, so the board's structure
 * stays as it is; the hidden `precio` keeps the current bucket, and the "Menos de Q5,000" chip (a submit button later in tree
 * order) overrides it when clicked. view.js: auto-submit, drawer, search suggestions, product cards.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'wc_get_products' ) ) {
	return;
}

$villeda_a      = $attributes;
$villeda_state  = villeda_catalog_state();
$villeda_result = villeda_catalog_query( $villeda_state );
$villeda_facets = villeda_catalog_facets();
$villeda_chips  = villeda_catalog_chips( $villeda_state, $villeda_facets );
$villeda_shop   = function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/relojes/' );
$villeda_form   = 'vl-catalog-form';

$villeda_svg = array(
	'search' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
	'clear'  => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
	'plus'   => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
	'filter' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
	'x'      => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
	'cal'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
);

/**
 * The filter panel (aside and drawer share it). The aside's controls submit with the form; the drawer's are mirrors
 * (data-vl-mirror) that view.js copies into the aside before submitting.
 *
 * @param string $suffix   '' for the aside, '-d' for the drawer.
 * @param bool   $is_drawer Whether this is the drawer copy.
 */
$villeda_filters = function ( $suffix, $is_drawer ) use ( $villeda_state, $villeda_facets, $villeda_form, $villeda_svg, $villeda_a ) {
	$form_attr = $is_drawer ? ' data-vl-mirror' : ' form="' . esc_attr( $villeda_form ) . '"';
	$groups    = array(
		array( 'marca', 'Marca', true ),
		array( 'genero', 'Género', true ),
		array( 'precio', 'Precio', true ),
		array( 'categoria', 'Categoría', false ),
	);
	foreach ( $groups as $g ) {
		list( $key, $label, $open ) = $g;
		echo '<details class="vl-filter"' . ( $open ? ' open="open"' : '' ) . '><summary>' . esc_html( $label ) . ' ' . $villeda_svg['plus'] . '</summary><div class="vl-filter__body">'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG.
		if ( 'precio' === $key ) {
			$min = null === $villeda_state['pmin'] ? 0 : $villeda_state['pmin'];
			$max = null === $villeda_state['pmax'] ? $villeda_state['ceiling'] : $villeda_state['pmax'];
			echo '<div class="vl-range"><label class="vl-sr" for="pmin' . esc_attr( $suffix ) . '">Precio mínimo</label><input id="pmin' . esc_attr( $suffix ) . '" class="vl-input" name="pmin" inputmode="numeric" value="' . esc_attr( 'Q ' . number_format( $min ) ) . '"' . $form_attr . '><span class="vl-meta">a</span><label class="vl-sr" for="pmax' . esc_attr( $suffix ) . '">Precio máximo</label><input id="pmax' . esc_attr( $suffix ) . '" class="vl-input" name="pmax" inputmode="numeric" value="' . esc_attr( 'Q ' . number_format( $max ) ) . '"' . $form_attr . '><div class="vl-range__track"><span></span></div></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $form_attr is built from esc_attr().
			$u5 = 'menos-5000' === $villeda_state['precio'];
			echo '<div class="vl-row" style="gap: .4rem"><button class="vl-chip" type="submit" name="precio" value="' . ( $u5 ? '' : 'menos-5000' ) . '" aria-pressed="' . ( $u5 ? 'true' : 'false' ) . '"' . ( $is_drawer ? ' data-vl-mirror' : ' form="' . esc_attr( $villeda_form ) . '"' ) . '>Menos de Q5,000</button></div>';
		} else {
			foreach ( $villeda_facets[ $key ] as $opt ) {
				$on = in_array( $opt['slug'], $villeda_state[ $key ], true );
				echo '<label class="vl-check"><span><input type="checkbox" name="' . esc_attr( $key ) . '[]" value="' . esc_attr( $opt['slug'] ) . '"' . ( $on ? ' checked' : '' ) . $form_attr . '>' . esc_html( $opt['label'] ) . '</span><small>' . (int) $opt['n'] . '</small></label>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $form_attr is built from esc_attr().
			}
		}
		echo '</div></details>';
	}
	echo '<details class="vl-filter"><summary>Diámetro · Movimiento · Material ' . $villeda_svg['plus'] . '</summary><div class="vl-filter__body"><p class="vl-filter__future">' . esc_html( $villeda_a['futureText'] ) . '</p></div></details>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG.
};

$villeda_products = $villeda_result['products'];
$villeda_first    = array_slice( $villeda_products, 0, 6 );
$villeda_rest     = array_slice( $villeda_products, 6 );
$villeda_total    = $villeda_result['total'];
$villeda_shown    = $villeda_result['shown'];
$villeda_more     = $villeda_shown < $villeda_total ? villeda_catalog_url( array_merge( $villeda_state, array( 'pagina' => $villeda_state['pagina'] + 1 ) ) ) : '';
$villeda_cleared  = villeda_catalog_url( array( 'q' => $villeda_state['q'], 'orden' => $villeda_state['orden'] ) );
$villeda_wrapper  = get_block_wrapper_attributes( array( 'class' => 'vl-catalog-block' ) );
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero vl-page-hero--light" data-vl-block="hero-pagina">
  <div class="vl-container vl-container--wide vl-page-hero__inner">
    <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page"><?php echo esc_html( $villeda_a['title'] ); ?></li></ol></nav>
    <h1 class="vl-h1 vl-reveal"><?php echo esc_html( $villeda_a['title'] ); ?></h1>
    <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
    <div class="vl-search" data-vl-block="buscador" style="width: min(100%, 720px)">
      <div class="vl-search__field"><label class="vl-sr" for="q">Buscar relojes</label><?php echo $villeda_svg['search']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><input id="q" type="search" name="q" form="<?php echo esc_attr( $villeda_form ); ?>" placeholder="<?php echo esc_attr( $villeda_a['searchPlaceholder'] ); ?>" value="<?php echo esc_attr( $villeda_state['q'] ); ?>" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="vl-search-suggest" aria-autocomplete="list"><?php if ( '' !== $villeda_state['q'] ) : ?><a class="vl-icon-btn" href="<?php echo esc_url( villeda_catalog_url( array_merge( $villeda_state, array( 'q' => '', 'pagina' => 1 ) ) ) ); ?>" aria-label="Borrar búsqueda"><?php echo $villeda_svg['clear']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></a><?php endif; ?></div>
      <div class="vl-search__suggest" id="vl-search-suggest" role="listbox" aria-label="Sugerencias" hidden data-all="<?php echo esc_url( $villeda_shop ); ?>" data-api="<?php echo esc_url( rest_url( 'villeda/v1/sugerencias' ) ); ?>"></div>
    </div>
  </div>
</section>
<section class="vl-section" style="padding-top: var(--wp--preset--spacing--50)" data-vl-block="catalogo">
  <form id="<?php echo esc_attr( $villeda_form ); ?>" data-ceiling="<?php echo (int) $villeda_state['ceiling']; ?>" method="get" action="<?php echo esc_url( $villeda_shop ); ?>" role="search" aria-label="Filtrar relojes"><input type="hidden" name="precio" value="<?php echo esc_attr( $villeda_state['precio'] ); ?>"><button type="submit" class="vl-sr">Aplicar filtros</button></form>
  <div class="vl-container vl-container--wide vl-shop">
    <aside class="vl-filters" aria-label="Filtros"><?php $villeda_filters( '', false ); ?></aside>
    <div>
      <div class="vl-shop__toolbar">
        <p class="vl-shop__count" aria-live="polite"><b><?php echo (int) $villeda_total; ?></b> relojes</p>
        <div class="vl-row">
          <button class="vl-btn vl-btn--secondary vl-btn--sm vl-shop__filterbtn" type="button" aria-haspopup="dialog" aria-controls="vl-filter-drawer"><?php echo $villeda_svg['filter']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>Filtros (<?php echo count( $villeda_chips ); ?>)</button>
          <div class="vl-shop__sort"><label class="vl-label" for="sort">Ordenar</label><select id="sort" class="vl-select" aria-label="Ordenar" name="orden" form="<?php echo esc_attr( $villeda_form ); ?>">
<?php foreach ( array( 'rel' => 'Relevancia', 'asc' => 'Precio: menor a mayor', 'desc' => 'Precio: mayor a menor', 'new' => 'Novedades' ) as $villeda_v => $villeda_l ) : ?>
            <option value="<?php echo esc_attr( $villeda_v ); ?>"<?php selected( $villeda_state['orden'], $villeda_v ); ?>><?php echo esc_html( $villeda_l ); ?></option>
<?php endforeach; ?>
          </select></div>
        </div>
      </div>
      <div class="vl-shop__active">
<?php foreach ( $villeda_chips as $villeda_chip ) : ?>
        <a class="vl-chip" href="<?php echo esc_url( $villeda_chip['url'] ); ?>" aria-label="<?php echo esc_attr( 'Quitar filtro ' . $villeda_chip['label'] ); ?>"><?php echo esc_html( $villeda_chip['label'] ); ?> <?php echo $villeda_svg['x']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></a>
<?php endforeach; ?>
<?php if ( $villeda_chips ) : ?>
        <a class="vl-link" href="<?php echo esc_url( $villeda_cleared ); ?>" style="border: 0; background: none; min-height: 36px">Limpiar todo</a>
<?php endif; ?>
      </div>
<?php if ( $villeda_products ) : ?>
      <ul class="vl-shop__grid products">
<?php
	foreach ( $villeda_first as $villeda_product ) {
		villeda_product_card( $villeda_product ); // inc/product-card.php
	}
	?>
        <li class="vl-shop__banner vl-on-dark" data-vl-block="banner-cta-visita-inline">
          <span class="vl-shop__banner-icon"><?php echo $villeda_svg['cal']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></span>
          <div><p class="vl-h3"><?php echo esc_html( $villeda_a['bannerTitle'] ); ?></p><p style="color: #CFBFB0"><?php echo esc_html( $villeda_a['bannerText'] ); ?></p></div>
          <a class="vl-btn vl-btn--light" href="<?php echo villeda_block_url( $villeda_a['bannerCtaUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['bannerCtaLabel'] ); ?></a>
        </li>
<?php
	foreach ( $villeda_rest as $villeda_product ) {
		villeda_product_card( $villeda_product );
	}
	?>
      </ul>
<?php elseif ( '' !== $villeda_state['q'] ) : ?>
        <div class="vl-state-panel vl-search-empty" style="padding: clamp(1.25rem, 6cqw, 3rem)"><div class="vl-stack" style="gap: 1rem"><h2 class="vl-h3"><?php echo esc_html( strtr( $villeda_a['searchEmptyTitle'], array( '{q}' => $villeda_state['q'] ) ) ); ?></h2><p class="vl-meta"><?php echo esc_html( $villeda_a['searchEmptyText'] ); ?></p><div class="vl-row" style="gap: .4rem"><span class="vl-meta"><?php echo esc_html( $villeda_a['searchEmptyTry'] ); ?></span><?php foreach ( (array) $villeda_a['searchEmptySuggestions'] as $villeda_sug ) : ?><a class="vl-chip" href="<?php echo villeda_block_url( $villeda_sug['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_sug['label'] ?? '' ); ?></a><?php endforeach; ?></div><div class="vl-row"><a class="vl-btn vl-btn--whatsapp" href="<?php echo esc_url( villeda_wa_url( strtr( $villeda_a['searchEmptyWaMessage'], array( '{q}' => $villeda_state['q'] ) ) ) ); ?>"><?php echo villeda_wa_icon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php echo esc_html( $villeda_a['searchEmptyWaLabel'] ); ?></a><?php if ( $villeda_chips ) : ?><a class="vl-link" href="<?php echo esc_url( $villeda_cleared ); ?>">Limpiar filtros</a><?php endif; ?></div></div></div>
<?php else : ?>
        <div class="vl-state" style="padding-block: 3rem"><p class="vl-h3"><?php echo esc_html( $villeda_a['emptyTitle'] ); ?></p><p class="vl-meta"><?php echo esc_html( $villeda_a['emptyText'] ); ?></p><a class="vl-btn vl-btn--secondary" href="<?php echo esc_url( $villeda_cleared ); ?>">Limpiar filtros</a></div>
<?php endif; ?>
<?php if ( $villeda_products ) : ?>
      <div class="vl-loadmore"><p class="vl-meta">Mostrando <?php echo (int) $villeda_shown; ?> de <?php echo (int) $villeda_total; ?> relojes</p><div class="vl-loadmore__bar"><span style="width: <?php echo esc_attr( (string) round( 100 * $villeda_shown / max( 1, $villeda_total ) ) ); ?>%"></span></div><?php if ( $villeda_more ) : ?><a class="vl-btn vl-btn--secondary" href="<?php echo esc_url( $villeda_more ); ?>">Cargar más</a><?php endif; ?></div>
<?php endif; ?>
    </div>
  </div>
</section>
<div class="vl-drawer-backdrop" hidden></div>
<div class="vl-drawer" id="vl-filter-drawer" role="dialog" aria-modal="true" aria-label="Filtros" hidden>
  <div class="vl-drawer__head"><p class="vl-h3">Filtros</p><button class="vl-icon-btn" type="button" aria-label="Cerrar filtros" data-vl-close><?php echo $villeda_svg['clear']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button></div>
  <div class="vl-drawer__body"><?php $villeda_filters( '-d', true ); ?></div>
  <div class="vl-drawer__foot"><a class="vl-btn vl-btn--secondary" href="<?php echo esc_url( $villeda_cleared ); ?>">Limpiar</a><button class="vl-btn" type="button" data-vl-apply>Ver <?php echo (int) $villeda_total; ?> relojes</button></div>
</div>
</div>
