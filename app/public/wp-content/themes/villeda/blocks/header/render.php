<?php
/**
 * Header block (villeda/header): markup from design/Header.dc.html. Content lives in nav.php.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes (variant: static|overlay).
 */

$villeda_nav     = require __DIR__ . '/nav.php';
$villeda_variant = ( isset( $attributes['variant'] ) && 'overlay' === $attributes['variant'] ) ? 'overlay' : 'static';
$villeda_menu_id = 'vl-mobile-menu';

/**
 * Counts for the cart/wishlist badges. WooCommerce (step 3) plugs in here.
 *
 * @param array $counts { cart: int, wishlist: int }
 */
$villeda_counts = apply_filters( 'villeda_header_counts', array( 'cart' => 0, 'wishlist' => 0 ) );

// Current section from the request path relative to home (aria-current="page" on its nav link; none elsewhere).
global $wp;
$villeda_path    = '/' . ltrim( trailingslashit( isset( $wp->request ) ? (string) $wp->request : '' ), '/' );
$villeda_current = -1;
foreach ( $villeda_nav['items'] as $villeda_i => $villeda_item ) {
	foreach ( $villeda_item['match'] as $villeda_prefix ) {
		if ( 0 === strpos( $villeda_path, $villeda_prefix ) ) {
			$villeda_current = $villeda_i;
			break 2;
		}
	}
}

$villeda_icons = array(
	'burger'   => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg>',
	'close'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
	'plus'     => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
	'search'   => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
	'account'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.2 7.5-5.2s6.3 1.6 7.5 5.2"/></svg>',
	'wishlist' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20Z"/></svg>',
	'cart'     => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
);

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'         => 'vl-header' . ( 'static' === $villeda_variant ? ' vl-header--static' : '' ) . ' vl-on-dark',
		'data-vl-block' => 'header',
	)
);
$villeda_logo    = $villeda_nav['logo'];
$villeda_logo_src = get_theme_file_uri( $villeda_logo['src'] );
?>
<a class="vl-sr" href="<?php echo esc_attr( $villeda_nav['skip']['target'] ); ?>"><?php echo esc_html( $villeda_nav['skip']['label'] ); ?></a>
<header <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide vl-header__bar">
    <button class="vl-icon-btn vl-header__burger" type="button" aria-label="Abrir menú" aria-expanded="false" aria-controls="<?php echo esc_attr( $villeda_menu_id ); ?>"><?php echo $villeda_icons['burger']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button>
    <nav class="vl-header__nav" aria-label="Principal">
<?php foreach ( $villeda_nav['items'] as $villeda_i => $villeda_item ) : ?>
      <div class="vl-header__item"><a class="vl-header__navlink" href="<?php echo esc_url( home_url( $villeda_item['url'] ) ); ?>"<?php echo $villeda_i === $villeda_current ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $villeda_item['label'] ); ?></a><?php if ( ! empty( $villeda_item['mega'] ) ) : ?><div class="vl-mega" data-vl-block="mega-menu">
          <div class="vl-container vl-container--wide vl-mega__grid">
<?php foreach ( $villeda_item['mega']['columns'] as $villeda_col ) : ?>
            <div><p class="vl-eyebrow vl-mega__title"><?php echo esc_html( $villeda_col['title'] ); ?></p><?php if ( 'brands' === $villeda_col['type'] ) : ?><div class="vl-mega__brands"><?php foreach ( $villeda_col['links'] as $villeda_link ) : ?><a href="<?php echo esc_url( home_url( $villeda_link['url'] ) ); ?>"><?php echo esc_html( $villeda_link['label'] ); ?></a><?php endforeach; ?></div><?php else : ?><ul class="vl-mega__list"><?php foreach ( $villeda_col['links'] as $villeda_link ) : ?><li><a href="<?php echo esc_url( home_url( $villeda_link['url'] ) ); ?>"><?php echo esc_html( $villeda_link['label'] ); ?></a></li><?php endforeach; ?></ul><?php endif; ?></div>
<?php endforeach; ?>
<?php $villeda_feat = $villeda_item['mega']['feature']; ?>
            <a class="vl-mega__feature" href="<?php echo esc_url( home_url( $villeda_feat['url'] ) ); ?>"><img src="<?php echo esc_url( get_theme_file_uri( $villeda_feat['src'] ) ); ?>" alt="<?php echo esc_attr( $villeda_feat['alt'] ); ?>"><div><span class="vl-eyebrow"><?php echo esc_html( $villeda_feat['eyebrow'] ); ?></span><span class="vl-h3"><?php echo esc_html( $villeda_feat['title'] ); ?></span><span class="vl-link"><?php echo esc_html( $villeda_feat['link'] ); ?></span></div></a>
          </div>
        </div><?php endif; ?></div>
<?php endforeach; ?>
    </nav>
    <a class="vl-header__logo" href="<?php echo esc_url( home_url( $villeda_logo['url'] ) ); ?>" aria-label="<?php echo esc_attr( $villeda_logo['label'] ); ?>"><img src="<?php echo esc_url( $villeda_logo_src ); ?>" alt="<?php echo esc_attr( $villeda_logo['alt'] ); ?>" width="<?php echo (int) $villeda_logo['width']; ?>" height="<?php echo (int) $villeda_logo['height']; ?>"></a>
    <div class="vl-header__tools">
<?php
foreach ( $villeda_nav['tools'] as $villeda_tool ) :
	$villeda_n     = isset( $villeda_tool['count'] ) ? max( 0, (int) ( $villeda_counts[ $villeda_tool['count'] ] ?? 0 ) ) : 0;
	$villeda_label = $villeda_tool['label'];
	if ( $villeda_n > 0 ) {
		$villeda_label .= ', ' . $villeda_n . ' ' . ( 1 === $villeda_n ? $villeda_tool['unit'][0] : $villeda_tool['unit'][1] );
	}
	?>
      <a class="vl-icon-btn<?php echo empty( $villeda_tool['hide_sm'] ) ? '' : ' vl-hide-sm'; ?>" href="<?php echo esc_url( home_url( $villeda_tool['url'] ) ); ?>" aria-label="<?php echo esc_attr( $villeda_label ); ?>"><?php echo $villeda_icons[ $villeda_tool['key'] ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?><?php if ( $villeda_n > 0 ) : ?><span class="vl-count"><?php echo (int) $villeda_n; ?></span><?php endif; ?></a>
<?php endforeach; ?>
      <a class="vl-btn vl-btn--ghost vl-btn--sm vl-header__cta" href="<?php echo esc_url( home_url( $villeda_nav['cta']['url'] ) ); ?>"><?php echo esc_html( $villeda_nav['cta']['label'] ); ?></a>
    </div>
  </div>
</header>
<div class="vl-mobile-menu vl-on-dark" id="<?php echo esc_attr( $villeda_menu_id ); ?>" role="dialog" aria-modal="true" aria-label="Menú" hidden>
  <div class="vl-mobile-menu__top"><img src="<?php echo esc_url( $villeda_logo_src ); ?>" alt="<?php echo esc_attr( $villeda_logo['alt'] ); ?>" style="height: 34px; width: auto"><button class="vl-icon-btn" type="button" aria-label="Cerrar menú"><?php echo $villeda_icons['close']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button></div>
  <div style="padding: 1rem 0 1.5rem"><label class="vl-sr" for="m-search">Buscar</label><input id="m-search" class="vl-input vl-input--underline" type="search" placeholder="<?php echo esc_attr( $villeda_nav['mobile']['search_placeholder'] ); ?>"></div>
<?php foreach ( $villeda_nav['mobile']['groups'] as $villeda_group ) : ?>
  <details class="vl-mobile-menu__item"><summary><?php echo esc_html( $villeda_group['label'] ); ?> <?php echo $villeda_icons['plus']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></summary><div class="vl-mobile-menu__sub"><?php foreach ( $villeda_group['links'] as $villeda_link ) : ?><a href="<?php echo esc_url( home_url( $villeda_link['url'] ) ); ?>"><?php echo esc_html( $villeda_link['label'] ); ?></a><?php endforeach; ?></div></details>
<?php endforeach; ?>
  <div style="display: grid; gap: 10px; margin-top: 2rem"><?php foreach ( $villeda_nav['mobile']['actions'] as $villeda_action ) : ?><a class="<?php echo esc_attr( $villeda_action['class'] ); ?>" href="<?php echo esc_url( home_url( $villeda_action['url'] ) ); ?>"><?php echo esc_html( $villeda_action['label'] ); ?></a><?php endforeach; ?></div>
</div>
