<?php
/**
 * Carrusel de marcas block (villeda/carrusel-marcas): markup from the Home board (design/Main.dc.html).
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
		'class'         => 'vl-brands',
		'data-vl-block' => 'carrusel-marcas',
		'aria-label'    => $villeda_a['ariaLabel'],
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-brands__track">
<?php
// The list is printed exactly twice (CSS-only marquee, -50% loop); the second copy is decorative: aria-hidden, links out of the tab order.
foreach ( array( false, true ) as $villeda_copy ) :
	?>
    <div class="vl-brands__item"<?php echo $villeda_copy ? ' aria-hidden="true"' : ''; ?>><?php foreach ( (array) $villeda_a['brands'] as $villeda_brand ) : ?><a href="<?php echo villeda_block_url( $villeda_brand['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"<?php echo $villeda_copy ? ' tabindex="-1"' : ''; ?>><?php echo esc_html( $villeda_brand['label'] ?? '' ); ?></a><span></span><?php endforeach; ?></div>
<?php endforeach; ?>
  </div>
</section>
