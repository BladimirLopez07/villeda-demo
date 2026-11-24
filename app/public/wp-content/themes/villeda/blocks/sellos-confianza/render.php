<?php
/**
 * Sellos de confianza block (villeda/sellos-confianza): markup from the Home board (design/Main.dc.html).
 * Copy, links and images are block attributes; their defaults (block.json) are the board's. Links and images go through
 * villeda_block_url() / villeda_block_image_src() (functions.php).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

// The board's four icons (aria-hidden SVGs) by key; "80" is the board's text icon.
$villeda_svg_open = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">';
$villeda_icons    = array(
	'garantia'     => $villeda_svg_open . '<path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-2.5Z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>',
	'autenticidad' => $villeda_svg_open . '<circle cx="12" cy="10" r="5.5"/><path d="m9.5 14.5-1.5 6 4-2 4 2-1.5-6"/></svg>',
	'servicio'     => $villeda_svg_open . '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>',
);

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'         => 'vl-section',
		'data-vl-block' => 'sellos-confianza',
		'aria-label'    => $villeda_a['ariaLabel'],
	)
);
// The board's section has an inline padding-block. get_block_wrapper_attributes() merges a `style` argument, but
// through safecss_filter_attr(), and kses drops `padding-block`; so the fixed attribute is appended to the wrapper string here.
$villeda_wrapper .= ' style="padding-block: var(--wp--preset--spacing--60)"';
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <ul class="vl-trust vl-stagger">
<?php foreach ( (array) $villeda_a['items'] as $villeda_item ) : ?>
<?php $villeda_icon = $villeda_item['icon'] ?? ''; ?>
      <li class="vl-trust__item"><?php echo isset( $villeda_icons[ $villeda_icon ] ) ? '<span class="vl-trust__icon">' . $villeda_icons[ $villeda_icon ] . '</span>' : '<span class="vl-trust__icon" style="font-family: var(--wp--preset--font-family--cormorant); font-size: 1.25rem">80</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static markup from the map above. ?><h3 class="vl-h4"><?php echo esc_html( $villeda_item['title'] ?? '' ); ?></h3><p class="vl-meta"><?php echo esc_html( $villeda_item['text'] ?? '' ); ?></p></li>
<?php endforeach; ?>
    </ul>
  </div>
</section>
