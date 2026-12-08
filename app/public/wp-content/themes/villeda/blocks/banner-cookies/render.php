<?php
/**
 * Banner de cookies block (villeda/banner-cookies): the cookie notice of the Estados board (design/Estados.dc.html, section 05).
 * Printed hidden, once per page, by the footer template part (parts/footer.html), so it is inside .vl-site (container queries) on
 * every page. view.js shows it only when the browser has no saved choice and saves the choice in localStorage. The board's panel
 * is the design of the notice itself; the fixed position at the bottom of the screen is in assets/css/a11y.css.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_a = $attributes;
?>
<div <?php echo get_block_wrapper_attributes( array( 'class' => 'vl-cookie-region', 'data-vl-block' => 'banner-cookies', 'hidden' => 'hidden' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<div class="vl-cookie vl-on-dark" role="dialog" aria-label="<?php echo esc_attr( $villeda_a['label'] ); ?>"><span style="width: 48px; height: 48px; border-radius: 50%; border: 1px solid var(--wp--preset--color--champagne); display: grid; place-items: center; color: var(--wp--preset--color--champagne)"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="10" r="5.5"/><path d="m9.5 14.5-1.5 6 4-2 4 2-1.5-6"/></svg></span><p style="font-size: .9375rem"><?php echo esc_html( $villeda_a['text'] ); ?> <a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['policyUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" style="min-height: auto"><?php echo esc_html( $villeda_a['policyLabel'] ); ?></a></p><div class="vl-row"><button class="vl-btn vl-btn--ghost vl-btn--sm" type="button" data-vl-cookie="essential"><?php echo esc_html( $villeda_a['settingsLabel'] ); ?></button><button class="vl-btn vl-btn--light vl-btn--sm" type="button" data-vl-cookie="accepted"><?php echo esc_html( $villeda_a['acceptLabel'] ); ?></button></div></div>
</div>
