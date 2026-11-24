<?php
/**
 * Boletín block (villeda/newsletter): markup from the Home board (design/Main.dc.html). Copy is block attributes (defaults = the board's).
 * Nothing is stored or sent yet: view.js validates and thanks. The one addition to the board's markup is the polite live region
 * (empty, visually hidden, last child of the form) that view.js fills with the error or the thank-you.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'           => 'vl-section vl-section--dark vl-on-dark',
		'data-vl-block'   => 'newsletter',
		'aria-labelledby' => 'news-title',
	)
);
// The board's section has an inline padding-block; get_block_wrapper_attributes() would drop it (kses), so it is appended (as in sellos-confianza).
$villeda_wrapper .= ' style="padding-block: var(--wp--preset--spacing--60)"';
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide vl-newsletter">
    <div style="display: grid; gap: 1rem"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p><h2 id="news-title" class="vl-h2"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2></div>
    <form class="vl-newsletter__form" action="#">
      <div class="vl-field"><label class="vl-label" for="nl-email" style="color: #E9BF98"><?php echo esc_html( $villeda_a['label'] ); ?></label><input id="nl-email" class="vl-input vl-input--underline" type="email" placeholder="<?php echo esc_attr( $villeda_a['placeholder'] ); ?>" autocomplete="email" required></div>
      <button class="vl-btn vl-btn--light" type="submit"><?php echo esc_html( $villeda_a['button'] ); ?></button>
      <p class="vl-newsletter__note"><?php echo esc_html( $villeda_a['note'] ); ?></p>
      <p class="vl-sr" role="status" aria-live="polite"></p>
    </form>
  </div>
</section>
