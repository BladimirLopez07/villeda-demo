<?php
/**
 * Categorías visuales block (villeda/categorias-visuales): markup from the Home board (design/Main.dc.html).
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
		'data-vl-block'   => 'categorias-visuales',
		'aria-labelledby' => 'cat-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <div class="vl-categories__head vl-reveal">
      <div style="display: grid; gap: 1rem"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p><h2 id="cat-title" class="vl-h2"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2></div>
      <p class="vl-lead" style="max-width: 40ch"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
    </div>
    <div class="vl-categories__grid vl-stagger">
<?php foreach ( (array) $villeda_a['cards'] as $villeda_card ) : ?>
      <a class="vl-category-card<?php echo ! empty( $villeda_card['light'] ) ? ' vl-category-card--light' : ''; ?>" href="<?php echo villeda_block_url( $villeda_card['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><img src="<?php echo villeda_block_image_src( $villeda_card['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_card['image']['alt'] ?? '' ); ?>"><div class="vl-category-card__body"><span class="vl-eyebrow"><?php echo esc_html( $villeda_card['eyebrow'] ?? '' ); ?></span><span class="vl-category-card__title"><?php echo esc_html( $villeda_card['title'] ?? '' ); ?></span><span class="vl-category-card__more"><?php echo esc_html( $villeda_a['moreLabel'] ); ?> <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></span></div></a>
<?php endforeach; ?>
    </div>
  </div>
</section>
