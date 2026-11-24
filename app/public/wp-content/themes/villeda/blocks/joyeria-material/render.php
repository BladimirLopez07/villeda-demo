<?php
/**
 * Joyería por material block (villeda/joyeria-material): markup from the Home board (design/Main.dc.html).
 * Copy, links and images are block attributes; their defaults (block.json) are the board's. Links and images go through
 * villeda_block_url() / villeda_block_image_src() (functions.php).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'           => 'vl-section',
		'data-vl-block'   => 'joyeria-material',
		'aria-labelledby' => 'mat-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <div class="vl-categories__head vl-reveal">
      <div style="display: grid; gap: 1rem"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p><h2 id="mat-title" class="vl-h2"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2></div>
      <a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['linkUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['linkLabel'] ); ?> <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></a>
    </div>
    <div class="vl-materials__grid vl-stagger">
<?php foreach ( (array) $villeda_a['cards'] as $villeda_card ) : ?>
      <a class="vl-material-card" href="<?php echo villeda_block_url( $villeda_card['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><div class="vl-material-card__media"><img src="<?php echo villeda_block_image_src( $villeda_card['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_card['image']['alt'] ?? '' ); ?>"></div><div class="vl-material-card__row"><span class="vl-h3"><?php echo esc_html( $villeda_card['title'] ?? '' ); ?></span><span class="vl-meta"><?php echo esc_html( $villeda_card['meta'] ?? '' ); ?></span></div></a>
<?php endforeach; ?>
    </div>
  </div>
</section>
