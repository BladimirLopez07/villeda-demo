<?php
/**
 * Boda y compromiso block (villeda/boda-emocional): markup from the Home board (design/Main.dc.html).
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
		'class'           => 'vl-section vl-section--dark vl-on-dark',
		'data-vl-block'   => 'boda-emocional',
		'aria-labelledby' => 'boda-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide vl-wedding__grid">
    <div class="vl-wedding__media vl-reveal-mask"><img src="<?php echo villeda_block_image_src( $villeda_a['image'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_a['image']['alt'] ?? '' ); ?>"><span class="vl-wedding__frame" aria-hidden="true"></span></div>
    <div class="vl-wedding__body vl-reveal">
      <p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
      <h2 id="boda-title" class="vl-h1"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2>
      <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
      <ol class="vl-journey">
<?php foreach ( (array) $villeda_a['steps'] as $villeda_step ) : ?>
        <li><small><?php echo esc_html( $villeda_step['num'] ?? '' ); ?></small><span><?php echo esc_html( $villeda_step['label'] ?? '' ); ?></span></li>
<?php endforeach; ?>
      </ol>
      <div style="display: flex; flex-wrap: wrap; gap: 1rem 1.5rem; align-items: center"><a class="vl-btn vl-btn--light" href="<?php echo villeda_block_url( $villeda_a['cta1Url'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['cta1Label'] ); ?></a><a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['cta2Url'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['cta2Label'] ); ?></a></div>
    </div>
  </div>
</section>
