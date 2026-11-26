<?php
/**
 * Guía de regalos block (villeda/guia-regalos): markup from the Home board (design/Main.dc.html).
 * Copy, links and images are block attributes; their defaults (block.json) are the board's. Links and images go through
 * villeda_block_url() / villeda_block_image_src() (functions.php).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

// Chip i is pressed on the server (the first one, "Para ella"), so the page is right without JS; view.js moves aria-pressed.
$villeda_tag_class = array(
	'base'   => 'vl-badge',
	'online' => 'vl-badge vl-badge--online',
	'new'    => 'vl-badge vl-badge--new',
);

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'           => 'vl-section',
		'data-vl-block'   => 'guia-regalos',
		'aria-labelledby' => 'gift-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <div class="vl-gifts__head vl-reveal">
      <div style="display: grid; gap: 1rem"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p><h2 id="gift-title" class="vl-h2"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2></div>
      <a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['linkUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['linkLabel'] ); ?></a>
    </div>
    <div class="vl-gifts__chips" role="group" aria-label="<?php echo esc_attr( $villeda_a['chipsLabel'] ); ?>">
<?php foreach ( array_values( (array) $villeda_a['chips'] ) as $villeda_i => $villeda_chip ) : ?>
      <button class="vl-chip" type="button" aria-pressed="<?php echo 0 === $villeda_i ? 'true' : 'false'; ?>"><?php echo esc_html( $villeda_chip['label'] ?? '' ); ?></button>
<?php endforeach; ?>
    </div>
    <div class="vl-gifts__grid vl-stagger">
<?php foreach ( (array) $villeda_a['cards'] as $villeda_card ) : ?>
      <a class="vl-gift-card" href="<?php echo villeda_block_url( $villeda_card['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><div class="vl-gift-card__media"><img src="<?php echo villeda_block_image_src( $villeda_card['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_card['image']['alt'] ?? '' ); ?>"><span class="<?php echo esc_attr( $villeda_tag_class[ $villeda_card['tagStyle'] ?? 'base' ] ?? $villeda_tag_class['base'] ); ?> vl-gift-card__tag"><?php echo esc_html( $villeda_card['tag'] ?? '' ); ?></span></div><span class="vl-h3"><?php echo esc_html( $villeda_card['title'] ?? '' ); ?></span></a>
<?php endforeach; ?>
    </div>
  </div>
</section>
