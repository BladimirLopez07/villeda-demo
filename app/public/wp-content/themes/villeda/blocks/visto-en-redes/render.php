<?php
/**
 * Visto en redes block (villeda/visto-en-redes): markup from the Home board (design/Main.dc.html).
 * Copy, links and images are block attributes; their defaults (block.json) are the board's. Links and images go through
 * villeda_block_url() / villeda_block_image_src() (functions.php).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

// The board's three social icons (aria-hidden SVGs) by key, as in the footer block.
$villeda_social_icons = array(
	'instagram' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".8" fill="currentColor"/></svg>',
	'tiktok'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.4 2.4 2 4 4.5 4.3"/></svg>',
	'facebook'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M13.5 20v-7h2.4l.4-2.8h-2.8V8.5c0-.8.3-1.4 1.4-1.4h1.5V4.6A19 19 0 0 0 14.2 4.5c-2.2 0-3.6 1.3-3.6 3.7v2H8.2V13h2.4v7"/></svg>',
);

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'           => 'vl-section',
		'data-vl-block'   => 'visto-en-redes',
		'aria-labelledby' => 'social-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <div class="vl-categories__head vl-reveal">
      <div style="display: grid; gap: 1rem"><p class="vl-eyebrow vl-eyebrow--rule"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p><h2 id="social-title" class="vl-h2"><?php echo esc_html( $villeda_a['handle'] ); ?></h2></div>
      <div class="vl-social" style="color: #302E29">
<?php foreach ( (array) $villeda_a['socials'] as $villeda_s ) : ?>
        <a href="<?php echo villeda_block_url( $villeda_s['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" aria-label="<?php echo esc_attr( $villeda_s['label'] ?? '' ); ?>"><?php echo $villeda_social_icons[ $villeda_s['icon'] ?? '' ] ?? ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></a>
<?php endforeach; ?>
      </div>
    </div>
    <div class="vl-social-feed__grid">
<?php foreach ( (array) $villeda_a['tiles'] as $villeda_tile ) : ?>
      <a class="vl-social-feed__tile" href="<?php echo villeda_block_url( $villeda_tile['url'] ?? '' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" aria-label="<?php echo esc_attr( $villeda_tile['label'] ?? '' ); ?>"><img src="<?php echo villeda_block_image_src( $villeda_tile['image'] ?? array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>" alt="<?php echo esc_attr( $villeda_tile['image']['alt'] ?? '' ); ?>"></a>
<?php endforeach; ?>
    </div>
  </div>
</section>
