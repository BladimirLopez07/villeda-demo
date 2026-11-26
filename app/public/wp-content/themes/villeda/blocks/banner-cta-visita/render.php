<?php
/**
 * Banner de visita block (villeda/banner-cta-visita): markup from the Home board (design/Main.dc.html).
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
		'class'           => 'vl-cta-visit',
		'data-vl-block'   => 'banner-cta-visita',
		'aria-labelledby' => 'visit-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-cta-visit__media"><img class="vl-parallax" src="<?php echo villeda_block_image_src( $villeda_a['image'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_a['image']['alt'] ?? '' ); ?>"></div>
  <div class="vl-cta-visit__body vl-reveal">
    <p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
    <h2 id="visit-title" class="vl-h2"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2>
    <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
    <ol class="vl-steps">
<?php foreach ( (array) $villeda_a['steps'] as $villeda_step ) : ?>
      <li><b><?php echo esc_html( $villeda_step['num'] ?? '' ); ?></b><span><strong><?php echo esc_html( $villeda_step['title'] ?? '' ); ?></strong><?php echo esc_html( $villeda_step['text'] ?? '' ); ?></span></li>
<?php endforeach; ?>
    </ol>
    <div style="display: flex; flex-wrap: wrap; gap: 1rem"><a class="vl-btn" href="<?php echo villeda_block_url( $villeda_a['cta1Url'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['cta1Label'] ); ?></a><a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['cta2Url'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['cta2Label'] ); ?></a></div>
  </div>
</section>
