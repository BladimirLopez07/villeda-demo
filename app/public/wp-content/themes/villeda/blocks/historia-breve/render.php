<?php
/**
 * Historia breve block (villeda/historia-breve): markup from the Home board (design/Main.dc.html).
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
		'class'           => 'vl-section vl-section--sand',
		'data-vl-block'   => 'historia-breve',
		'aria-labelledby' => 'hist-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-history__grid">
    <p class="vl-history__num vl-reveal" aria-hidden="true"><?php echo esc_html( $villeda_a['number'] ); ?></p>
    <div class="vl-history__body vl-reveal">
      <p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
      <h2 id="hist-title" class="vl-h2"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h2>
      <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
      <div class="vl-history__marks">
<?php foreach ( (array) $villeda_a['marks'] as $villeda_mark ) : ?>
        <div><b><?php echo esc_html( $villeda_mark['year'] ?? '' ); ?></b><span class="vl-meta"><?php echo esc_html( $villeda_mark['text'] ?? '' ); ?></span></div>
<?php endforeach; ?>
      </div>
      <a class="vl-link" href="<?php echo villeda_block_url( $villeda_a['linkUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><?php echo esc_html( $villeda_a['linkLabel'] ); ?></a>
    </div>
  </div>
</section>
