<?php
/**
 * Estado 404 block (villeda/estado-404): the "Página no encontrada" state of the Estados board (design/Estados.dc.html, section 01),
 * used by templates/404.html. The board's panel with the stopped watch, title (the page's h1), lead, the site search (a GET form
 * to the catalog's own search, /relojes/?q=…, the only search the site has) and the two buttons. No behaviour.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_a    = $attributes;
$villeda_shop = function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/relojes/' );
?>
<div <?php echo get_block_wrapper_attributes( array( 'data-vl-block' => 'estado-404' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-section">
<div class="vl-container vl-container--wide">
<div class="vl-state-panel vl-state"><span class="vl-state__num" aria-hidden="true">404</span><svg class="vl-stopped-watch" viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="64" fill="none" stroke="#C99A6E" stroke-width="2"/><circle cx="70" cy="70" r="56" fill="#302E29"/><g stroke="#E9BF98" stroke-width="2"><line x1="70" y1="20" x2="70" y2="28"/><line x1="120" y1="70" x2="112" y2="70"/><line x1="70" y1="120" x2="70" y2="112"/><line x1="20" y1="70" x2="28" y2="70"/></g><line x1="70" y1="70" x2="46" y2="54" stroke="#E9BF98" stroke-width="3" stroke-linecap="round"/><line x1="70" y1="70" x2="92" y2="40" stroke="#FAF6F1" stroke-width="2" stroke-linecap="round"/><circle cx="70" cy="70" r="3" fill="#C99A6E"/></svg><h1 class="vl-h2"><?php echo wp_kses( $villeda_a['title'], array( 'em' => array() ) ); ?></h1><p class="vl-lead" style="text-align: center"><?php echo esc_html( $villeda_a['lead'] ); ?></p><form class="vl-search" style="width: min(100%, 520px)" role="search" method="get" action="<?php echo esc_url( $villeda_shop ); ?>"><div class="vl-search__field"><label class="vl-sr" for="s404"><?php echo esc_html( $villeda_a['searchLabel'] ); ?></label><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg><input id="s404" type="search" name="q" placeholder="<?php echo esc_attr( $villeda_a['searchPlaceholder'] ); ?>" autocomplete="off"></div></form><div class="vl-row" style="justify-content: center"><a class="vl-btn" href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( $villeda_a['homeLabel'] ); ?></a><a class="vl-btn vl-btn--secondary" href="<?php echo esc_url( $villeda_shop ); ?>"><?php echo esc_html( $villeda_a['shopLabel'] ); ?></a></div></div>
</div>
</section>
</div>
